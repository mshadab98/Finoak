import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import { maskAccountNumber } from '../accounts/account-rules.js';
import { maskHolderName } from '../beneficiaries/beneficiaries.service.js';
import { IdempotencyService, type StoredResponse } from '../idempotency/idempotency.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import type { DepositDto, ReverseTransactionDto, TransferDto } from './dto/transfers.dto.js';
import { type AdminTransactionView, loadAdminTransaction } from './transaction-view.js';
import {
  DEPOSIT_MAX_PER_DAY,
  DEPOSIT_MAX_PER_TXN,
  exceedsDailyLimit,
  MIN_AMOUNT,
  TRANSFER_MAX_PER_DAY,
  TRANSFER_MAX_PER_TXN,
} from './transfer-limits.js';

/** Receipt में एक तरफ़ (भेजने वाला या पाने वाला)। */
export interface ReceiptParty {
  accountNumberMasked: string;
  holderName: string;
  accountType: string;
}

/** User को दिखने वाली receipt। Amounts paise में, string (Rule 03)। */
export interface Receipt {
  id: string;
  type: string;
  status: string;
  amountMinor: string;
  currency: string;
  from: ReceiptParty | null;
  to: ReceiptParty;
  note: string | null;
  createdAt: string;
  /** मेरे account का balance इस transaction के बाद। */
  balanceAfterMinor: string;
  /** "SENT" / "RECEIVED" / "SELF" / "DEPOSIT" — मेरे नज़रिए से। */
  direction: string;
}

/** Lock किया हुआ account। */
interface LockedAccount {
  id: string;
  user_id: string;
  status: string;
  currency: string;
  ledger_account_id: string;
}

/** Lock किया हुआ ledger account। */
interface LockedLedger {
  id: string;
  balance: string;
}

/** System का sandbox reserve (virtual पैसे का स्रोत)। */
const RESERVE_CODE = 'SYSTEM_SANDBOX_RESERVE';

/**
 * Money movement — TRANSFER_ENGINE.md का पूरा flow:
 *  [A] auth → ownership → validation → idempotency → quick checks
 *  [B] BEGIN → accounts lock (id क्रम में) → lock के बाद दोबारा जाँच →
 *      journal post → cached balance → transaction + idempotency → outbox → COMMIT
 *  [C] receipt लौटाओ (notification worker बाद में)
 */
@Injectable()
export class TransfersService {
  private readonly logger = new Logger(TransfersService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
  ) {}

  // ======================= Add Money =======================

  /** Sandbox virtual पैसा अपने account में डालो। */
  async deposit(
    userId: string,
    accountId: string,
    body: DepositDto,
    idempotencyKey: string | undefined,
  ): Promise<StoredResponse> {
    const amount = BigInt(body.amountMinor);
    const operation = `POST /users/me/accounts/${accountId}/deposits`;
    return this.runIdempotent(`user:${userId}`, idempotencyKey, operation, body, async (manager) => {
      // [A] Ownership (दूसरे का account = 404)
      if (amount < MIN_AMOUNT || amount > DEPOSIT_MAX_PER_TXN) {
        throw new BadRequestException('Amount is outside the allowed range');
      }

      // [B] Lock: पहले account row, फिर ledger rows (id क्रम में)
      const accounts = await lockAccounts(manager, [accountId]);
      const account = accounts.get(accountId);
      if (account === undefined || account.user_id !== userId) {
        throw new NotFoundException('Account not found');
      }
      if (account.status !== 'ACTIVE') {
        throw new UnprocessableEntityException('This account is not active');
      }

      const reserveRows: { id: string }[] = await manager.query(
        `SELECT id FROM ledger_accounts WHERE code = $1 AND currency = $2`,
        [RESERVE_CODE, account.currency],
      );
      if (reserveRows.length === 0) {
        throw new UnprocessableEntityException('Add money is not available for this currency');
      }
      const reserveId = reserveRows[0].id;
      await lockLedgers(manager, [account.ledger_account_id, reserveId]);

      // Lock के बाद: आज की सीमा (इसी transaction में गिनती)
      const usedToday = await sumToday(manager, 'DEPOSIT', 'to_account_id', accountId);
      if (exceedsDailyLimit(usedToday, amount, DEPOSIT_MAX_PER_DAY)) {
        throw new UnprocessableEntityException('Daily add-money limit reached for this account');
      }

      // Journal: reserve (ASSET) DEBIT, customer (LIABILITY) CREDIT
      const transactionId = randomUUID();
      const posted = await this.ledger.post(manager, {
        type: 'DEPOSIT',
        referenceType: 'transaction',
        referenceId: transactionId,
        description: 'Sandbox add money',
        createdBy: userId,
        currency: account.currency,
        lines: [
          { ledgerAccountId: reserveId, direction: 'DEBIT', amount: amount },
          { ledgerAccountId: account.ledger_account_id, direction: 'CREDIT', amount: amount },
        ],
      });

      await insertTransaction(manager, {
        id: transactionId,
        type: 'DEPOSIT',
        amount: amount,
        currency: account.currency,
        fromAccountId: null,
        toAccountId: accountId,
        journalEntryId: posted.journalEntryId,
        initiatedBy: userId,
        note: 'Add money (virtual)',
      });

      await this.outbox.write(manager, 'transaction', transactionId, 'DepositCompleted', {
        transactionId: transactionId,
        amountMinor: amount.toString(),
        currency: account.currency,
      });

      return buildReceipt(manager, transactionId, userId);
    });
  }

