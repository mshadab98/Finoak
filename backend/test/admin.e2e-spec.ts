import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

/**
 * Roles & Permissions against the real DB: who can call which admin route,
 * the record-level rules, and that role/status changes apply immediately.
 */
const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `admin-${name}-${run}${DOMAIN}`;

const noThrottle = {
  increment: async () => ({
    totalHits: 1,
    timeToExpire: 60,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

interface Actor {
  id: string;
  token: string;
  refreshToken: string;
}

describe('Admin / Roles & Permissions (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  const api = () => request(app.getHttpServer());
  const as = (a: Actor) => ({
    get: (url: string) =>
      api().get(url).set('Authorization', `Bearer ${a.token}`),
    post: (url: string) =>
      api().post(url).set('Authorization', `Bearer ${a.token}`),
    put: (url: string) =>
      api().put(url).set('Authorization', `Bearer ${a.token}`),
    del: (url: string) =>
      api().delete(url).set('Authorization', `Bearer ${a.token}`),
  });

  /** Register + (optionally) grant roles directly, like the bootstrap script. */
  async function makeUser(name: string, ...roles: string[]): Promise<Actor> {
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: 'Test User' })
      .expect(201);
    for (const role of roles) {
      await db.query(
        `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`,
        [reg.body.data.id, role],
      );
    }
    const login = await api()
      .post('/api/v1/auth/login')
      .send({ email: email(name), password: PASSWORD })
      .expect(200);
    return {
      id: reg.body.data.id,
      token: login.body.data.accessToken,
      refreshToken: login.body.data.refreshToken,
    };
  }

  let customer: Actor;
  let support: Actor;
  let admin: Actor;
  let admin2: Actor;
  let superAdmin: Actor;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .overrideProvider(ThrottlerStorage)
      .useValue(noThrottle)
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);

    customer = await makeUser('customer');
    support = await makeUser('support', 'SUPPORT');
    admin = await makeUser('admin', 'ADMIN');
    admin2 = await makeUser('admin2', 'ADMIN');
    superAdmin = await makeUser('super', 'SUPER_ADMIN');
  });

  afterAll(async () => {
    const users: { id: string; email: string }[] = await db.query(
      `SELECT id, email FROM users WHERE email LIKE $1`,
      [`admin-%-${run}${DOMAIN}`],
    );
    const ids = users.map((u) => u.id);
    const hashes = users.map((u) =>
      createHash('sha256').update(u.email).digest('hex'),
    );
    await db.query(
      `DELETE FROM refresh_token_revocations WHERE user_id = ANY($1)`,
      [ids],
    );
    await db.query(`DELETE FROM refresh_tokens WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM login_attempts WHERE email_hash = ANY($1)`, [
      hashes,
    ]);
    await db.query(`DELETE FROM user_roles WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
    await app.close();
  });

  it('a new user gets the CUSTOMER role, visible in /users/me', async () => {
    const res = await as(customer).get('/api/v1/users/me').expect(200);
    expect(res.body.data.roles).toEqual(['CUSTOMER']);
    expect(res.body.data.permissions).toEqual([]);
  });

  describe('route access', () => {
    it('no token: 401', async () => {
      await api().get('/api/v1/admin/users').expect(401);
    });

    it('customer: 403 on every admin route', async () => {
      await as(customer).get('/api/v1/admin/users').expect(403);
      await as(customer).get('/api/v1/admin/roles').expect(403);
      await as(customer)
        .post(`/api/v1/admin/users/${admin.id}/block`)
        .expect(403);
      await as(customer)
        .put(`/api/v1/admin/users/${customer.id}/roles/ADMIN`)
        .expect(403);
    });

    it('support: can view users, cannot block or manage roles', async () => {
      await as(support).get('/api/v1/admin/users').expect(200);
      await as(support).get(`/api/v1/admin/users/${customer.id}`).expect(200);
      await as(support)
        .post(`/api/v1/admin/users/${customer.id}/block`)
        .expect(403);
      await as(support)
        .put(`/api/v1/admin/users/${customer.id}/roles/MERCHANT`)
        .expect(403);
    });

    it('admin: lists roles with their permissions', async () => {
      const res = await as(admin).get('/api/v1/admin/roles').expect(200);
      const codes = res.body.data.map((r: { code: string }) => r.code);
      expect(codes).toEqual([
        'ADMIN',
        'CUSTOMER',
        'MERCHANT',
        'SUPER_ADMIN',
        'SUPPORT',
      ]);
      const supportRole = res.body.data.find(
        (r: { code: string }) => r.code === 'SUPPORT',
      );
      expect(supportRole.permissions).toEqual(['accounts:read', 'kyc:read', 'transactions:read', 'users:read']);
    });
  });

  describe('GET /admin/users', () => {
    it('filters by email and paginates with a cursor', async () => {
      const q = `-${run}${DOMAIN}`;
      const page1 = await as(admin)
        .get(`/api/v1/admin/users?limit=2&email=${encodeURIComponent(q)}`)
        .expect(200);
      expect(page1.body.data.items).toHaveLength(2);
      expect(page1.body.data.nextCursor).toEqual(expect.any(String));

      const seen = new Set<string>(
        page1.body.data.items.map((u: { id: string }) => u.id),
      );
      let cursor = page1.body.data.nextCursor;
      while (cursor) {
        const next = await as(admin)
          .get(
            `/api/v1/admin/users?limit=2&email=${encodeURIComponent(q)}&cursor=${cursor}`,
          )
          .expect(200);
        for (const u of next.body.data.items) {
          expect(seen.has(u.id)).toBe(false); // no duplicates across pages
          seen.add(u.id);
        }
        cursor = next.body.data.nextCursor;
      }
      expect(seen.size).toBe(5); // every test user, exactly once
    });

    it('never returns password hashes', async () => {
      const res = await as(admin)
        .get(`/api/v1/admin/users/${customer.id}`)
        .expect(200);
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
      expect(res.body.data.roles).toEqual(['CUSTOMER']);
    });

    it('rejects bad input: limit > 100, bad cursor, bad uuid; unknown id 404', async () => {
      await as(admin).get('/api/v1/admin/users?limit=101').expect(400);
      await as(admin).get('/api/v1/admin/users?cursor=garbage').expect(400);
      await as(admin).get('/api/v1/admin/users/not-a-uuid').expect(400);
      await as(admin).get(`/api/v1/admin/users/${randomUUID()}`).expect(404);
    });
  });

  describe('block / unblock', () => {
    it('admin blocks a customer: their token and refresh token stop working', async () => {
      const victim = await makeUser('victim');
      const res = await as(admin)
        .post(`/api/v1/admin/users/${victim.id}/block`)
        .expect(200);
      expect(res.body.data.status).toBe('BLOCKED');

      await as(victim).get('/api/v1/users/me').expect(401);
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: victim.refreshToken })
        .expect(401);
      await api()
        .post('/api/v1/auth/login')
        .send({ email: email('victim'), password: PASSWORD })
        .expect(401);

      // Blocking twice is a conflict, not a silent success.
      await as(admin)
        .post(`/api/v1/admin/users/${victim.id}/block`)
        .expect(409);

      const un = await as(admin)
        .post(`/api/v1/admin/users/${victim.id}/unblock`)
        .expect(200);
      expect(un.body.data.status).toBe('ACTIVE');
      await api()
        .post('/api/v1/auth/login')
        .send({ email: email('victim'), password: PASSWORD })
        .expect(200);
    });

    it('cannot block yourself, an equal, or someone above you', async () => {
      await as(admin).post(`/api/v1/admin/users/${admin.id}/block`).expect(403);
      await as(admin)
        .post(`/api/v1/admin/users/${admin2.id}/block`)
        .expect(403);
      await as(admin)
        .post(`/api/v1/admin/users/${superAdmin.id}/block`)
        .expect(403);
      await as(superAdmin)
        .post(`/api/v1/admin/users/${superAdmin.id}/block`)
        .expect(403);
    });
  });

  describe('role management', () => {
    it('admin grants MERCHANT; idempotent; takes effect at once', async () => {
      const u = await makeUser('merchant');
      const r1 = await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/MERCHANT`)
        .expect(200);
      expect(r1.body.data.roles).toEqual(['CUSTOMER', 'MERCHANT']);
      await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/MERCHANT`)
        .expect(200);

      // Same access token, new role visible immediately (roles not in token).
      const me = await as(u).get('/api/v1/users/me').expect(200);
      expect(me.body.data.roles).toEqual(['CUSTOMER', 'MERCHANT']);
    });

    it('granting SUPPORT gives admin read access on the same token', async () => {
      const u = await makeUser('promoted');
      await as(u).get('/api/v1/admin/users').expect(403);
      await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/SUPPORT`)
        .expect(200);
      await as(u).get('/api/v1/admin/users').expect(200);
      await as(admin)
        .del(`/api/v1/admin/users/${u.id}/roles/SUPPORT`)
        .expect(200);
      await as(u).get('/api/v1/admin/users').expect(403);
    });

    it('admin cannot grant ADMIN or SUPER_ADMIN; super admin can grant ADMIN', async () => {
      const u = await makeUser('to-admin');
      await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/ADMIN`)
        .expect(403);
      await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/SUPER_ADMIN`)
        .expect(403);
      const res = await as(superAdmin)
        .put(`/api/v1/admin/users/${u.id}/roles/ADMIN`)
        .expect(200);
      expect(res.body.data.roles).toContain('ADMIN');
    });

    it('nobody can change their own roles', async () => {
      await as(admin)
        .put(`/api/v1/admin/users/${admin.id}/roles/SUPER_ADMIN`)
        .expect(403);
      await as(superAdmin)
        .del(`/api/v1/admin/users/${superAdmin.id}/roles/SUPER_ADMIN`)
        .expect(403);
    });

    it('a user keeps at least one role; unknown roles are rejected', async () => {
      const u = await makeUser('last-role');
      await as(admin)
        .del(`/api/v1/admin/users/${u.id}/roles/CUSTOMER`)
        .expect(409);
      await as(admin)
        .del(`/api/v1/admin/users/${u.id}/roles/MERCHANT`)
        .expect(404);
      await as(admin)
        .put(`/api/v1/admin/users/${u.id}/roles/GOD_MODE`)
        .expect(400);
    });
  });
});
