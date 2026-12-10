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
 * Full sign-up / sign-in / refresh / logout flow against the real database.
 * Test users use a unique @test.ledgoryx.local email and are deleted after.
 */
const DOMAIN = '@test.ledgoryx.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `${name}-${run}${DOMAIN}`;

/** Lets the flow tests make many calls; throttling has its own test below. */
const noThrottle = {
  increment: async () => ({
    totalHits: 1,
    timeToExpire: 60,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

async function createApp(opts: { throttle: boolean }) {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }));
  if (!opts.throttle) {
    builder = builder.overrideProvider(ThrottlerStorage).useValue(noThrottle);
  }
  const app = (await builder.compile()).createNestApplication<
    INestApplication<App>
  >();
  setupApp(app);
  await app.init();
  return app;
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  const register = (e: string, password = PASSWORD) =>
    api()
      .post('/api/v1/auth/register')
      .send({ email: e, password, fullName: 'Test User' });
  const login = (e: string, password = PASSWORD) =>
    api().post('/api/v1/auth/login').send({ email: e, password });

  beforeAll(async () => {
    app = await createApp({ throttle: false });
  });

  afterAll(async () => {
    const db = app.get(DataSource);
    const users: { id: string; email: string }[] = await db.query(
      `SELECT id, email FROM users WHERE email LIKE $1`,
      [`%-${run}${DOMAIN}`],
    );
    const ids = users.map((u) => u.id);
    const hashes = users
      .map((u) => u.email)
      .concat(email('nobody'))
      .map((e) => createHash('sha256').update(e).digest('hex'));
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

  describe('register', () => {
    it('creates a user and never returns the password hash', async () => {
      const res = await register(email('reg')).expect(201);
      expect(res.body.data).toMatchObject({
        email: email('reg'),
        fullName: 'Test User',
        status: 'ACTIVE',
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    });

    it('stores the email lower-cased and the password hashed', async () => {
      await register(`  MiXeD-${run}${DOMAIN.toUpperCase()}  `).expect(201);
      const [row] = await app
        .get(DataSource)
        .query(`SELECT email, password_hash FROM users WHERE email = $1`, [
          email('mixed'),
        ]);
      expect(row.email).toBe(email('mixed'));
      expect(row.password_hash).not.toContain(PASSWORD);
    });

    it('rejects a duplicate email with 409', async () => {
      await register(email('dup')).expect(201);
      const res = await register(email('dup')).expect(409);
      expect(res.body.success).toBe(false);
    });

    it.each([
      ['too short', 'Ab1'],
      ['no digit', 'NoDigitsHere!'],
      ['no uppercase', 'lowercase-only-1'],
    ])('rejects a weak password (%s)', async (_label, password) => {
      await register(email('weak'), password).expect(400);
    });

    it('rejects an invalid email and unknown fields', async () => {
      await register('not-an-email').expect(400);
      await api()
        .post('/api/v1/auth/register')
        .send({
          email: email('x'),
          password: PASSWORD,
          fullName: 'X Y',
          role: 'ADMIN',
        })
        .expect(400);
    });
  });

  describe('login + protected routes', () => {
    beforeAll(async () => {
      await register(email('login')).expect(201);
    });

    it('returns an access and refresh token', async () => {
      const res = await login(email('login')).expect(200);
      expect(res.body.data).toMatchObject({
        tokenType: 'Bearer',
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: 900,
      });
    });

    it('wrong password and unknown email give the same 401', async () => {
      const a = await login(email('login'), 'Wrong-pass-99').expect(401);
      const b = await login(email('nobody')).expect(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it('GET /auth/me works with a token, 401 without', async () => {
      const { body } = await login(email('login')).expect(200);
      const me = await api()
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${body.data.accessToken}`)
        .expect(200);
      expect(me.body.data.email).toBe(email('login'));

      await api().get('/api/v1/auth/me').expect(401);
      await api()
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer not.a.real.token')
        .expect(401);
    });

    it('a blocked user is rejected immediately, even with a valid token', async () => {
      await register(email('blocked')).expect(201);
      const { body } = await login(email('blocked')).expect(200);
      await app
        .get(DataSource)
        .query(`UPDATE users SET status = 'BLOCKED' WHERE email = $1`, [
          email('blocked'),
        ]);
      await api()
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${body.data.accessToken}`)
        .expect(401);
      await login(email('blocked')).expect(401);
    });
  });

  describe('account lockout', () => {
    it('locks after 5 wrong passwords, even for the right one', async () => {
      await register(email('lock')).expect(201);
      for (let i = 0; i < 5; i++) {
        await login(email('lock'), 'Wrong-pass-99').expect(401);
      }
      await login(email('lock')).expect(401);

      const [row] = await app
        .get(DataSource)
        .query(
          `SELECT failed_login_count, locked_until FROM users WHERE email = $1`,
          [email('lock')],
        );
      expect(row.failed_login_count).toBe(5);
      expect(new Date(row.locked_until).getTime()).toBeGreaterThan(Date.now());
    });

    it('parallel wrong passwords cannot bypass the counter (atomic)', async () => {
      await register(email('race')).expect(201);
      await Promise.all(
        Array.from({ length: 8 }, () => login(email('race'), 'Wrong-pass-99')),
      );
      const [row] = await app
        .get(DataSource)
        .query(`SELECT failed_login_count FROM users WHERE email = $1`, [
          email('race'),
        ]);
      expect(row.failed_login_count).toBe(8);
    });
  });

  describe('refresh token rotation', () => {
    beforeAll(async () => {
      await register(email('refresh')).expect(201);
    });

    it('refresh returns a new pair; the old refresh token is spent', async () => {
      const { body } = await login(email('refresh')).expect(200);
      const first = body.data.refreshToken;

      const r1 = await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: first })
        .expect(200);
      expect(r1.body.data.refreshToken).not.toBe(first);

      // The new access token works.
      await api()
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${r1.body.data.accessToken}`)
        .expect(200);
    });

    it('reusing a spent token revokes the whole sign-in (theft detection)', async () => {
      const { body } = await login(email('refresh')).expect(200);
      const stolen = body.data.refreshToken;

      const r1 = await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: stolen })
        .expect(200);
      const successor = r1.body.data.refreshToken;

      // Attacker replays the old one: rejected, and the family is revoked.
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: stolen })
        .expect(401);
      // So the legitimate successor stops working too.
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: successor })
        .expect(401);
    });

    it('refresh tokens are stored hashed, never in plain text', async () => {
      const { body } = await login(email('refresh')).expect(200);
      const rows: { id: string }[] = await app
        .get(DataSource)
        .query(`SELECT id FROM refresh_tokens WHERE id = $1`, [
          body.data.refreshToken,
        ]);
      expect(rows).toHaveLength(0);
    });

    it('rejects a garbage refresh token with 401', async () => {
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'garbage' })
        .expect(401);
    });
  });

  describe('logout', () => {
    it('revokes the refresh token', async () => {
      await register(email('logout')).expect(201);
      const { body } = await login(email('logout')).expect(200);
      await api()
        .post('/api/v1/auth/logout')
        .send({ refreshToken: body.data.refreshToken })
        .expect(204);
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: body.data.refreshToken })
        .expect(401);
    });

    it('answers the same for an unknown token', async () => {
      await api()
        .post('/api/v1/auth/logout')
        .send({ refreshToken: 'unknown-token' })
        .expect(204);
    });
  });
});

describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createApp({ throttle: true });
  });
  afterAll(async () => {
    const hash = createHash('sha256').update(email('throttle')).digest('hex');
    await app
      .get(DataSource)
      .query(`DELETE FROM login_attempts WHERE email_hash = $1`, [hash]);
    await app.close();
  });

  it('allows 5 login attempts per minute per IP, then 429', async () => {
    const send = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: email('throttle'), password: 'Wrong-pass-99' });
    for (let i = 0; i < 5; i++) await send().expect(401);
    const res = await send().expect(429);
    expect(res.body.success).toBe(false);
  });
});