  // ======================= Transfer =======================

  /** अपने account से beneficiary या अपने दूसरे account में पैसा भेजो। */
  async transfer(
    userId: string,
    body: TransferDto,
    idempotencyKey: string | undefined,
  ): Promise<StoredResponse> {
    const amount = BigInt(body.amountMinor);

    // [A] Validation: ठीक एक मंज़िल
    const hasAccount = body.toAccountId !== undefined;
    const hasBeneficiary = body.beneficiaryId !== undefined;
    if (hasAccount === hasBeneficiary) {
      throw new BadRequestException('Send either toAccountId (own account) or beneficiaryId');
    }
    if (body.toAccountId === body.fromAccountId) {
      throw new BadRequestException('Cannot transfer to the same account');
    }

    return this.runIdempotent(`user:${userId}`, idempotencyKey, 'POST /users/me/transfers', body, async (manager) => {
      if (amount < MIN_AMOUNT || amount > TRANSFER_MAX_PER_TXN) {
        throw new BadRequestException('Amount is outside the allowed range');
      }

      // पाने वाला account तय करो
      let targetAccountId = '';
      if (body.toAccountId !== undefined) {
        targetAccountId = body.toAccountId;
      } else {
        const beneficiaries: { account_id: string; ready: boolean }[] = await manager.query(
          `SELECT account_id, activated_at <= now() AS ready FROM beneficiaries
            WHERE id = $1 AND owner_user_id = $2 AND status = 'ACTIVE'`,
          [body.beneficiaryId, userId],
        );
        if (beneficiaries.length === 0) {
          throw new NotFoundException('Beneficiary not found');
        }
        if (!beneficiaries[0].ready) {
          throw new UnprocessableEntityException(
            'This beneficiary is new — transfers open after the cooling period',
          );
        }
        targetAccountId = beneficiaries[0].account_id;
      }
      if (targetAccountId === body.fromAccountId) {
        throw new BadRequestException('Cannot transfer to the same account');
      }

      // [B] Lock: दोनों accounts, id के क्रम में (deadlock नहीं)
      const accounts = await lockAccounts(manager, [body.fromAccountId, targetAccountId]);
      const sender = accounts.get(body.fromAccountId);
      const receiver = accounts.get(targetAccountId);
      if (sender === undefined || sender.user_id !== userId) {
        throw new NotFoundException('Account not found');
      }
      if (receiver === undefined) {
        throw new NotFoundException('Receiving account not found');
      }
      // Self transfer: पाने वाला भी मेरा ही होना चाहिए
      if (body.toAccountId !== undefined && receiver.user_id !== userId) {
        throw new NotFoundException('Receiving account not found');
      }

      // Lock के बाद असली जाँच (double spending से बचाव)
      if (sender.status !== 'ACTIVE') {
        throw new UnprocessableEntityException('Your account is not active');
      }
      if (receiver.status !== 'ACTIVE') {
        throw new UnprocessableEntityException('The receiving account cannot accept money right now');
      }
      if (sender.currency !== receiver.currency) {
        throw new UnprocessableEntityException('Both accounts must use the same currency');
      }

      const ledgers = await lockLedgers(manager, [
        sender.ledger_account_id,
        receiver.ledger_account_id,
      ]);
      const senderLedger = ledgers.get(sender.ledger_account_id);
      if (senderLedger === undefined || BigInt(senderLedger.balance) < amount) {
        throw new UnprocessableEntityException('Insufficient balance');
      }

      const usedToday = await sumToday(manager, 'TRANSFER', 'from_account_id', sender.id);
      if (exceedsDailyLimit(usedToday, amount, TRANSFER_MAX_PER_DAY)) {
        throw new UnprocessableEntityException('Daily transfer limit reached for this account');
      }

      // Journal: sender DEBIT (उसका पैसा घटा), receiver CREDIT (बढ़ा)
      const transactionId = randomUUID();
      const posted = await this.ledger.post(manager, {
        type: 'TRANSFER',
        referenceType: 'transaction',
        referenceId: transactionId,
        description: 'Account transfer',
        createdBy: userId,
        currency: sender.currency,
        lines: [
          { ledgerAccountId: sender.ledger_account_id, direction: 'DEBIT', amount: amount },
          { ledgerAccountId: receiver.ledger_account_id, direction: 'CREDIT', amount: amount },
        ],
      });

      let note: string | null = null;
      if (body.note !== undefined) {
        note = body.note;
      }
      await insertTransaction(manager, {
        id: transactionId,
        type: 'TRANSFER',
        amount: amount,
        currency: sender.currency,
        fromAccountId: sender.id,
        toAccountId: receiver.id,
        journalEntryId: posted.journalEntryId,
        initiatedBy: userId,
        note: note,
      });

      await this.outbox.write(manager, 'transaction', transactionId, 'TransferCompleted', {
        transactionId: transactionId,
        amountMinor: amount.toString(),
        currency: sender.currency,
      });

      return buildReceipt(manager, transactionId, userId);
    });
  }

