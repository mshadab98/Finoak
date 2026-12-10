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

const DOMAIN = '@test.ledgoryx.local';
const PASSWORD = 'Correct-horse-42';
const NEW_PASSWORD = 'Brand-new-pass-77';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `users-${name}-${run}${DOMAIN}`;

const noThrottle = {
  increment: async () => ({
    totalHits: 1,
    timeToExpire: 60,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

describe('Users (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  /** Registers + logs in; returns tokens. */
  async function signUp(name: string) {
    await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: 'Test User' })
      .expect(201);
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: email(name), password: PASSWORD })
      .expect(200);
    return res.body.data as { accessToken: string; refreshToken: string };
  }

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
  });

  afterAll(async () => {
    const db = app.get(DataSource);
    const users: { id: string; email: string }[] = await db.query(
      `SELECT id, email FROM users WHERE email LIKE $1`,
      [`users-%-${run}${DOMAIN}`],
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

  it('all /users/me routes require a token (401)', async () => {
    await api().get('/api/v1/users/me').expect(401);
    await api().patch('/api/v1/users/me').send({ fullName: 'X Y' }).expect(401);
    await api()
      .post('/api/v1/users/me/password')
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(401);
  });

  it('GET /users/me returns the own profile without secrets', async () => {
    const { accessToken } = await signUp('get');
    const res = await api()
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.data).toMatchObject({
      email: email('get'),
      fullName: 'Test User',
      status: 'ACTIVE',
    });
    expect(JSON.stringify(res.body)).not.toMatch(
      /password|failedLogin|lockedUntil/i,
    );
  });

  describe('PATCH /users/me', () => {
    it('updates the full name (trimmed)', async () => {
      const { accessToken } = await signUp('patch');
      const res = await api()
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ fullName: '  Asha Verma  ' })
        .expect(200);
      expect(res.body.data.fullName).toBe('Asha Verma');
    });

    it.each([
      ['email', { fullName: 'A B', email: 'hacker@example.com' }],
      ['status', { fullName: 'A B', status: 'ACTIVE' }],
      ['lockout', { fullName: 'A B', failedLoginCount: 0 }],
      ['id', { fullName: 'A B', id: randomUUID() }],
    ])('rejects changing %s (400)', async (_label, body) => {
      const { accessToken } = await signUp(`deny-${_label}`);
      await api()
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(body)
        .expect(400);
    });

    it('rejects an invalid name', async () => {
      const { accessToken } = await signUp('badname');
      await api()
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ fullName: 'A' })
        .expect(400);
    });
  });

  describe('POST /users/me/password', () => {
    it('wrong current password: 400, password unchanged', async () => {
      const { accessToken } = await signUp('pw-wrong');
      await api()
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentPassword: 'Wrong-pass-99', newPassword: NEW_PASSWORD })
        .expect(400);
      await api()
        .post('/api/v1/auth/login')
        .send({ email: email('pw-wrong'), password: PASSWORD })
        .expect(200);
    });

    it('weak new password: 400', async () => {
      const { accessToken } = await signUp('pw-weak');
      await api()
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentPassword: PASSWORD, newPassword: 'weak' })
        .expect(400);
    });

    it('success: new password works, old fails, all sessions signed out', async () => {
      const { accessToken, refreshToken } = await signUp('pw-ok');

      await api()
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
        .expect(204);

      // Other devices' refresh tokens are revoked.
      await api()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);

      await api()
        .post('/api/v1/auth/login')
        .send({ email: email('pw-ok'), password: PASSWORD })
        .expect(401);
      await api()
        .post('/api/v1/auth/login')
        .send({ email: email('pw-ok'), password: NEW_PASSWORD })
        .expect(200);
    });
  });

  it('one user cannot see or change another user', async () => {
    const a = await signUp('iso-a');
    await signUp('iso-b');
    // There is no user id in any /users/me route: A's token only ever
    // reaches A's own row.
    const res = await api()
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${a.accessToken}`)
      .send({ fullName: 'Changed By A' })
      .expect(200);
    expect(res.body.data.email).toBe(email('iso-a'));

    const [b] = await app
      .get(DataSource)
      .query(`SELECT full_name FROM users WHERE email = $1`, [email('iso-b')]);
    expect(b.full_name).toBe('Test User');
  });
});
