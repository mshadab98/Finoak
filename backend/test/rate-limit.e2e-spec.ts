import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

/**
 * Rate limiting असली throttler storage के साथ (बाकी tests इसे बंद करते हैं)।
 *  - login के बाद limit हर user पर अलग (web portal से सारे admins एक IP से आते हैं)
 *  - admin पढ़ना 60/मिनट, reconciliation run 5/मिनट
 */
const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `rate-${name}-${run}${DOMAIN}`;

describe('Rate limiting (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let first = '';
  let second = '';
  const api = () => request(app.getHttpServer());

  async function makeAdmin(name: string): Promise<string> {
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: 'Rate Tester' })
      .expect(201);
    await db.query(`INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'ADMIN'`, [reg.body.data.id]);
    const login = await api().post('/api/v1/auth/login').send({ email: email(name), password: PASSWORD }).expect(200);
    return login.body.data.accessToken;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    first = await makeAdmin('one');
    second = await makeAdmin('two');
  });

  afterAll(async () => {
    await app.close();
  });

  it('admin reads: 60 per minute per admin, then 429; another admin is not affected', async () => {
    for (let index = 0; index < 60; index++) {
      await api().get('/api/v1/admin/roles').auth(first, { type: 'bearer' }).expect(200);
    }
    const blocked = await api().get('/api/v1/admin/roles').auth(first, { type: 'bearer' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    // उसी IP से दूसरा admin — उसकी अपनी गिनती
    await api().get('/api/v1/admin/roles').auth(second, { type: 'bearer' }).expect(200);
  });

  it('expensive admin action (reconciliation run): 5 per minute', async () => {
    const statuses: number[] = [];
    for (let index = 0; index < 6; index++) {
      const res = await api().post('/api/v1/admin/reconciliation/runs').auth(second, { type: 'bearer' });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((status) => status === 201 || status === 409)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it('login is limited per IP before authentication (brute force)', async () => {
    const statuses: number[] = [];
    for (let index = 0; index < 6; index++) {
      const res = await api().post('/api/v1/auth/login').send({ email: email('nobody'), password: 'Wrong-password-1' });
      statuses.push(res.status);
    }
    // पहले 2 logins beforeAll में हो चुके — 5 की limit जल्दी भरती है
    expect(statuses).toContain(429);
  });
});
