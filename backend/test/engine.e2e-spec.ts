import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { IdempotencyService } from './../src/modules/idempotency/idempotency.service.js';
import { setupApp } from './../src/setup-app.js';

/**
 * Module 3 — Core Financial Engine:
 * transaction history, admin ledger, reversal, trial balance, reconciliation, idempotency cleanup।
 * Ledger append-only है (Rule 04), इसलिए synthetic test users का data DB में रहता है।
 */
const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `engine-${name}-${run}${DOMAIN}`;

const noThrottle = {
  increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
};

interface Actor {
  id: string;
  token: string;
  wallet: string;
  savings: string;
  walletNumber: string;
}

describe('Core financial engine (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: Actor;
  let reviewerId = '';
  let support: Actor;
  let asha: Actor;
  let ravi: Actor;
  let neha: Actor;
  const api = () => request(app.getHttpServer());
  const key = () => `test-${randomUUID()}`;

  async function makeActor(name: string, role: string | null = null): Promise<Actor> {
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: `${name} Tester` })
      .expect(201);
    const id: string = reg.body.data.id;
    if (role !== null) {
      await db.query(
        `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`,
        [id, role],
      );
    }
    await db.query(
      `INSERT INTO kyc_requests (subject_type, subject_id, level, status, reviewed_by, reviewed_at)
       VALUES ('USER', $1, 'FULL', 'APPROVED', $2, now())`,
      [id, reviewerId === '' ? id : reviewerId],
    );
    const login = await api()
      .post('/api/v1/auth/login')
      .send({ email: email(name), password: PASSWORD })
      .expect(200);
    const token: string = login.body.data.accessToken;
    const wallet = await api().post('/api/v1/users/me/accounts').auth(token, { type: 'bearer' }).send({ type: 'WALLET' }).expect(201);
    const savings = await api().post('/api/v1/users/me/accounts').auth(token, { type: 'bearer' }).send({ type: 'SAVINGS' }).expect(201);
    return {
      id: id,
      token: token,
      wallet: wallet.body.data.id,
      savings: savings.body.data.id,
      walletNumber: wallet.body.data.accountNumber,
    };
  }

  const deposit = (actor: Actor, accountId: string, amountMinor: number) =>
    api()
      .post(`/api/v1/users/me/accounts/${accountId}/deposits`)
      .auth(actor.token, { type: 'bearer' })
      .set('Idempotency-Key', key())
      .send({ amountMinor: amountMinor })
      .expect(201);

  async function addReadyBeneficiary(owner: Actor, target: Actor): Promise<string> {
    const res = await api()
      .post('/api/v1/users/me/beneficiaries')
      .auth(owner.token, { type: 'bearer' })
      .send({ accountNumber: target.walletNumber, nickname: 'Test friend' })
      .expect(201);
    await db.query(`UPDATE beneficiaries SET activated_at = now() - interval '1 minute' WHERE id = $1`, [res.body.data.id]);
    return res.body.data.id;
  }

  async function sendTo(from: Actor, beneficiaryId: string, amountMinor: number): Promise<string> {
    const res = await api()
      .post('/api/v1/users/me/transfers')
      .auth(from.token, { type: 'bearer' })
      .set('Idempotency-Key', key())
      .send({ fromAccountId: from.wallet, beneficiaryId: beneficiaryId, amountMinor: amountMinor })
      .expect(201);
    return res.body.data.id;
  }

  const reverse = (actor: Actor, transactionId: string, idem: string | null = key(), reason = 'Customer reported a wrong recipient') => {
    const req = api()
      .post(`/api/v1/admin/transactions/${transactionId}/reversals`)
      .auth(actor.token, { type: 'bearer' });
    if (idem !== null) {
      req.set('Idempotency-Key', idem);
    }
    return req.send({ reason: reason });
  };

  async function balanceOf(actor: Actor, accountId: string): Promise<string> {
    const res = await api().get(`/api/v1/users/me/accounts/${accountId}`).auth(actor.token, { type: 'bearer' }).expect(200);
    return res.body.data.balanceMinor;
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
    admin = await makeActor('admin', 'ADMIN');
    reviewerId = admin.id;
    support = await makeActor('support', 'SUPPORT');
    asha = await makeActor('asha');
    ravi = await makeActor('ravi');
    neha = await makeActor('neha');
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------- Customer history ----------------

  describe('my transactions', () => {
    let transferId = '';

    beforeAll(async () => {
      await deposit(asha, asha.wallet, 300000);
      const payee = await addReadyBeneficiary(asha, ravi);
      transferId = await sendTo(asha, payee, 50000);
    });

    it('lists my own transactions with my direction, newest first', async () => {
      const res = await api().get('/api/v1/users/me/transactions').auth(asha.token, { type: 'bearer' }).expect(200);
      const items = res.body.data.items;
      expect(items[0].id).toBe(transferId);
      expect(items[0].direction).toBe('SENT');
      expect(items[0].amountMinor).toBe('50000');
      expect(items[0].counterparty).toMatch(/XXXXXXXXXX\d{4}$/);
      expect(items[1].direction).toBe('DEPOSIT');

      const received = await api().get('/api/v1/users/me/transactions').auth(ravi.token, { type: 'bearer' }).expect(200);
      expect(received.body.data.items[0].id).toBe(transferId);
      expect(received.body.data.items[0].direction).toBe('RECEIVED');
    });

    it('never shows other people transactions; foreign account filter is 404', async () => {
      const res = await api().get('/api/v1/users/me/transactions').auth(neha.token, { type: 'bearer' }).expect(200);
      expect(res.body.data.items).toHaveLength(0);
      await api()
        .get(`/api/v1/users/me/transactions?accountId=${asha.wallet}`)
        .auth(neha.token, { type: 'bearer' })
        .expect(404);
    });

    it('pages with a cursor without repeating rows', async () => {
      const first = await api().get('/api/v1/users/me/transactions?limit=1').auth(asha.token, { type: 'bearer' }).expect(200);
      expect(first.body.data.items).toHaveLength(1);
      expect(first.body.data.nextCursor).not.toBeNull();
      const second = await api()
        .get(`/api/v1/users/me/transactions?limit=1&cursor=${first.body.data.nextCursor}`)
        .auth(asha.token, { type: 'bearer' })
        .expect(200);
      expect(second.body.data.items[0].id).not.toBe(first.body.data.items[0].id);
      await api().get('/api/v1/users/me/transactions?cursor=not-a-real-cursor').auth(asha.token, { type: 'bearer' }).expect(400);
    });
  });

  // ---------------- Admin permissions ----------------

  describe('admin permissions (Rule 10)', () => {
    it('customers cannot use any admin finance route', async () => {
      await api().get('/api/v1/admin/transactions').auth(asha.token, { type: 'bearer' }).expect(403);
      await api().get('/api/v1/admin/ledger/accounts').auth(asha.token, { type: 'bearer' }).expect(403);
      await api().get('/api/v1/admin/ledger/trial-balance').auth(asha.token, { type: 'bearer' }).expect(403);
      await api().post('/api/v1/admin/reconciliation/runs').auth(asha.token, { type: 'bearer' }).expect(403);
      await reverse(asha, randomUUID()).expect(403);
    });

    it('support can read transactions but not the ledger, reversals or reconciliation', async () => {
      await api().get('/api/v1/admin/transactions').auth(support.token, { type: 'bearer' }).expect(200);
      await api().get('/api/v1/admin/ledger/accounts').auth(support.token, { type: 'bearer' }).expect(403);
      await api().post('/api/v1/admin/reconciliation/runs').auth(support.token, { type: 'bearer' }).expect(403);
      await reverse(support, randomUUID()).expect(403);
    });

    it('no token is 401', async () => {
      await api().get('/api/v1/admin/transactions').expect(401);
    });
  });

  // ---------------- Reversal ----------------

  describe('reversal', () => {
    let payee = '';

    beforeAll(async () => {
      await deposit(neha, neha.wallet, 500000);
      payee = await addReadyBeneficiary(neha, ravi);
    });

    it('reverses a transfer with a new opposite journal and restores both balances', async () => {
      const nehaBefore = await balanceOf(neha, neha.wallet);
      const raviBefore = await balanceOf(ravi, ravi.wallet);
      const transferId = await sendTo(neha, payee, 12345);

      const res = await reverse(admin, transferId).expect(201);
      const reversal = res.body.data;
      expect(reversal.type).toBe('REVERSAL');
      expect(reversal.reversesTransactionId).toBe(transferId);
      expect(reversal.from.accountId).toBe(ravi.wallet);
      expect(reversal.to.accountId).toBe(neha.wallet);
      expect(reversal.amountMinor).toBe('12345');
      expect(reversal.from.accountNumberMasked).toMatch(/^X{10}\d{4}$/);

      expect(await balanceOf(neha, neha.wallet)).toBe(nehaBefore);
      expect(await balanceOf(ravi, ravi.wallet)).toBe(raviBefore);

      // Original: REVERSED, journal वही (append-only), और reversal journal उसकी तरफ़ इशारा करता है
      const original = await api().get(`/api/v1/admin/transactions/${transferId}`).auth(admin.token, { type: 'bearer' }).expect(200);
      expect(original.body.data.status).toBe('REVERSED');
      expect(original.body.data.reversedByTransactionId).toBe(reversal.id);
      expect(original.body.data.journal.reversedByEntryId).toBe(reversal.journalEntryId);

      const journal = await api().get(`/api/v1/admin/ledger/journals/${reversal.journalEntryId}`).auth(admin.token, { type: 'bearer' }).expect(200);
      expect(journal.body.data.type).toBe('REVERSAL');
      expect(journal.body.data.reversesEntryId).toBe(original.body.data.journalEntryId);
      expect(journal.body.data.totalDebitMinor).toBe(journal.body.data.totalCreditMinor);

      // दोनों customers को statement और history में दिखता है
      const statement = await api().get(`/api/v1/users/me/accounts/${neha.wallet}/statement`).auth(neha.token, { type: 'bearer' }).expect(200);
      expect(statement.body.data.lines[0].type).toBe('REVERSAL');
      expect(statement.body.data.lines[0].direction).toBe('CREDIT');
      const receipt = await api().get(`/api/v1/users/me/transactions/${reversal.id}`).auth(ravi.token, { type: 'bearer' }).expect(200);
      expect(receipt.body.data.direction).toBe('SENT');
    });

    it('same key replays the same reversal; a new key on a reversed transfer is 409', async () => {
      const transferId = await sendTo(neha, payee, 1000);
      const idem = key();
      const first = await reverse(admin, transferId, idem).expect(201);
      const again = await reverse(admin, transferId, idem).expect(201);
      expect(again.body.data.id).toBe(first.body.data.id);
      await reverse(admin, transferId).expect(409);
      const rows = await db.query(`SELECT count(*) FROM transactions WHERE reverses_transaction_id = $1`, [transferId]);
      expect(Number(rows[0].count)).toBe(1);
    });

    it('5 parallel reversals with different keys: exactly one moves money', async () => {
      const transferId = await sendTo(neha, payee, 2000);
      const nehaBefore = await balanceOf(neha, neha.wallet);
      const results = await Promise.all([1, 2, 3, 4, 5].map(() => reverse(admin, transferId)));
      const created = results.filter((res) => res.status === 201);
      expect(created).toHaveLength(1);
      for (const res of results) {
        expect([201, 409]).toContain(res.status);
      }
      expect(BigInt(await balanceOf(neha, neha.wallet))).toBe(BigInt(nehaBefore) + 2000n);
    });

    it('fails with 422 when the receiver already spent the money (no negative balance)', async () => {
      const transferId = await sendTo(neha, payee, 3000);
      // Ravi सारा पैसा अपने savings में भेज देता है
      const raviBalance = await balanceOf(ravi, ravi.wallet);
      await api()
        .post('/api/v1/users/me/transfers')
        .auth(ravi.token, { type: 'bearer' })
        .set('Idempotency-Key', key())
        .send({ fromAccountId: ravi.wallet, toAccountId: ravi.savings, amountMinor: Number(raviBalance) })
        .expect(201);
      await reverse(admin, transferId).expect(422);
      const original = await db.query(`SELECT status FROM transactions WHERE id = $1`, [transferId]);
      expect(original[0].status).toBe('COMPLETED');
    });

    it('rejects deposits, unknown ids, missing key, short reason and own-account reversals', async () => {
      const deposits = await db.query(
        `SELECT id FROM transactions WHERE type = 'DEPOSIT' AND to_account_id = $1 LIMIT 1`,
        [neha.wallet],
      );
      await reverse(admin, deposits[0].id).expect(422);
      await reverse(admin, randomUUID()).expect(404);
      await reverse(admin, deposits[0].id, null).expect(400);
      await reverse(admin, deposits[0].id, key(), 'no').expect(400);

      // Admin के अपने account वाला transfer — maker-checker: 403
      const toAdmin = await addReadyBeneficiary(neha, admin);
      const transferId = await sendTo(neha, toAdmin, 1500);
      await reverse(admin, transferId).expect(403);
    });
  });

  // ---------------- Ledger + trial balance ----------------

  describe('ledger views', () => {
    it('lists ledger accounts and entries with string paise', async () => {
      const system = await api().get('/api/v1/admin/ledger/accounts?customer=false').auth(admin.token, { type: 'bearer' }).expect(200);
      const reserve = system.body.data.items.find((item: { code: string }) => item.code === 'SYSTEM_SANDBOX_RESERVE');
      expect(reserve.type).toBe('ASSET');
      expect(typeof reserve.balanceMinor).toBe('string');

      const entries = await api()
        .get(`/api/v1/admin/ledger/accounts/${reserve.id}/entries?limit=2`)
        .auth(admin.token, { type: 'bearer' })
        .expect(200);
      expect(entries.body.data.items.length).toBeGreaterThan(0);
      expect(entries.body.data.items[0].journalType).toBe('DEPOSIT');

      await api().get(`/api/v1/admin/ledger/accounts/${randomUUID()}/entries`).auth(admin.token, { type: 'bearer' }).expect(404);
      await api().get(`/api/v1/admin/ledger/journals/${randomUUID()}`).auth(admin.token, { type: 'bearer' }).expect(404);
    });

    it('trial balance: total debits equal total credits', async () => {
      const res = await api().get('/api/v1/admin/ledger/trial-balance').auth(admin.token, { type: 'bearer' }).expect(200);
      const inr = res.body.data.find((item: { currency: string }) => item.currency === 'INR');
      expect(inr.totalDebitMinor).toBe(inr.totalCreditMinor);
      expect(inr.equationDifferenceMinor).toBe('0');
      expect(inr.balanced).toBe(true);
    });

    it('admin transaction list filters by type', async () => {
      const res = await api().get('/api/v1/admin/transactions?type=REVERSAL&limit=5').auth(admin.token, { type: 'bearer' }).expect(200);
      expect(res.body.data.items.length).toBeGreaterThan(0);
      for (const item of res.body.data.items) {
        expect(item.type).toBe('REVERSAL');
      }
      await api().get('/api/v1/admin/transactions?type=BOGUS').auth(admin.token, { type: 'bearer' }).expect(400);
    });
  });

  // ---------------- Reconciliation ----------------

  describe('reconciliation', () => {
    it('a clean ledger matches every check', async () => {
      const res = await api().post('/api/v1/admin/reconciliation/runs').auth(admin.token, { type: 'bearer' }).expect(201);
      expect(res.body.data.records).toEqual([]);
      expect(res.body.data.status).toBe('MATCHED');
      expect(res.body.data.trigger).toBe('MANUAL');
      expect(res.body.data.accountsChecked).toBeGreaterThan(0);
    });

    it('detects a tampered cached balance, alerts, and can be resolved once', async () => {
      const rows = await db.query(`SELECT ledger_account_id FROM accounts WHERE id = $1`, [asha.savings]);
      const ledgerId: string = rows[0].ledger_account_id;
      // Bug जैसा: किसी ने cached balance सीधे बदल दिया (entries वही)
      await db.query(`UPDATE ledger_accounts SET balance = balance + 777 WHERE id = $1`, [ledgerId]);
      let runId = '';
      try {
        const res = await api().post('/api/v1/admin/reconciliation/runs').auth(admin.token, { type: 'bearer' }).expect(201);
        runId = res.body.data.id;
        expect(res.body.data.status).toBe('MISMATCH');
        const balanceRecord = res.body.data.records.find(
          (record: { checkCode: string }) => record.checkCode === 'BALANCE_MATCHES_ENTRIES',
        );
        expect(balanceRecord.ledgerAccountId).toBe(ledgerId);
        expect(balanceRecord.differenceMinor).toBe('777');
        const totalRecord = res.body.data.records.find(
          (record: { checkCode: string }) => record.checkCode === 'SYSTEM_TOTAL_BALANCED',
        );
        expect(totalRecord.differenceMinor).toBe('-777');

        const alerts = await db.query(
          `SELECT count(*) FROM outbox_events WHERE event_type = 'ReconciliationMismatch' AND aggregate_id = $1`,
          [runId],
        );
        expect(Number(alerts[0].count)).toBe(1);

        // Resolve: note ज़रूरी, एक ही बार
        await api()
          .post(`/api/v1/admin/reconciliation/records/${balanceRecord.id}/resolve`)
          .auth(admin.token, { type: 'bearer' })
          .send({ note: 'x' })
          .expect(400);
        const resolved = await api()
          .post(`/api/v1/admin/reconciliation/records/${balanceRecord.id}/resolve`)
          .auth(admin.token, { type: 'bearer' })
          .send({ note: 'Test tampering, balance restored' })
          .expect(200);
        expect(resolved.body.data.status).toBe('RESOLVED');
        expect(resolved.body.data.resolvedBy).toBe(admin.id);
        await api()
          .post(`/api/v1/admin/reconciliation/records/${balanceRecord.id}/resolve`)
          .auth(admin.token, { type: 'bearer' })
          .send({ note: 'Second try should fail' })
          .expect(409);
        await api()
          .post(`/api/v1/admin/reconciliation/records/${randomUUID()}/resolve`)
          .auth(admin.token, { type: 'bearer' })
          .send({ note: 'Unknown record' })
          .expect(404);
      } finally {
        await db.query(`UPDATE ledger_accounts SET balance = balance - 777 WHERE id = $1`, [ledgerId]);
      }

      const list = await api().get('/api/v1/admin/reconciliation/runs?status=MISMATCH&limit=5').auth(admin.token, { type: 'bearer' }).expect(200);
      expect(list.body.data.some((item: { id: string }) => item.id === runId)).toBe(true);
      const after = await api().post('/api/v1/admin/reconciliation/runs').auth(admin.token, { type: 'bearer' }).expect(201);
      expect(after.body.data.status).toBe('MATCHED');
    });

    it('parallel runs never overlap (advisory lock): each is 201 or 409', async () => {
      const results = await Promise.all(
        [1, 2, 3].map(() => api().post('/api/v1/admin/reconciliation/runs').auth(admin.token, { type: 'bearer' })),
      );
      let created = 0;
      for (const res of results) {
        expect([201, 409]).toContain(res.status);
        if (res.status === 201) {
          created = created + 1;
        }
      }
      expect(created).toBeGreaterThanOrEqual(1);
    });
  });

  // ---------------- Idempotency cleanup ----------------

  describe('idempotency cleanup', () => {
    it('removes only expired keys', async () => {
      const scope = `user:${asha.id}`;
      const hash = 'a'.repeat(64);
      await db.query(
        `INSERT INTO idempotency_keys (scope, key, request_hash, status, response_code, response_body, expires_at)
         VALUES ($1, $2, $3, 'COMPLETED', 201, '{}', now() - interval '1 hour'),
                ($1, $4, $3, 'COMPLETED', 201, '{}', now() + interval '1 hour')`,
        [scope, `expired-${run}`, hash, `fresh-${run}`],
      );
      const removed = await app.get(IdempotencyService).deleteExpired();
      expect(removed).toBeGreaterThanOrEqual(1);
      const left = await db.query(`SELECT key FROM idempotency_keys WHERE scope = $1 AND key IN ($2, $3)`, [
        scope,
        `expired-${run}`,
        `fresh-${run}`,
      ]);
      expect(left.map((row: { key: string }) => row.key)).toEqual([`fresh-${run}`]);
    });
  });
});
