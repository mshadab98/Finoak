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

const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `acc-${name}-${run}${DOMAIN}`;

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
}

describe('Bank accounts (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let noKyc: Actor;
  let minKyc: Actor;
  let fullKyc: Actor;
  let support: Actor;
  let admin: Actor;
  const api = () => request(app.getHttpServer());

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
    return { id: reg.body.data.id, token: login.body.data.accessToken };
  }

  /** Test के लिए KYC सीधे APPROVED (KYC flow का अपना अलग test है)। */
  async function approveKyc(userId: string, level: string) {
    await db.query(
      `INSERT INTO kyc_requests (subject_type, subject_id, level, status, reviewed_by, reviewed_at)
       VALUES ('USER', $1, $2, 'APPROVED', $3, now())`,
      [userId, level, admin.id],
    );
  }

  const open = (actor: Actor, type: string) =>
    api()
      .post('/api/v1/users/me/accounts')
      .auth(actor.token, { type: 'bearer' })
      .send({ type });

  const asAdmin = (actor: Actor, method: 'get' | 'post', path: string) =>
    api()[method](`/api/v1/admin/accounts${path}`).auth(actor.token, { type: 'bearer' });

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
    admin = await makeUser('admin', 'ADMIN');
    support = await makeUser('support', 'SUPPORT');
    noKyc = await makeUser('nokyc');
    minKyc = await makeUser('min');
    fullKyc = await makeUser('full');
    await approveKyc(minKyc.id, 'MIN');
    await approveKyc(fullKyc.id, 'FULL');
    await approveKyc(admin.id, 'FULL');
  });

  afterAll(async () => {
    const users: { id: string; email: string }[] = await db.query(
      `SELECT id, email FROM users WHERE email LIKE $1`,
      [`acc-%-${run}${DOMAIN}`],
    );
    const ids: string[] = [];
    const hashes: string[] = [];
    for (const user of users) {
      ids.push(user.id);
      hashes.push(createHash('sha256').update(user.email).digest('hex'));
    }
    const ledgerRows: { ledger_account_id: string }[] = await db.query(
      `SELECT ledger_account_id FROM accounts WHERE user_id = ANY($1)`,
      [ids],
    );
    const ledgerIds: string[] = [];
    for (const row of ledgerRows) {
      ledgerIds.push(row.ledger_account_id);
    }
    await db.query(`DELETE FROM accounts WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM ledger_accounts WHERE id = ANY($1)`, [ledgerIds]);
    await db.query(`DELETE FROM kyc_requests WHERE subject_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM refresh_token_revocations WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM refresh_tokens WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM login_attempts WHERE email_hash = ANY($1)`, [hashes]);
    await db.query(`DELETE FROM user_roles WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
    await app.close();
  });

  it('needs a sign-in', async () => {
    await api().get('/api/v1/users/me/accounts').expect(401);
  });

  it('blocks opening without approved KYC', async () => {
    await open(noKyc, 'WALLET').expect(403);
    await open(minKyc, 'SAVINGS').expect(403);
  });

  it('validates the body: MERCHANT and unknown fields are rejected', async () => {
    await open(fullKyc, 'MERCHANT').expect(400);
    await api()
      .post('/api/v1/users/me/accounts')
      .auth(fullKyc.token, { type: 'bearer' })
      .send({ type: 'WALLET', balance: 1000000 })
      .expect(400);
  });

  it('opens a wallet with MIN KYC: zero balance, masked number in list', async () => {
    const res = await open(minKyc, 'WALLET').expect(201);
    const account = res.body.data;
    expect(account.type).toBe('WALLET');
    expect(account.status).toBe('ACTIVE');
    expect(account.currency).toBe('INR');
    expect(account.balanceMinor).toBe('0');
    expect(account.accountNumber).toMatch(/^7[0-9]{13}$/);
    expect(account.accountNumberMasked).toBe(
      'XXXXXXXXXX' + account.accountNumber.slice(10),
    );

    const list = await api()
      .get('/api/v1/users/me/accounts')
      .auth(minKyc.token, { type: 'bearer' })
      .expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].accountNumber).toBeUndefined();

    // Ledger account बना: LIABILITY, customer, balance 0
    const ledger = await db.query(
      `SELECT l.type, l.is_customer_account, l.balance FROM accounts a
         JOIN ledger_accounts l ON l.id = a.ledger_account_id WHERE a.id = $1`,
      [account.id],
    );
    expect(ledger[0]).toEqual({ type: 'LIABILITY', is_customer_account: true, balance: '0' });
  });

  it('allows only one open account of a type, even under concurrency', async () => {
    const results = await Promise.all([
      open(fullKyc, 'SAVINGS'),
      open(fullKyc, 'SAVINGS'),
      open(fullKyc, 'SAVINGS'),
    ]);
    const codes: number[] = [];
    for (const result of results) {
      codes.push(result.status);
    }
    codes.sort(compareNumbers);
    expect(codes).toEqual([201, 409, 409]);
    await open(fullKyc, 'WALLET').expect(201);
  });

  it("hides other people's accounts (404)", async () => {
    const mine = await api()
      .get('/api/v1/users/me/accounts')
      .auth(fullKyc.token, { type: 'bearer' })
      .expect(200);
    const otherId = mine.body.data[0].id;
    await api()
      .get(`/api/v1/users/me/accounts/${otherId}`)
      .auth(minKyc.token, { type: 'bearer' })
      .expect(404);
    await api()
      .get('/api/v1/users/me/accounts/not-a-uuid')
      .auth(minKyc.token, { type: 'bearer' })
      .expect(400);
  });

  it('admin area: customer 403, support can read but not change', async () => {
    await asAdmin(minKyc, 'get', '').expect(403);
    const list = await asAdmin(support, 'get', `?userId=${fullKyc.id}`).expect(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0].accountNumber).toBeUndefined();
    expect(list.body.data[0].accountNumberMasked).toMatch(/^X{10}[0-9]{4}$/);
    await asAdmin(support, 'post', `/${list.body.data[0].id}/freeze`)
      .send({ reason: 'Suspicious activity' })
      .expect(403);
  });

  it('admin freezes, unfreezes and closes; bad transitions are 409', async () => {
    const mine = await api()
      .get('/api/v1/users/me/accounts')
      .auth(minKyc.token, { type: 'bearer' });
    const id = mine.body.data[0].id;

    await asAdmin(admin, 'post', `/${id}/freeze`).send({}).expect(400);
    const frozen = await asAdmin(admin, 'post', `/${id}/freeze`)
      .send({ reason: 'Suspicious activity' })
      .expect(200);
    expect(frozen.body.data.status).toBe('FROZEN');
    expect(frozen.body.data.statusReason).toBe('Suspicious activity');
    await asAdmin(admin, 'post', `/${id}/freeze`).send({ reason: 'Again please' }).expect(409);

    const active = await asAdmin(admin, 'post', `/${id}/unfreeze`).expect(200);
    expect(active.body.data.status).toBe('ACTIVE');
    expect(active.body.data.statusReason).toBeNull();
    await asAdmin(admin, 'post', `/${id}/unfreeze`).expect(409);

    const closed = await asAdmin(admin, 'post', `/${id}/close`)
      .send({ reason: 'Customer request' })
      .expect(200);
    expect(closed.body.data.status).toBe('CLOSED');
    expect(closed.body.data.closedAt).not.toBeNull();
    await asAdmin(admin, 'post', `/${id}/unfreeze`).expect(409);
    await asAdmin(admin, 'post', `/${id}/close`).send({ reason: 'Close again' }).expect(409);

    // बंद होने के बाद नया wallet खोल सकते हैं
    await open(minKyc, 'WALLET').expect(201);
  });

  it('refuses to close an account that still holds money', async () => {
    const list = await asAdmin(admin, 'get', `?userId=${fullKyc.id}&status=ACTIVE`).expect(200);
    const account = list.body.data[0];
    // सिर्फ test setup: ledger module (Module 3) से पहले balance सीधे set
    await db.query(
      `UPDATE ledger_accounts SET balance = 5000
        WHERE id = (SELECT ledger_account_id FROM accounts WHERE id = $1)`,
      [account.id],
    );
    await asAdmin(admin, 'post', `/${account.id}/close`)
      .send({ reason: 'Customer request' })
      .expect(400);
    const after = await asAdmin(admin, 'get', `/${account.id}`).expect(200);
    expect(after.body.data.status).toBe('ACTIVE');
    expect(after.body.data.balanceMinor).toBe('5000');
  });

  it('DB refuses a negative customer balance', async () => {
    const rows = await db.query(
      `SELECT ledger_account_id FROM accounts WHERE user_id = $1 LIMIT 1`,
      [fullKyc.id],
    );
    await expect(
      db.query(`UPDATE ledger_accounts SET balance = -1 WHERE id = $1`, [
        rows[0].ledger_account_id,
      ]),
    ).rejects.toThrow(/chk_ledger_accounts_customer_balance/);
  });

  it('an admin cannot change their own account', async () => {
    const res = await open(admin, 'WALLET').expect(201);
    await asAdmin(admin, 'post', `/${res.body.data.id}/freeze`)
      .send({ reason: 'Self freeze attempt' })
      .expect(403);
  });

  it('admin gets 404 for an unknown account', async () => {
    await asAdmin(admin, 'get', `/${randomUUID()}`).expect(404);
  });
});

/** Numbers को छोटे से बड़े क्रम में रखने के लिए। */
function compareNumbers(first: number, second: number): number {
  return first - second;
}
