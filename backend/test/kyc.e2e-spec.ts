import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

const DOMAIN = '@test.ledgoryx.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `kyc-${name}-${run}${DOMAIN}`;
const PDF = Buffer.from('%PDF-1.4\n% dummy KYC document for tests\n');
const NUMBER = 'DUMMY-ABCD1234';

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

describe('KYC (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let storageDir: string;
  let customer: Actor;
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

  function submit(actor: Actor, fields: Record<string, string>, file?: Buffer) {
    let req = api()
      .post('/api/v1/users/me/kyc')
      .auth(actor.token, { type: 'bearer' });
    for (const key of Object.keys(fields)) {
      req = req.field(key, fields[key]);
    }
    if (file !== undefined) {
      req = req.attach('file', file, 'doc.pdf');
    }
    return req;
  }

  const validFields = { level: 'MIN', documentType: 'PAN', documentNumber: NUMBER };

  beforeAll(async () => {
    storageDir = await mkdtemp(join(tmpdir(), 'ledgoryx-kyc-'));
    process.env.KYC_STORAGE_DIR = storageDir;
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
  });

  afterAll(async () => {
    const users: { id: string; email: string }[] = await db.query(
      `SELECT id, email FROM users WHERE email LIKE $1`,
      [`kyc-%-${run}${DOMAIN}`],
    );
    const ids = users.map((u) => u.id);
    const hashes = users.map((u) =>
      createHash('sha256').update(u.email).digest('hex'),
    );
    await db.query(
      `DELETE FROM kyc_documents WHERE kyc_request_id IN
         (SELECT id FROM kyc_requests WHERE subject_id = ANY($1))`,
      [ids],
    );
    await db.query(`DELETE FROM kyc_requests WHERE subject_id = ANY($1)`, [ids]);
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
    await rm(storageDir, { recursive: true, force: true });
    delete process.env.KYC_STORAGE_DIR;
  });

  it('requires a token, and customers cannot use the admin API', async () => {
    await api().get('/api/v1/users/me/kyc').expect(401);
    await api().get('/api/v1/admin/kyc/requests').expect(401);
    await api()
      .get('/api/v1/admin/kyc/requests')
      .auth(customer.token, { type: 'bearer' })
      .expect(403);
  });

  it('validates input: dummy numbers only, real file types only, file required', async () => {
    const realLooking = await submit(customer, { ...validFields, documentNumber: 'ABCDE1234F' }, PDF).expect(400);
    expect(JSON.stringify(realLooking.body)).not.toContain('ABCDE1234F');
    await submit(customer, { ...validFields, level: 'GOLD' }, PDF).expect(400);
    await submit(customer, { ...validFields, extra: 'x' }, PDF).expect(400);
    await submit(customer, validFields).expect(400);
    await submit(customer, validFields, Buffer.from('MZ fake exe')).expect(400);
    await submit(customer, validFields, Buffer.alloc(2 * 1024 * 1024 + 10, 0x25)).expect(413);
    expect(await readdir(storageDir)).toHaveLength(0);
  });

  it('full flow: submit → pending → admin reviews → approved', async () => {
    const before = await api()
      .get('/api/v1/users/me/kyc')
      .auth(customer.token, { type: 'bearer' })
      .expect(200);
    expect(before.body.data).toEqual({ approvedLevel: 'NONE', latestRequest: null });

    const created = await submit(customer, validFields, PDF).expect(201);
    const requestId: string = created.body.data.id;
    expect(created.body.data.status).toBe('PENDING');

    // दूसरी pending request नहीं, और फालतू file नहीं बचती
    await submit(customer, { ...validFields, level: 'FULL' }, PDF).expect(409);
    expect(await readdir(storageDir)).toHaveLength(1);

    // DB में number plaintext नहीं (Rule 12)
    const docs: { number_encrypted: string; number_masked: string }[] = await db.query(
      `SELECT number_encrypted, number_masked FROM kyc_documents WHERE kyc_request_id = $1`,
      [requestId],
    );
    expect(docs[0].number_encrypted).not.toContain(NUMBER);
    expect(docs[0].number_masked).toBe('XXXXXXXXXX1234');

    // SUPPORT देख सकता है, approve नहीं
    const list = await api()
      .get('/api/v1/admin/kyc/requests?status=PENDING')
      .auth(support.token, { type: 'bearer' })
      .expect(200);
    expect(list.body.data.some((r: { id: string }) => r.id === requestId)).toBe(true);
    await api()
      .post(`/api/v1/admin/kyc/requests/${requestId}/approve`)
      .auth(support.token, { type: 'bearer' })
      .expect(403);

    // Details: number सिर्फ masked
    const detail = await api()
      .get(`/api/v1/admin/kyc/requests/${requestId}`)
      .auth(admin.token, { type: 'bearer' })
      .expect(200);
    expect(JSON.stringify(detail.body)).not.toContain(NUMBER);
    const doc = detail.body.data.documents[0];
    expect(doc.numberMasked).toBe('XXXXXXXXXX1234');
    expect(doc.mimeType).toBe('application/pdf');

    // File download: वही bytes, attachment के रूप में
    const file = await api()
      .get(`/api/v1/admin/kyc/documents/${doc.id}/file`)
      .auth(admin.token, { type: 'bearer' })
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);
    expect(file.headers['content-disposition']).toMatch(/^attachment/);
    await api()
      .get(`/api/v1/admin/kyc/documents/${doc.id}/file`)
      .auth(customer.token, { type: 'bearer' })
      .expect(403);

    // Reject बिना कारण → 400
    await api()
      .post(`/api/v1/admin/kyc/requests/${requestId}/reject`)
      .auth(admin.token, { type: 'bearer' })
      .send({})
      .expect(400);

    // दो admins एक साथ approve करें → सिर्फ एक जीतेगा
    const secondAdmin = await makeUser('admin2', 'SUPER_ADMIN');
    const results = await Promise.all([
      api()
        .post(`/api/v1/admin/kyc/requests/${requestId}/approve`)
        .auth(admin.token, { type: 'bearer' }),
      api()
        .post(`/api/v1/admin/kyc/requests/${requestId}/reject`)
        .auth(secondAdmin.token, { type: 'bearer' })
        .send({ reason: 'Not readable at all' }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);

    const after = await api()
      .get('/api/v1/users/me/kyc')
      .auth(customer.token, { type: 'bearer' })
      .expect(200);
    expect(after.body.data.latestRequest.id).toBe(requestId);
    expect(after.body.data.latestRequest).not.toHaveProperty('reviewedBy');
    if (after.body.data.latestRequest.status === 'APPROVED') {
      expect(after.body.data.approvedLevel).toBe('MIN');
      await submit(customer, validFields, PDF).expect(409);
    } else {
      expect(after.body.data.latestRequest.rejectionReason).toBe('Not readable at all');
    }
  });

  it('rejected user can resubmit; reviewer cannot review own KYC', async () => {
    const created = await submit(admin, { ...validFields, documentType: 'PASSPORT' }, PDF).expect(201);
    const requestId: string = created.body.data.id;

    // अपना KYC खुद approve नहीं
    await api()
      .post(`/api/v1/admin/kyc/requests/${requestId}/approve`)
      .auth(admin.token, { type: 'bearer' })
      .expect(403);

    const other = await makeUser('reviewer', 'ADMIN');
    await api()
      .post(`/api/v1/admin/kyc/requests/${requestId}/reject`)
      .auth(other.token, { type: 'bearer' })
      .send({ reason: 'Photo is blurry' })
      .expect(200);
    await api()
      .post(`/api/v1/admin/kyc/requests/${requestId}/approve`)
      .auth(other.token, { type: 'bearer' })
      .expect(409);

    // Reject के बाद दोबारा भेज सकते हैं
    await submit(admin, { ...validFields, documentType: 'PASSPORT' }, PDF).expect(201);
  });

  it('unknown ids give 404, bad ids give 400', async () => {
    await api()
      .get(`/api/v1/admin/kyc/requests/${randomUUID()}`)
      .auth(admin.token, { type: 'bearer' })
      .expect(404);
    await api()
      .get('/api/v1/admin/kyc/requests/not-a-uuid')
      .auth(admin.token, { type: 'bearer' })
      .expect(400);
    await api()
      .get(`/api/v1/admin/kyc/documents/${randomUUID()}/file`)
      .auth(admin.token, { type: 'bearer' })
      .expect(404);
  });
});
