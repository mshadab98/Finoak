import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

/**
 * Money: Add Money, Beneficiaries, Transfers, Statements — TRANSFER_ENGINE.md के required tests।
 * ध्यान: ledger append-only है (Rule 04), इसलिए इन test users का पैसा वाला data
 * DB में रह जाता है (सिर्फ "@test.finoak.local" वाले synthetic users)।
 */
const DOMAIN = '@test.finoak.local';
const PASSWORD = 'Correct-horse-42';
const run = randomUUID().slice(0, 8);
const email = (name: string) => `money-${name}-${run}${DOMAIN}`;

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

describe('Money movement (e2e)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let admin: { id: string };
  let asha: Actor;
  let ravi: Actor;
  let mallory: Actor;
  const api = () => request(app.getHttpServer());
  const key = () => `test-${randomUUID()}`;

  async function makeActor(name: string): Promise<Actor> {
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email(name), password: PASSWORD, fullName: `${name} Tester` })
      .expect(201);
    const id: string = reg.body.data.id;
    await db.query(
      `INSERT INTO kyc_requests (subject_type, subject_id, level, status, reviewed_by, reviewed_at)
       VALUES ('USER', $1, 'FULL', 'APPROVED', $2, now())`,
      [id, admin.id],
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

  const deposit = (actor: Actor, accountId: string, amountMinor: unknown, idem: string | null = key()) => {
    const req = api()
      .post(`/api/v1/users/me/accounts/${accountId}/deposits`)
      .auth(actor.token, { type: 'bearer' });
    if (idem !== null) {
      req.set('Idempotency-Key', idem);
    }
    return req.send({ amountMinor: amountMinor });
  };

  const transfer = (actor: Actor, body: Record<string, unknown>, idem: string = key()) =>
    api()
      .post('/api/v1/users/me/transfers')
      .auth(actor.token, { type: 'bearer' })
      .set('Idempotency-Key', idem)
      .send(body);

  async function balance(accountId: string): Promise<bigint> {
    const rows = await db.query(
      `SELECT l.balance::text AS balance FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id WHERE a.id = $1`,
      [accountId],
    );
    return BigInt(rows[0].balance);
  }

  /** Reconciliation: cached balance = ledger lines का जोड़ (customer LIABILITY: credit - debit)। */
  async function ledgerSum(accountId: string): Promise<bigint> {
    const rows = await db.query(
      `SELECT coalesce(sum(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END), 0)::text AS total
         FROM ledger_entries e JOIN accounts a ON a.ledger_account_id = e.ledger_account_id WHERE a.id = $1`,
      [accountId],
    );
    return BigInt(rows[0].total);
  }

  async function countRows(sql: string, params: unknown[]): Promise<number> {
    const rows = await db.query(sql, params);
    return Number(rows[0].count);
  }

  async function addReadyBeneficiary(owner: Actor, target: Actor): Promise<string> {
    const res = await api()
      .post('/api/v1/users/me/beneficiaries')
      .auth(owner.token, { type: 'bearer' })
      .send({ accountNumber: target.walletNumber, nickname: 'Test friend' })
      .expect(201);
    // Test setup: cooling period ख़त्म मान लो
    await db.query(`UPDATE beneficiaries SET activated_at = now() - interval '1 minute' WHERE id = $1`, [res.body.data.id]);
    return res.body.data.id;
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

    const adminReg = await api()
      .post('/api/v1/auth/register')
      .send({ email: email('admin'), password: PASSWORD, fullName: 'Admin Tester' })
      .expect(201);
    admin = { id: adminReg.body.data.id };
    asha = await makeActor('asha');
    ravi = await makeActor('ravi');
    mallory = await makeActor('mallory');
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------- Add Money ----------------

  describe('add money', () => {
    it('needs an Idempotency-Key and integer paise', async () => {
      await deposit(asha, asha.wallet, 1000, null).expect(400);
      await deposit(asha, asha.wallet, 1000, 'short').expect(400);
      await deposit(asha, asha.wallet, 12.5).expect(400);
      await deposit(asha, asha.wallet, '1000').expect(400);
      await deposit(asha, asha.wallet, 0).expect(400);
      await deposit(asha, asha.wallet, 5_000_001).expect(400);
    });

    it('credits the account with a balanced journal and an outbox event', async () => {
      const before = await balance(asha.wallet);
      const res = await deposit(asha, asha.wallet, 1_000_000).expect(201);
      const receipt = res.body.data;
      expect(receipt.type).toBe('DEPOSIT');
      expect(receipt.direction).toBe('DEPOSIT');
      expect(receipt.amountMinor).toBe('1000000');
      expect(receipt.balanceAfterMinor).toBe((before + 1_000_000n).toString());
      expect(await balance(asha.wallet)).toBe(before + 1_000_000n);
      expect(await ledgerSum(asha.wallet)).toBe(await balance(asha.wallet));

      const lines = await db.query(
        `SELECT e.direction, e.amount::text AS amount FROM transactions t
           JOIN ledger_entries e ON e.journal_entry_id = t.journal_entry_id WHERE t.id = $1 ORDER BY e.direction`,
        [receipt.id],
      );
      expect(lines).toEqual([
        { direction: 'CREDIT', amount: '1000000' },
        { direction: 'DEBIT', amount: '1000000' },
      ]);
      expect(await countRows(`SELECT count(*) FROM outbox_events WHERE aggregate_id = $1 AND event_type = 'DepositCompleted'`, [receipt.id])).toBe(1);
    });

    it("can't add money to someone else's account (404)", async () => {
      await deposit(mallory, asha.wallet, 1000).expect(404);
    });

    it('enforces the daily add-money limit (₹1,00,000 per account)', async () => {
      await deposit(ravi, ravi.savings, 5_000_000).expect(201);
      await deposit(ravi, ravi.savings, 5_000_000).expect(201);
      const over = await deposit(ravi, ravi.savings, 100).expect(422);
      expect(over.body.message).toMatch(/limit/i);
    });
  });

  // ---------------- Idempotency ----------------

  describe('idempotency', () => {
    it('same key twice: money moves once, same response', async () => {
      const idem = key();
      const before = await balance(asha.wallet);
      const first = await deposit(asha, asha.wallet, 2500, idem).expect(201);
      const second = await deposit(asha, asha.wallet, 2500, idem).expect(201);
      expect(second.body.data.id).toBe(first.body.data.id);
      expect(await balance(asha.wallet)).toBe(before + 2500n);
    });

    it('same key with a different body: 409', async () => {
      const idem = key();
      await deposit(asha, asha.wallet, 300, idem).expect(201);
      await deposit(asha, asha.wallet, 301, idem).expect(409);
    });

    it('same key sent 5 times at once: exactly one transaction', async () => {
      const idem = key();
      const before = await balance(asha.wallet);
      const results = await Promise.all([1, 2, 3, 4, 5].map(() => deposit(asha, asha.wallet, 700, idem)));
      const ids = new Set<string>();
      for (const result of results) {
        expect(result.status).toBe(201);
        ids.add(result.body.data.id);
      }
      expect(ids.size).toBe(1);
      expect(await balance(asha.wallet)).toBe(before + 700n);
    });
  });

  // ---------------- Beneficiaries ----------------

  describe('beneficiaries', () => {
    it('adds by account number with masked details and a cooling period', async () => {
      const res = await api()
        .post('/api/v1/users/me/beneficiaries')
        .auth(mallory.token, { type: 'bearer' })
        .send({ accountNumber: asha.walletNumber, nickname: 'Asha' })
        .expect(201);
      const beneficiary = res.body.data;
      expect(beneficiary.holderName).toBe('asha T.');
      expect(beneficiary.accountNumberMasked).toMatch(/^X{10}\d{4}$/);
      expect(JSON.stringify(beneficiary)).not.toContain(asha.walletNumber);
      expect(beneficiary.canTransferNow).toBe(false);

      // Cooling period में transfer नहीं
      await deposit(mallory, mallory.wallet, 10_000).expect(201);
      const blocked = await transfer(mallory, {
        fromAccountId: mallory.wallet,
        beneficiaryId: beneficiary.id,
        amountMinor: 100,
      }).expect(422);
      expect(blocked.body.message).toMatch(/cooling/i);
    });

    it('rejects own, unknown and duplicate accounts', async () => {
      const add = (accountNumber: string) =>
        api()
          .post('/api/v1/users/me/beneficiaries')
          .auth(mallory.token, { type: 'bearer' })
          .send({ accountNumber: accountNumber, nickname: 'Someone' });
      await add(mallory.walletNumber).expect(400);
      await add('79999999999999').expect(404);
      await add(asha.walletNumber).expect(409);
      await add('123').expect(400);
    });

    it('lists and removes; removed ones are 404', async () => {
      const list = await api().get('/api/v1/users/me/beneficiaries').auth(mallory.token, { type: 'bearer' }).expect(200);
      expect(list.body.data).toHaveLength(1);
      const id = list.body.data[0].id;
      await api().delete(`/api/v1/users/me/beneficiaries/${id}`).auth(asha.token, { type: 'bearer' }).expect(404);
      await api().delete(`/api/v1/users/me/beneficiaries/${id}`).auth(mallory.token, { type: 'bearer' }).expect(204);
      await api().delete(`/api/v1/users/me/beneficiaries/${id}`).auth(mallory.token, { type: 'bearer' }).expect(404);
    });
  });

  // ---------------- Transfers ----------------

  describe('transfers', () => {
    it('self transfer between my own accounts', async () => {
      const walletBefore = await balance(asha.wallet);
      const savingsBefore = await balance(asha.savings);
      const res = await transfer(asha, { fromAccountId: asha.wallet, toAccountId: asha.savings, amountMinor: 50_000, note: 'Save' }).expect(201);
      expect(res.body.data.direction).toBe('SELF');
      expect(res.body.data.balanceAfterMinor).toBe((walletBefore - 50_000n).toString());
      expect(await balance(asha.wallet)).toBe(walletBefore - 50_000n);
      expect(await balance(asha.savings)).toBe(savingsBefore + 50_000n);
    });

    it('to a beneficiary: receiver sees it, outsiders get 404', async () => {
      const beneficiaryId = await addReadyBeneficiary(asha, ravi);
      const raviBefore = await balance(ravi.wallet);
      const res = await transfer(asha, { fromAccountId: asha.wallet, beneficiaryId: beneficiaryId, amountMinor: 125_000, note: 'Rent payment' }).expect(201);
      const receipt = res.body.data;
      expect(receipt.direction).toBe('SENT');
      expect(receipt.to.holderName).toBe('ravi T.');
      expect(await balance(ravi.wallet)).toBe(raviBefore + 125_000n);

      const seen = await api().get(`/api/v1/users/me/transactions/${receipt.id}`).auth(ravi.token, { type: 'bearer' }).expect(200);
      expect(seen.body.data.direction).toBe('RECEIVED');
      expect(seen.body.data.balanceAfterMinor).toBe((raviBefore + 125_000n).toString());
      await api().get(`/api/v1/users/me/transactions/${receipt.id}`).auth(mallory.token, { type: 'bearer' }).expect(404);
      expect(await countRows(`SELECT count(*) FROM outbox_events WHERE aggregate_id = $1 AND event_type = 'TransferCompleted'`, [receipt.id])).toBe(1);
    });

    it('validation: exactly one destination, not the same account, unknown fields rejected', async () => {
      await transfer(asha, { fromAccountId: asha.wallet, amountMinor: 100 }).expect(400);
      await transfer(asha, { fromAccountId: asha.wallet, toAccountId: asha.savings, beneficiaryId: randomUUID(), amountMinor: 100 }).expect(400);
      await transfer(asha, { fromAccountId: asha.wallet, toAccountId: asha.wallet, amountMinor: 100 }).expect(400);
      await transfer(asha, { fromAccountId: asha.wallet, toAccountId: asha.savings, amountMinor: 100, userId: ravi.id }).expect(400);
    });

    it("can't send from someone else's account or to a stranger's account directly (404)", async () => {
      await transfer(mallory, { fromAccountId: asha.wallet, toAccountId: mallory.savings, amountMinor: 100 }).expect(404);
      await transfer(mallory, { fromAccountId: mallory.wallet, toAccountId: asha.wallet, amountMinor: 100 }).expect(404);
    });

    it('insufficient balance: 422 and nothing changes', async () => {
      const before = await balance(mallory.savings);
      const journalsBefore = await countRows(`SELECT count(*) FROM transactions WHERE from_account_id = $1`, [mallory.savings]);
      const res = await transfer(mallory, { fromAccountId: mallory.savings, toAccountId: mallory.wallet, amountMinor: 100 }).expect(422);
      expect(res.body.message).toMatch(/insufficient/i);
      expect(await balance(mallory.savings)).toBe(before);
      expect(await countRows(`SELECT count(*) FROM transactions WHERE from_account_id = $1`, [mallory.savings])).toBe(journalsBefore);
    });

    it('frozen accounts cannot send or receive', async () => {
      await db.query(`UPDATE accounts SET status = 'FROZEN', status_reason = 'test freeze' WHERE id = $1`, [mallory.savings]);
      await transfer(mallory, { fromAccountId: mallory.wallet, toAccountId: mallory.savings, amountMinor: 100 }).expect(422);
      await deposit(mallory, mallory.savings, 100).expect(422);
      await db.query(`UPDATE accounts SET status = 'ACTIVE', status_reason = NULL WHERE id = $1`, [mallory.savings]);
    });

    it('50 parallel transfers never overdraw and money is conserved', async () => {
      const spender = await makeActor('spender');
      await deposit(spender, spender.wallet, 10_000).expect(201); // ₹100
      const totalBefore = (await balance(spender.wallet)) + (await balance(spender.savings));

      const attempts: Promise<request.Response>[] = [];
      for (let index = 0; index < 50; index++) {
        attempts.push(transfer(spender, { fromAccountId: spender.wallet, toAccountId: spender.savings, amountMinor: 1_000 }));
      }
      const results = await Promise.all(attempts);
      let ok = 0;
      for (const result of results) {
        expect([201, 422]).toContain(result.status);
        if (result.status === 201) {
          ok = ok + 1;
        }
      }
      expect(ok).toBe(10);
      expect(await balance(spender.wallet)).toBe(0n);
      expect((await balance(spender.wallet)) + (await balance(spender.savings))).toBe(totalBefore);
      expect(await ledgerSum(spender.wallet)).toBe(0n);
      expect(await ledgerSum(spender.savings)).toBe(await balance(spender.savings));
    });

    it('A→B and B→A at the same time: no deadlock', async () => {
      await deposit(asha, asha.savings, 100_000).expect(201);
      const attempts: Promise<request.Response>[] = [];
      for (let index = 0; index < 15; index++) {
        attempts.push(transfer(asha, { fromAccountId: asha.wallet, toAccountId: asha.savings, amountMinor: 100 }));
        attempts.push(transfer(asha, { fromAccountId: asha.savings, toAccountId: asha.wallet, amountMinor: 100 }));
      }
      const results = await Promise.all(attempts);
      for (const result of results) {
        expect(result.status).toBe(201);
      }
      expect(await ledgerSum(asha.wallet)).toBe(await balance(asha.wallet));
      expect(await ledgerSum(asha.savings)).toBe(await balance(asha.savings));
    });

    it('an error in the middle of posting rolls back everything', async () => {
      const victim = await makeActor('rollback');
      await deposit(victim, victim.wallet, 5_000).expect(201);
      // Test setup: पाने वाले ledger की currency बिगाड़ो → posting की दूसरी line fail होगी
      await db.query(
        `UPDATE ledger_accounts SET currency = 'USD' WHERE id = (SELECT ledger_account_id FROM accounts WHERE id = $1)`,
        [victim.savings],
      );
      const walletBefore = await balance(victim.wallet);
      const transactionsBefore = await countRows(`SELECT count(*) FROM transactions WHERE initiated_by = $1`, [victim.id]);
      const idem = key();
      await transfer(victim, { fromAccountId: victim.wallet, toAccountId: victim.savings, amountMinor: 1_000 }, idem).expect(500);

      expect(await balance(victim.wallet)).toBe(walletBefore);
      expect(await countRows(`SELECT count(*) FROM transactions WHERE initiated_by = $1`, [victim.id])).toBe(transactionsBefore);
      expect(await countRows(`SELECT count(*) FROM idempotency_keys WHERE key = $1`, [idem])).toBe(0);
      expect(await countRows(`SELECT count(*) FROM journal_entries WHERE created_by = $1 AND type = 'TRANSFER'`, [victim.id])).toBe(0);
      await db.query(
        `UPDATE ledger_accounts SET currency = 'INR' WHERE id = (SELECT ledger_account_id FROM accounts WHERE id = $1)`,
        [victim.savings],
      );
    });
  });

  // ---------------- Ledger safety (DB level) ----------------

  describe('ledger safety in the database', () => {
    it('ledger rows cannot be updated or deleted (Rule 04)', async () => {
      await expect(db.query(`UPDATE ledger_entries SET amount = amount + 1 WHERE id = (SELECT id FROM ledger_entries LIMIT 1)`)).rejects.toThrow(/append-only/);
      await expect(db.query(`DELETE FROM ledger_entries WHERE id = (SELECT id FROM ledger_entries LIMIT 1)`)).rejects.toThrow(/append-only/);
      await expect(db.query(`DELETE FROM journal_entries WHERE id = (SELECT id FROM journal_entries LIMIT 1)`)).rejects.toThrow(/append-only/);
    });

    it('an unbalanced journal cannot be committed (Rule 05)', async () => {
      const ledgerRows = await db.query(`SELECT ledger_account_id FROM accounts WHERE id = $1`, [asha.wallet]);
      const runner = db.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      let failed = false;
      try {
        const journalId = randomUUID();
        await runner.query(
          `INSERT INTO journal_entries (id, type, reference_type, reference_id, description) VALUES ($1, 'ADJUSTMENT', 'test', $1, 'bad')`,
          [journalId],
        );
        await runner.query(
          `INSERT INTO ledger_entries (journal_entry_id, ledger_account_id, direction, amount, currency, balance_after) VALUES ($1, $2, 'CREDIT', 100, 'INR', 0)`,
          [journalId, ledgerRows[0].ledger_account_id],
        );
        await runner.commitTransaction();
      } catch (error) {
        failed = true;
        expect(String(error)).toMatch(/not balanced/);
        if (runner.isTransactionActive) {
          await runner.rollbackTransaction();
        }
      } finally {
        await runner.release();
      }
      expect(failed).toBe(true);
    });
  });

  // ---------------- Statements ----------------

  describe('statements', () => {
    it("shows ledger lines newest first with running balance; others' statements are 404", async () => {
      const res = await api().get(`/api/v1/users/me/accounts/${ravi.wallet}/statement`).auth(ravi.token, { type: 'bearer' }).expect(200);
      const statement = res.body.data;
      expect(statement.currentBalanceMinor).toBe((await balance(ravi.wallet)).toString());
      expect(statement.lines[0].description).toBe('Received');
      expect(statement.lines[0].direction).toBe('CREDIT');
      expect(statement.lines[0].counterparty).toMatch(/^asha T\. · X{10}\d{4}$/);
      expect(statement.lines[0].balanceAfterMinor).toBe(statement.currentBalanceMinor);
      await api().get(`/api/v1/users/me/accounts/${ravi.wallet}/statement`).auth(asha.token, { type: 'bearer' }).expect(404);
    });

    it('pages with a cursor and filters by date', async () => {
      const first = await api().get(`/api/v1/users/me/accounts/${asha.wallet}/statement?limit=5`).auth(asha.token, { type: 'bearer' }).expect(200);
      expect(first.body.data.lines).toHaveLength(5);
      expect(first.body.data.nextCursor).not.toBeNull();
      const second = await api()
        .get(`/api/v1/users/me/accounts/${asha.wallet}/statement?limit=5&cursor=${first.body.data.nextCursor}`)
        .auth(asha.token, { type: 'bearer' })
        .expect(200);
      const firstIds = new Set<string>();
      for (const line of first.body.data.lines) {
        firstIds.add(line.entryId);
      }
      for (const line of second.body.data.lines) {
        expect(firstIds.has(line.entryId)).toBe(false);
      }
      const empty = await api()
        .get(`/api/v1/users/me/accounts/${asha.wallet}/statement?from=2020-01-01&to=2020-01-31`)
        .auth(asha.token, { type: 'bearer' })
        .expect(200);
      expect(empty.body.data.lines).toHaveLength(0);
      await api().get(`/api/v1/users/me/accounts/${asha.wallet}/statement?cursor=garbage-cursor`).auth(asha.token, { type: 'bearer' }).expect(400);
    });
  });
});
