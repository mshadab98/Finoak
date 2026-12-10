import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { LedgerService } from './../src/modules/ledger/ledger.service.js';
import { SettlementsService } from './../src/modules/settlements/settlements.service.js';
import { setupApp } from './../src/setup-app.js';

/**
 * Settlements: merchant pending → MERCHANT account, platform fee के साथ।
 * Payments Module 4 में बनेंगे — यहाँ test उन्हें ledger posting से simulate करता है
 * (sandbox reserve → merchant pending), बिल्कुल वैसे जैसे payment engine करेगा।
 */
const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `settle-${name}-${run}${DOMAIN}`;

const noThrottle = {
  increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
};

interface Actor {
  id: string;
  token: string;
}

describe('Settlements (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Actor;
  let support: Actor;
  let shopOwner: Actor;
  let noKycUser: Actor;
  let merchant: { id: string; pendingLedgerAccountId: string; settlementAccountId: string };
  let reserveId = '';
  const api = () => request(app.getHttpServer());
  const key = () => `test-${randomUUID()}`;

  async function makeUser(name: string, role: string | null, kycLevel: string | null): Promise<Actor> {
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: `${name} Tester` })
      .expect(201);
    const id: string = reg.body.data.id;
    if (role !== null) {
      await db.query(`INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`, [id, role]);
    }
    if (kycLevel !== null) {
      await db.query(
        `INSERT INTO kyc_requests (subject_type, subject_id, level, status, reviewed_by, reviewed_at)
         VALUES ('USER', $1, $2, 'APPROVED', $1, now())`,
        [id, kycLevel],
      );
    }
    const login = await api().post('/api/v1/auth/login').send({ email: email(name), password: PASSWORD }).expect(200);
    return { id: id, token: login.body.data.accessToken };
  }

  /** Payment (CREDIT) या refund (DEBIT) simulate करो — merchant pending ledger पर। */
  async function simulate(kind: 'payment' | 'refund', amount: bigint): Promise<void> {
    const ledger = app.get(LedgerService);
    await db.transaction(async (manager) => {
      const ids = [reserveId, merchant.pendingLedgerAccountId].sort();
      for (const id of ids) {
        await manager.query(`SELECT id FROM ledger_accounts WHERE id = $1 FOR UPDATE`, [id]);
      }
      let reserveSide: 'DEBIT' | 'CREDIT' = 'DEBIT';
      let pendingSide: 'DEBIT' | 'CREDIT' = 'CREDIT';
      if (kind === 'refund') {
        reserveSide = 'CREDIT';
        pendingSide = 'DEBIT';
      }
      await ledger.post(manager, {
        type: 'DEPOSIT',
        referenceType: `test_${kind}`,
        referenceId: randomUUID(),
        description: `Simulated ${kind}`,
        createdBy: null,
        currency: 'INR',
        lines: [
          { ledgerAccountId: reserveId, direction: reserveSide, amount: amount },
          { ledgerAccountId: merchant.pendingLedgerAccountId, direction: pendingSide, amount: amount },
        ],
      });
    });
  }

  const settle = (actor: Actor, merchantId: string, body: Record<string, unknown> = { cutoff: new Date().toISOString() }, idem: string | null = key()) => {
    const req = api().post(`/api/v1/admin/merchants/${merchantId}/settlements`).auth(actor.token, { type: 'bearer' });
    if (idem !== null) {
      req.set('Idempotency-Key', idem);
    }
    return req.send(body);
  };

  async function getMerchant(): Promise<{ pendingBalanceMinor: string; availableBalanceMinor: string }> {
    const res = await api().get(`/api/v1/admin/merchants/${merchant.id}`).auth(admin.token, { type: 'bearer' }).expect(200);
    return res.body.data;
  }

  async function feeBalance(): Promise<bigint> {
    const rows = await db.query(`SELECT balance::text AS balance FROM ledger_accounts WHERE code = 'PLATFORM_FEE_REVENUE'`);
    return BigInt(rows[0].balance);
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
    db = app.get(DataSource);
    admin = await makeUser('admin', 'ADMIN', 'FULL');
    support = await makeUser('support', 'SUPPORT', null);
    shopOwner = await makeUser('shop', null, 'FULL');
    noKycUser = await makeUser('nokyc', null, null);
    const reserve = await db.query(`SELECT id FROM ledger_accounts WHERE code = 'SYSTEM_SANDBOX_RESERVE'`);
    reserveId = reserve[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  const createBody = (ownerUserId: string, feeBps = 200) => ({
    ownerUserId: ownerUserId,
    legalName: 'Nukkad Retail (Sandbox)',
    displayName: 'Nukkad',
    feeBps: feeBps,
  });

  describe('merchant setup', () => {
    it('only settlements:manage can create; owner needs FULL KYC; no self-merchant', async () => {
      await api().post('/api/v1/admin/merchants').auth(shopOwner.token, { type: 'bearer' }).send(createBody(shopOwner.id)).expect(403);
      await api().post('/api/v1/admin/merchants').auth(support.token, { type: 'bearer' }).send(createBody(shopOwner.id)).expect(403);
      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(noKycUser.id)).expect(422);
      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(admin.id)).expect(403);
      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(randomUUID())).expect(404);
      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(shopOwner.id, 1001)).expect(400);
      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send({ ...createBody(shopOwner.id), feeBps: 1.5 }).expect(400);
    });

    it('creates a merchant with a MERCHANT account and empty pending balance; one per owner', async () => {
      const res = await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(shopOwner.id)).expect(201);
      merchant = res.body.data;
      expect(res.body.data.feeBps).toBe(200);
      expect(res.body.data.pendingBalanceMinor).toBe('0');
      expect(res.body.data.availableBalanceMinor).toBe('0');
      expect(res.body.data.settlementAccountNumberMasked).toMatch(/^X{10}\d{4}$/);

      const mine = await api().get('/api/v1/users/me/accounts').auth(shopOwner.token, { type: 'bearer' }).expect(200);
      expect(mine.body.data.some((account: { type: string }) => account.type === 'MERCHANT')).toBe(true);

      await api().post('/api/v1/admin/merchants').auth(admin.token, { type: 'bearer' }).send(createBody(shopOwner.id)).expect(409);
    });
  });

  describe('settlement run', () => {
    it('nothing to settle is 422; missing key 400; future cutoff 400; support 403', async () => {
      await settle(admin, merchant.id).expect(422);
      await settle(admin, merchant.id, {}, null).expect(400);
      await settle(admin, merchant.id, { cutoff: new Date(Date.now() + 3600_000).toISOString() }).expect(400);
      await settle(admin, merchant.id, { cutoff: 'yesterday' }).expect(400);
      await settle(support, merchant.id).expect(403);
      await settle(admin, randomUUID()).expect(404);
    });

    it('settles payments minus refunds minus fee, in one balanced journal', async () => {
      await simulate('payment', 100000n);
      await simulate('payment', 50000n);
      await simulate('refund', 10000n);
      const feeBefore = await feeBalance();
      expect((await getMerchant()).pendingBalanceMinor).toBe('140000');

      const idem = key();
      const res = await settle(admin, merchant.id, { cutoff: new Date().toISOString() }, idem).expect(201);
      const settlement = res.body.data;
      expect(settlement.grossMinor).toBe('150000');
      expect(settlement.refundsMinor).toBe('10000');
      expect(settlement.feesMinor).toBe('3000');
      expect(settlement.netMinor).toBe('137000');
      expect(settlement.itemCount).toBe(3);
      expect(settlement.trigger).toBe('MANUAL');

      const after = await getMerchant();
      expect(after.pendingBalanceMinor).toBe('0');
      expect(after.availableBalanceMinor).toBe('137000');
      expect((await feeBalance()) - feeBefore).toBe(3000n);

      const journal = await api().get(`/api/v1/admin/ledger/journals/${settlement.journalEntryId}`).auth(admin.token, { type: 'bearer' }).expect(200);
      expect(journal.body.data.type).toBe('SETTLEMENT');
      expect(journal.body.data.totalDebitMinor).toBe('140000');
      expect(journal.body.data.totalCreditMinor).toBe('140000');

      const detail = await api().get(`/api/v1/admin/settlements/${settlement.id}`).auth(admin.token, { type: 'bearer' }).expect(200);
      expect(detail.body.data.items).toHaveLength(3);

      // वही key → वही settlement (पैसा दोबारा नहीं)
      const replay = await settle(admin, merchant.id, { cutoff: settlement.periodEnd }, idem).expect(201);
      expect(replay.body.data.id).toBe(settlement.id);
      // वही key, अलग body → 409
      await settle(admin, merchant.id, {}, idem).expect(409);
      const sameBody = await settle(admin, merchant.id, { cutoff: new Date().toISOString() }, key());
      expect(sameBody.status).toBe(422); // सब settle हो चुका
      expect((await getMerchant()).availableBalanceMinor).toBe('137000');
    });

    it('settles new payments in a second settlement', async () => {
      await simulate('payment', 2000n);
      const res = await settle(admin, merchant.id).expect(201);
      expect(res.body.data.netMinor).toBe('1960');
      const count = await db.query(`SELECT count(*) FROM settlements WHERE merchant_id = $1`, [merchant.id]);
      expect(Number(count[0].count)).toBe(2);
    });

    it('respects the cutoff: entries after it wait for the next settlement', async () => {
      const before = new Date(Date.now() - 1000).toISOString();
      await simulate('payment', 7000n);
      await settle(admin, merchant.id, { cutoff: before }).expect(422);
      expect((await getMerchant()).pendingBalanceMinor).toBe('7000');

      // रोज़ का job T+1 है: आज की entry आज settle नहीं होती
      await app.get(SettlementsService).runScheduled();
      expect((await getMerchant()).pendingBalanceMinor).toBe('7000');
    });

    it('5 parallel settlements with different keys: each entry is settled exactly once', async () => {
      await simulate('payment', 3000n);
      const availableBefore = BigInt((await getMerchant()).availableBalanceMinor);
      const cutoff = new Date().toISOString();
      const results = await Promise.all([1, 2, 3, 4, 5].map(() => settle(admin, merchant.id, { cutoff: cutoff })));
      const created = results.filter((res) => res.status === 201);
      expect(created).toHaveLength(1);
      for (const res of results) {
        expect([201, 409, 422]).toContain(res.status);
      }
      // 7000 + 3000 = 10000 gross, 2% fee = 200
      expect(created[0].body.data.netMinor).toBe('9800');
      const after = await getMerchant();
      expect(after.pendingBalanceMinor).toBe('0');
      expect(BigInt(after.availableBalanceMinor) - availableBefore).toBe(9800n);

      const duplicates = await db.query(
        `SELECT ledger_entry_id FROM settlement_items GROUP BY ledger_entry_id HAVING count(*) > 1`,
      );
      expect(duplicates).toHaveLength(0);
    });

    it('lists settlements per merchant with paging', async () => {
      const first = await api()
        .get(`/api/v1/admin/settlements?merchantId=${merchant.id}&limit=1`)
        .auth(admin.token, { type: 'bearer' })
        .expect(200);
      expect(first.body.data.items).toHaveLength(1);
      expect(first.body.data.nextCursor).not.toBeNull();
      await api().get('/api/v1/admin/settlements').auth(support.token, { type: 'bearer' }).expect(403);
      await api().get(`/api/v1/admin/settlements/${randomUUID()}`).auth(admin.token, { type: 'bearer' }).expect(404);
    });

    it('a suspended merchant is not settled', async () => {
      await simulate('payment', 1000n);
      await db.query(`UPDATE merchants SET status = 'SUSPENDED' WHERE id = $1`, [merchant.id]);
      try {
        await settle(admin, merchant.id).expect(422);
      } finally {
        await db.query(`UPDATE merchants SET status = 'ACTIVE' WHERE id = $1`, [merchant.id]);
      }
      await settle(admin, merchant.id).expect(201);
    });

    it('merchant owner sees only their own merchant and settlements', async () => {
      const mine = await api().get('/api/v1/users/me/merchant').auth(shopOwner.token, { type: 'bearer' }).expect(200);
      expect(mine.body.data.id).toBe(merchant.id);
      const list = await api().get('/api/v1/users/me/merchant/settlements?limit=2').auth(shopOwner.token, { type: 'bearer' }).expect(200);
      expect(list.body.data.items.length).toBeGreaterThan(0);
      for (const item of list.body.data.items) {
        expect(item.merchantId).toBe(merchant.id);
      }
      // merchantId भेजकर किसी और का नहीं देख सकते (field ही मना है)
      await api().get(`/api/v1/users/me/merchant/settlements?merchantId=${randomUUID()}`).auth(shopOwner.token, { type: 'bearer' }).expect(400);
      await api().get('/api/v1/users/me/merchant').auth(noKycUser.token, { type: 'bearer' }).expect(404);
      await api().get('/api/v1/users/me/merchant/settlements').auth(noKycUser.token, { type: 'bearer' }).expect(404);
    });

    it('reconciliation still matches after settlements (settlement checks included)', async () => {
      const res = await api().post('/api/v1/admin/reconciliation/runs').auth(admin.token, { type: 'bearer' }).expect(201);
      expect(res.body.data.records).toEqual([]);
      expect(res.body.data.status).toBe('MATCHED');
    });
  });
});