  // ======================= Reversal (admin) =======================

  /**
   * किसी COMPLETED transfer को उल्टा करो (Rule 04: पुराना journal कभी नहीं बदलता,
   * नया REVERSAL journal बनता है जिसकी lines उल्टी हैं)।
   *  - सिर्फ TRANSFER; DEPOSIT (virtual पैसा) नहीं
   *  - admin अपने ही account वाला transfer उल्टा नहीं कर सकता
   *  - पाने वाले के पास पैसा कम हो तो 422 (balance minus नहीं होगा — DB CHECK भी रोकता है)
   *  - दो बार reverse: transaction row lock + DB unique (reverses_transaction_id) से नामुमकिन
   */
  async reverse(
    adminId: string,
    transactionId: string,
    body: ReverseTransactionDto,
    idempotencyKey: string | undefined,
  ): Promise<StoredResponse> {
    const operation = `POST /admin/transactions/${transactionId}/reversals`;
    return this.runIdempotent(`admin:${adminId}`, idempotencyKey, operation, body, async (manager) => {
      // Original transaction को lock करो — एक साथ दो reversal नहीं
      const originals: {
        id: string;
        type: string;
        status: string;
        amount: string;
        currency: string;
        from_account_id: string | null;
        to_account_id: string;
        journal_entry_id: string;
      }[] = await manager.query(
        `SELECT id, type, status, amount::text AS amount, currency, from_account_id, to_account_id,
                journal_entry_id
           FROM transactions WHERE id = $1 FOR UPDATE`,
        [transactionId],
      );
      if (originals.length === 0) {
        throw new NotFoundException('Transaction not found');
      }
      const original = originals[0];
      if (original.type !== 'TRANSFER' || original.from_account_id === null) {
        throw new UnprocessableEntityException('Only transfers can be reversed');
      }
      if (original.status === 'REVERSED') {
        throw new ConflictException('This transaction is already reversed');
      }
      if (original.status !== 'COMPLETED') {
        throw new UnprocessableEntityException('Only completed transactions can be reversed');
      }

      // Accounts lock (id क्रम में) — पैसा अब पाने वाले से वापस भेजने वाले को
      const accounts = await lockAccounts(manager, [original.from_account_id, original.to_account_id]);
      const originalSender = accounts.get(original.from_account_id);
      const originalReceiver = accounts.get(original.to_account_id);
      if (originalSender === undefined || originalReceiver === undefined) {
        throw new NotFoundException('Account not found');
      }
      // Maker-checker: अपना ही transfer उल्टा नहीं
      if (originalSender.user_id === adminId || originalReceiver.user_id === adminId) {
        throw new ForbiddenException('You cannot reverse a transaction on your own account');
      }
      if (originalSender.status === 'CLOSED' || originalReceiver.status === 'CLOSED') {
        throw new UnprocessableEntityException('A closed account cannot take part in a reversal');
      }

      const amount = BigInt(original.amount);
      const ledgers = await lockLedgers(manager, [
        originalSender.ledger_account_id,
        originalReceiver.ledger_account_id,
      ]);
      const receiverLedger = ledgers.get(originalReceiver.ledger_account_id);
      if (receiverLedger === undefined || BigInt(receiverLedger.balance) < amount) {
        throw new UnprocessableEntityException(
          'The receiving account no longer has enough balance to reverse this transfer',
        );
      }

      // उल्टा journal: पाने वाले का DEBIT, भेजने वाले का CREDIT
      const reversalId = randomUUID();
      const posted = await this.ledger.post(manager, {
        type: 'REVERSAL',
        reversesEntryId: original.journal_entry_id,
        referenceType: 'transaction',
        referenceId: reversalId,
        description: 'Transfer reversal',
        createdBy: adminId,
        currency: original.currency,
        lines: [
          { ledgerAccountId: originalReceiver.ledger_account_id, direction: 'DEBIT', amount: amount },
          { ledgerAccountId: originalSender.ledger_account_id, direction: 'CREDIT', amount: amount },
        ],
      });

      await insertTransaction(manager, {
        id: reversalId,
        type: 'REVERSAL',
        amount: amount,
        currency: original.currency,
        fromAccountId: original.to_account_id,
        toAccountId: original.from_account_id,
        journalEntryId: posted.journalEntryId,
        initiatedBy: adminId,
        note: body.reason,
        reversesTransactionId: original.id,
      });

      // transactions business table है (ledger नहीं) — status बदलना ठीक है
      await manager.query(
        `UPDATE transactions SET status = 'REVERSED', updated_at = now()
          WHERE id = $1 AND status = 'COMPLETED'`,
        [original.id],
      );

      await this.outbox.write(manager, 'transaction', reversalId, 'TransactionReversed', {
        transactionId: reversalId,
        reversesTransactionId: original.id,
        amountMinor: amount.toString(),
        currency: original.currency,
      });

      return loadAdminTransaction(manager, reversalId);
    });
  }

