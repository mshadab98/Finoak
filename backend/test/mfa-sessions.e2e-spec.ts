import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

const DOMAIN = '@test.ledgoryx.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `mfa-${name}-${run}${DOMAIN}`;

const noThrottle = {
  increment: async () => ({
    totalHits: 1,
    timeToExpire: 60,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

/** Base32 (otpauth secret) → bytes. */
function base32ToBytes(text: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of text.toUpperCase()) {
    const index = alphabet.indexOf(char);
    if (index >= 0) {
      bits += index.toString(2).padStart(5, '0');
    }
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP (SHA-1, 6 digits, 30s), जैसा authenticator app बनाता है। */
function totp(secret: string, stepOffset: number): string {
  const step = Math.floor(Date.now() / 30000) + stepOffset;
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', base32ToBytes(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return value.toString().padStart(6, '0');
}

/** एक code जो अभी के सही codes में से कोई नहीं है। */
function wrongCode(secret: string): string {
  const valid = [totp(secret, -1), totp(secret, 0), totp(secret, 1)];
  let candidate = 100000;
  while (valid.includes(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
}

/** Step की सीमा के बिल्कुल पास हों तो अगले step तक रुको (flaky test से बचाव)। */
async function awayFromStepEdge(): Promise<void> {
  const intoStep = Date.now() % 30000;
  if (intoStep > 22000) {
    await new Promise((resolve) => setTimeout(resolve, 30500 - intoStep));
  }
}

describe('MFA & Sessions (e2e)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());

  async function signUp(name: string) {
    await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: 'Test User' })
      .expect(201);
    return login(name);
  }

  async function login(name: string) {
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: email(name), password: PASSWORD })
      .expect(200);
    return res.body.data as { accessToken: string; refreshToken: string };
  }

  /** MFA चालू करो; secret और recovery codes लौटाओ। */
  async function enableMfa(accessToken: string) {
    const enroll = await api()
      .post('/api/v1/users/me/mfa/enroll')
      .auth(accessToken, { type: 'bearer' })
      .expect(200);
    const uri: string = enroll.body.data.otpauthUri;
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    const secret = new URL(uri).searchParams.get('secret') as string;

    const confirm = await api()
      .post('/api/v1/users/me/mfa/confirm')
      .auth(accessToken, { type: 'bearer' })
      .send({ code: totp(secret, -1) })
      .expect(200);
    const recoveryCodes: string[] = confirm.body.data.recoveryCodes;
    return { secret, recoveryCodes };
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
      [`mfa-%-${run}${DOMAIN}`],
    );
    const ids = users.map((u) => u.id);
    const hashes = users.map((u) =>
      createHash('sha256').update(u.email).digest('hex'),
    );
    await db.query(`DELETE FROM mfa_failures WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM mfa_recovery_codes WHERE user_id = ANY($1)`, [ids]);
    await db.query(`DELETE FROM mfa_totp WHERE user_id = ANY($1)`, [ids]);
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

  it('MFA and sessions routes require a token (401)', async () => {
    await api().get('/api/v1/users/me/mfa').expect(401);
    await api().post('/api/v1/users/me/mfa/enroll').expect(401);
    await api().get('/api/v1/users/me/sessions').expect(401);
    await api().post('/api/v1/users/me/sessions/revoke-all').expect(401);
  });

  it('enroll → confirm → login needs a second factor; secret stays encrypted', async () => {
    await awayFromStepEdge();
    const { accessToken } = await signUp('login');

    const before = await api()
      .get('/api/v1/users/me/mfa')
      .auth(accessToken, { type: 'bearer' })
      .expect(200);
    expect(before.body.data).toEqual({ enrolled: false, remainingRecoveryCodes: 0 });

    const { secret, recoveryCodes } = await enableMfa(accessToken);
    expect(recoveryCodes.length).toBeGreaterThan(0);

    // DB में secret plaintext नहीं है (Rule 02/12)
    const db = app.get(DataSource);
    const rows: { secret: string }[] = await db.query(
      `SELECT t.secret FROM mfa_totp t JOIN users u ON u.id::text = t.user_id
        WHERE u.email = $1`,
      [email('login')],
    );
    expect(rows[0].secret).not.toContain(secret);

    // दोबारा enroll → 409
    await api()
      .post('/api/v1/users/me/mfa/enroll')
      .auth(accessToken, { type: 'bearer' })
      .expect(409);

    // बिना code → 401 mfa_required
    const missing = await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD })
      .expect(401);
    expect(missing.body.error).toBe('mfa_required');
    expect(missing.body.data).toBeUndefined();

    // गलत code → 401
    await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, mfaCode: wrongCode(secret) })
      .expect(401);

    // सही code → tokens
    const ok = await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, mfaCode: totp(secret, 0) })
      .expect(200);
    expect(ok.body.data.accessToken).toEqual(expect.any(String));

    // वही code दोबारा → 401 (replay)
    await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, mfaCode: totp(secret, 0) })
      .expect(401);

    // Recovery code एक बार चलता है
    await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, recoveryCode: recoveryCodes[0] })
      .expect(200);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, recoveryCode: recoveryCodes[0] })
      .expect(401);

    const status = await api()
      .get('/api/v1/users/me/mfa')
      .auth(accessToken, { type: 'bearer' })
      .expect(200);
    expect(status.body.data).toEqual({
      enrolled: true,
      remainingRecoveryCodes: recoveryCodes.length - 1,
    });

    // नए recovery codes: सही code चाहिए, पुराने बेकार
    const regenerated = await api()
      .post('/api/v1/users/me/mfa/recovery-codes')
      .auth(accessToken, { type: 'bearer' })
      .send({ code: totp(secret, 1) })
      .expect(200);
    expect(regenerated.body.data.recoveryCodes.length).toBe(recoveryCodes.length);
    await api()
      .post('/api/v1/auth/login')
      .send({ email: email('login'), password: PASSWORD, recoveryCode: recoveryCodes[1] })
      .expect(401);
  }, 60000);

  it('disable needs the password and a valid code', async () => {
    await awayFromStepEdge();
    const { accessToken } = await signUp('disable');
    const { secret } = await enableMfa(accessToken);

    await api()
      .post('/api/v1/users/me/mfa/disable')
      .auth(accessToken, { type: 'bearer' })
      .send({ currentPassword: 'Wrong-pass-123', code: totp(secret, 0) })
      .expect(401);
    await api()
      .post('/api/v1/users/me/mfa/disable')
      .auth(accessToken, { type: 'bearer' })
      .send({ currentPassword: PASSWORD, code: 'abc' })
      .expect(400);
    await api()
      .post('/api/v1/users/me/mfa/disable')
      .auth(accessToken, { type: 'bearer' })
      .send({ currentPassword: PASSWORD, code: totp(secret, 0) })
      .expect(204);

    const status = await api()
      .get('/api/v1/users/me/mfa')
      .auth(accessToken, { type: 'bearer' })
      .expect(200);
    expect(status.body.data.enrolled).toBe(false);
    await login('disable'); // अब बिना code login
  }, 60000);

  it('disable without MFA enrolled is refused', async () => {
    const { accessToken } = await signUp('nomfa');
    await api()
      .post('/api/v1/users/me/mfa/disable')
      .auth(accessToken, { type: 'bearer' })
      .send({ currentPassword: PASSWORD, code: '123456' })
      .expect(401);
  });

  it('lists own sessions and revokes one; others cannot touch it', async () => {
    const first = await signUp('sess');
    const second = await login('sess');
    const other = await signUp('other');

    const list = await api()
      .get('/api/v1/users/me/sessions')
      .auth(first.accessToken, { type: 'bearer' })
      .expect(200);
    expect(list.body.data).toHaveLength(2);
    const sessionIds: string[] = list.body.data.map((s: { id: string }) => s.id);

    // दूसरा user इसे बंद नहीं कर सकता → 404
    await api()
      .delete(`/api/v1/users/me/sessions/${sessionIds[0]}`)
      .auth(other.accessToken, { type: 'bearer' })
      .expect(404);
    await api()
      .delete('/api/v1/users/me/sessions/bad%20id')
      .auth(first.accessToken, { type: 'bearer' })
      .expect(400);

    // पहला session (सबसे नया = second login) बंद करो
    await api()
      .delete(`/api/v1/users/me/sessions/${sessionIds[0]}`)
      .auth(first.accessToken, { type: 'bearer' })
      .expect(204);
    await api()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: second.refreshToken })
      .expect(401);

    const after = await api()
      .get('/api/v1/users/me/sessions')
      .auth(first.accessToken, { type: 'bearer' })
      .expect(200);
    expect(after.body.data).toHaveLength(1);

    // revoke-all → बाकी भी बंद
    await api()
      .post('/api/v1/users/me/sessions/revoke-all')
      .auth(first.accessToken, { type: 'bearer' })
      .expect(204);
    await api()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);
  });
});