  // ======================= Receipt =======================

  /** एक transaction की receipt — सिर्फ भेजने/पाने वाले को (वरना 404)। */
  async receipt(userId: string, transactionId: string): Promise<Receipt> {
    const receipt = await buildReceipt(this.dataSource.manager, transactionId, userId);
    if (receipt === null) {
      throw new NotFoundException('Transaction not found');
    }
    return receipt;
  }

  // ======================= Helpers =======================

  /**
   * Idempotency के साथ पैसे वाला काम चलाओ।
   *  1. वही key पहले पूरी हो चुकी → वही जवाब (पैसा दोबारा नहीं)
   *  2. नहीं तो एक transaction में काम + key सहेजो
   *  3. एक साथ दो requests: दूसरी को unique violation → पहली का जवाब
   */
  private async runIdempotent(
    scope: string,
    idempotencyKey: string | undefined,
    operation: string,
    body: object,
    work: (manager: EntityManager) => Promise<Receipt | AdminTransactionView | null>,
  ): Promise<StoredResponse> {
    if (idempotencyKey === undefined || !this.idempotency.isValidKey(idempotencyKey)) {
      throw new BadRequestException(
        'Idempotency-Key header is required (8-100 letters, digits, - or _)',
      );
    }
    const requestHash = this.idempotency.hashRequest(operation, body);

    const earlier = await this.idempotency.find(scope, idempotencyKey, requestHash);
    if (earlier !== null) {
      return earlier;
    }

    try {
      const response = await this.dataSource.transaction(async (manager) => {
        // Lock पर अटके नहीं — जल्दी fail हो
        await manager.query(`SET LOCAL lock_timeout = '5s'`);
        await manager.query(`SET LOCAL statement_timeout = '15s'`);

        const result = await work(manager);
        if (result === null) {
          throw new Error('Result missing after posting');
        }
        const stored: StoredResponse = { code: 201, body: result };
        await this.idempotency.saveInTransaction(manager, scope, idempotencyKey, requestHash, stored);
        return stored;
      });
      const resultBody = response.body as { id: string; type: string };
      // Rule 12: सिर्फ id और type — कोई number/नाम नहीं
      this.logger.log(`Transaction ${resultBody.id} completed (${resultBody.type})`);
      return response;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (isUniqueViolationOn(error, 'uq_idempotency_keys_scope_key')) {
        // दूसरी एक जैसी request पहले commit हो गई — उसका जवाब लौटाओ
        const replay = await this.idempotency.find(scope, idempotencyKey, requestHash);
        if (replay !== null) {
          return replay;
        }
      }
      if (isPgCode(error, '55P03') || isPgCode(error, '40P01')) {
        throw new ConflictException('The account is busy, please retry');
      }
      throw error;
    }
  }
}

// ---------------- SQL helpers ----------------

/** Accounts को id के क्रम में FOR UPDATE lock करो। */
async function lockAccounts(manager: EntityManager, ids: string[]): Promise<Map<string, LockedAccount>> {
  const sorted = Array.from(new Set(ids)).sort();
  const result = new Map<string, LockedAccount>();
  for (const id of sorted) {
    const rows: LockedAccount[] = await manager.query(
      `SELECT id, user_id, status, currency, ledger_account_id
         FROM accounts WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (rows.length === 1) {
      result.set(id, rows[0]);
    }
  }
  return result;
}

/** Ledger accounts को id के क्रम में FOR UPDATE lock करो। */
async function lockLedgers(manager: EntityManager, ids: string[]): Promise<Map<string, LockedLedger>> {
  const sorted = Array.from(new Set(ids)).sort();
  const result = new Map<string, LockedLedger>();
  for (const id of sorted) {
    const rows: LockedLedger[] = await manager.query(
      `SELECT id, balance FROM ledger_accounts WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (rows.length === 1) {
      result.set(id, rows[0]);
    }
  }
  return result;
}

/** आज (भारत के समय से) इस account का कुल — BigInt। */
async function sumToday(
  manager: EntityManager,
  type: string,
  column: 'from_account_id' | 'to_account_id',
  accountId: string,
): Promise<bigint> {
  const rows: { total: string }[] = await manager.query(
    `SELECT coalesce(sum(amount), 0)::text AS total FROM transactions
      WHERE type = $1 AND ${column} = $2 AND status = 'COMPLETED'
        AND created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'`,
    [type, accountId],
  );
  return BigInt(rows[0].total);
}

interface NewTransaction {
  id: string;
  type: string;
  amount: bigint;
  currency: string;
  fromAccountId: string | null;
  toAccountId: string;
  journalEntryId: string;
  initiatedBy: string;
  note: string | null;
  reversesTransactionId?: string;
}

async function insertTransaction(manager: EntityManager, tx: NewTransaction): Promise<void> {
  let reversesTransactionId: string | null = null;
  if (tx.reversesTransactionId !== undefined) {
    reversesTransactionId = tx.reversesTransactionId;
  }
  await manager.query(
    `INSERT INTO transactions
       (id, type, status, amount, currency, from_account_id, to_account_id,
        journal_entry_id, initiated_by, note, reverses_transaction_id)
     VALUES ($1, $2, 'COMPLETED', $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      tx.id,
      tx.type,
      tx.amount.toString(),
      tx.currency,
      tx.fromAccountId,
      tx.toAccountId,
      tx.journalEntryId,
      tx.initiatedBy,
      tx.note,
      reversesTransactionId,
    ],
  );
}

interface ReceiptRow {
  id: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  note: string | null;
  created_at: Date;
  journal_entry_id: string;
  from_number: string | null;
  from_type: string | null;
  from_name: string | null;
  from_user: string | null;
  from_ledger: string | null;
  to_number: string;
  to_type: string;
  to_name: string;
  to_user: string;
  to_ledger: string;
}

/**
 * Receipt बनाओ (उसी manager से, ताकि transaction के अंदर भी चले)।
 * User न भेजने वाला हो न पाने वाला → null।
 */
export async function buildReceipt(
  manager: EntityManager,
  transactionId: string,
  userId: string,
): Promise<Receipt | null> {
  const rows: ReceiptRow[] = await manager.query(
    `SELECT t.id, t.type, t.status, t.amount::text AS amount, t.currency, t.note, t.created_at,
            t.journal_entry_id,
            fa.account_number AS from_number, fa.type AS from_type, fu.full_name AS from_name,
            fa.user_id AS from_user, fa.ledger_account_id AS from_ledger,
            ta.account_number AS to_number, ta.type AS to_type, tu.full_name AS to_name,
            ta.user_id AS to_user, ta.ledger_account_id AS to_ledger
       FROM transactions t
       LEFT JOIN accounts fa ON fa.id = t.from_account_id
       LEFT JOIN users fu ON fu.id = fa.user_id
       JOIN accounts ta ON ta.id = t.to_account_id
       JOIN users tu ON tu.id = ta.user_id
      WHERE t.id = $1`,
    [transactionId],
  );
  if (rows.length === 0) {
    return null;
  }
  const row = rows[0];
  const isSender = row.from_user === userId;
  const isReceiver = row.to_user === userId;
  if (!isSender && !isReceiver) {
    return null;
  }

  // मेरे नज़रिए से दिशा, और मेरे किस account का balance दिखाना है
  let direction = 'RECEIVED';
  let myLedger = row.to_ledger;
  if (row.type === 'DEPOSIT') {
    direction = 'DEPOSIT';
  } else if (isSender && isReceiver) {
    direction = 'SELF';
    myLedger = row.from_ledger as string;
  } else if (isSender) {
    direction = 'SENT';
    myLedger = row.from_ledger as string;
  }

  const balanceRows: { balance_after: string }[] = await manager.query(
    `SELECT balance_after::text AS balance_after FROM ledger_entries
      WHERE journal_entry_id = $1 AND ledger_account_id = $2`,
    [row.journal_entry_id, myLedger],
  );
  let balanceAfter = '0';
  if (balanceRows.length > 0) {
    balanceAfter = balanceRows[0].balance_after;
  }

  let from: ReceiptParty | null = null;
  if (row.from_number !== null && row.from_type !== null && row.from_name !== null) {
    from = {
      accountNumberMasked: maskAccountNumber(row.from_number),
      holderName: maskHolderName(row.from_name),
      accountType: row.from_type,
    };
  }

  return {
    id: row.id,
    type: row.type,
    status: row.status,
    amountMinor: row.amount,
    currency: row.currency,
    from: from,
    to: {
      accountNumberMasked: maskAccountNumber(row.to_number),
      holderName: maskHolderName(row.to_name),
      accountType: row.to_type,
    },
    note: row.note,
    createdAt: new Date(row.created_at).toISOString(),
    balanceAfterMinor: balanceAfter,
    direction: direction,
  };
}

function isPgCode(error: unknown, code: string): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string };
  return driverError.code === code;
}

function isUniqueViolationOn(error: unknown, constraint: string): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string; constraint?: string };
  return driverError.code === '23505' && driverError.constraint === constraint;
}
