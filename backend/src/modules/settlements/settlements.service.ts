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
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import { decodeCursor, encodeCursor } from '../../common/utils/cursor.js';
import { hasKycForAccount, maskAccountNumber } from '../accounts/account-rules.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { IdempotencyService, type StoredResponse } from '../idempotency/idempotency.service.js';
import { KycService } from '../kyc/kyc.service.js';
import { LedgerService, type PostingLine } from '../ledger/ledger.service.js';
import { OutboxService } from '../outbox/outbox.service.js';
import type { CreateMerchantDto, ListSettlementsQueryDto, RunSettlementDto } from './dto/settlements.dto.js';
import { computeSettlement, type PendingEntry } from './settlement-math.js';

/** Admin को दिखने वाला merchant। Balances paise में string (Rule 03)। */
export interface MerchantView {
  id: string;
  ownerUserId: string;
  legalName: string;
  displayName: string;
  status: string;
  feeBps: number;
  settlementAccountId: string;
  settlementAccountNumberMasked: string;
  pendingLedgerAccountId: string;
  pendingBalanceMinor: string;
  availableBalanceMinor: string;
  createdAt: string;
}

export interface SettlementView {
  id: string;
  merchantId: string;
  periodEnd: string;
  currency: string;
  grossMinor: string;
  feesMinor: string;
  refundsMinor: string;
  netMinor: string;
  itemCount: number;
  status: string;
  journalEntryId: string;
  trigger: string;
  createdBy: string | null;
  createdAt: string;
}

interface MerchantRow {
  id: string;
  owner_user_id: string;
  legal_name: string;
  display_name: string;
  status: string;
  fee_bps: number;
  settlement_account_id: string;
  account_number: string;
  pending_ledger_account_id: string;
  pending_balance: string;
  available_balance: string;
  created_at: Date;
}

interface SettlementRow {
  id: string;
  merchant_id: string;
  period_end: Date;
  currency: string;
  gross: string;
  fees: string;
  refunds: string;
  net: string;
  item_count: number;
  status: string;
  journal_entry_id: string;
  trigger: string;
  created_by: string | null;
  created_at: Date;
  cursor_time: string;
}

const MERCHANT_SELECT = `
  SELECT m.id, m.owner_user_id, m.legal_name, m.display_name, m.status, m.fee_bps,
         m.settlement_account_id, a.account_number, m.pending_ledger_account_id,
         p.balance::text AS pending_balance, l.balance::text AS available_balance, m.created_at
    FROM merchants m
    JOIN accounts a ON a.id = m.settlement_account_id
    JOIN ledger_accounts l ON l.id = a.ledger_account_id
    JOIN ledger_accounts p ON p.id = m.pending_ledger_account_id`;

const SETTLEMENT_SELECT = `
  SELECT id, merchant_id, period_end, currency, gross::text AS gross, fees::text AS fees,
         refunds::text AS refunds, net::text AS net, item_count, status, journal_entry_id, trigger,
         created_by, created_at,
         to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time
    FROM settlements`;

const FEE_REVENUE_CODE = 'PLATFORM_FEE_REVENUE';

/** एक settlement में ज़्यादा से ज़्यादा इतनी entries (बाकी अगली बार)। */
const MAX_ITEMS_PER_SETTLEMENT = 5000;

/**
 * Settlements — merchant का pending पैसा (payments) → उसका MERCHANT account, platform fee काटकर।
 *
 * Journal (SETTLEMENT):
 *   merchant pending   DEBIT  (gross − refunds)
 *   merchant account   CREDIT net
 *   platform fee rev.  CREDIT fees
 *
 * सुरक्षा:
 *  - Merchant row FOR UPDATE → एक merchant का एक समय पर एक ही settlement
 *  - settlement_items.ledger_entry_id UNIQUE → कोई payment दो बार settle नहीं (DB की दीवार)
 *  - Manual run पर Idempotency-Key (Rule 06); रोज़ का job T+1 (आज 00:00 IST से पहले का)
 *  - Payments Module 4 में pending ledger में CREDIT होंगे — यह engine उन्हें यूँ ही settle करेगा
 */
@Injectable()
export class SettlementsService {
  private readonly logger = new Logger(SettlementsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly accounts: AccountsService,
    private readonly kyc: KycService,
  ) {}

  // ======================= Merchants =======================

  /** Settlement के लिए merchant बनाओ: MERCHANT bank account + pending ledger account। */
  async createMerchant(adminId: string, body: CreateMerchantDto): Promise<MerchantView> {
    if (body.ownerUserId === adminId) {
      throw new ForbiddenException('You cannot create a merchant for yourself');
    }
    const users: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM users WHERE id = $1 AND status = 'ACTIVE'`,
      [body.ownerUserId],
    );
    if (users.length === 0) {
      throw new NotFoundException('User not found');
    }
    const kyc = await this.kyc.getMyStatus(body.ownerUserId);
    if (!hasKycForAccount('MERCHANT', kyc.approvedLevel)) {
      throw new UnprocessableEntityException('The owner needs FULL KYC before becoming a merchant');
    }

    const merchantId = randomUUID();
    try {
      await this.dataSource.transaction(async (manager) => {
        const account = await this.accounts.createMerchantAccountInTransaction(manager, body.ownerUserId);
        const pending: { id: string }[] = await manager.query(
          `INSERT INTO ledger_accounts (code, name, type, currency, balance, is_customer_account)
           VALUES ($1, 'Merchant pending balance', 'LIABILITY', 'INR', 0, true)
           RETURNING id`,
          [`MERCH-PENDING-${merchantId}`],
        );
        await manager.query(
          `INSERT INTO merchants
             (id, owner_user_id, legal_name, display_name, fee_bps, settlement_account_id, pending_ledger_account_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            merchantId,
            body.ownerUserId,
            body.legalName,
            body.displayName,
            body.feeBps,
            account.accountId,
            pending[0].id,
          ],
        );
      });
    } catch (error) {
      if (isUniqueViolationOn(error, 'uq_accounts_user_type_open')) {
        throw new ConflictException('This user already has a merchant account');
      }
      throw error;
    }
    this.logger.log(`Merchant ${merchantId} created by admin ${adminId}`);
    return this.getMerchant(merchantId);
  }

  async listMerchants(): Promise<MerchantView[]> {
    const rows: MerchantRow[] = await this.dataSource.query(
      `${MERCHANT_SELECT} ORDER BY m.created_at DESC, m.id DESC LIMIT 200`,
    );
    const result: MerchantView[] = [];
    for (const row of rows) {
      result.push(toMerchantView(row));
    }
    return result;
  }

  async getMerchant(id: string): Promise<MerchantView> {
    const rows: MerchantRow[] = await this.dataSource.query(`${MERCHANT_SELECT} WHERE m.id = $1`, [id]);
    if (rows.length === 0) {
      throw new NotFoundException('Merchant not found');
    }
    return toMerchantView(rows[0]);
  }

  /** Merchant owner: मेरा merchant (न हो तो 404)। */
  async getMyMerchant(userId: string): Promise<MerchantView> {
    const rows: MerchantRow[] = await this.dataSource.query(
      `${MERCHANT_SELECT} WHERE m.owner_user_id = $1 ORDER BY m.created_at DESC LIMIT 1`,
      [userId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('You are not a merchant');
    }
    return toMerchantView(rows[0]);
  }

  /** Merchant owner: मेरे settlements — सिर्फ अपने merchant के (Rule 10)। */
  async listMySettlements(
    userId: string,
    query: ListSettlementsQueryDto,
  ): Promise<{ items: SettlementView[]; nextCursor: string | null }> {
    const merchant = await this.getMyMerchant(userId);
    return this.listSettlements({ limit: query.limit, cursor: query.cursor, merchantId: merchant.id });
  }

  // ======================= Settlement run =======================

  /** Admin: अभी settle करो (Idempotency-Key ज़रूरी)। */
  async runManual(
    adminId: string,
    merchantId: string,
    body: RunSettlementDto,
    idempotencyKey: string | undefined,
  ): Promise<StoredResponse> {
    if (idempotencyKey === undefined || !this.idempotency.isValidKey(idempotencyKey)) {
      throw new BadRequestException('Idempotency-Key header is required (8-100 letters, digits, - or _)');
    }
    let cutoff: Date | null = null;
    if (body.cutoff !== undefined) {
      cutoff = new Date(body.cutoff);
      if (cutoff.getTime() > Date.now()) {
        throw new BadRequestException('cutoff cannot be in the future');
      }
    }

    const scope = `admin:${adminId}`;
    const operation = `POST /admin/merchants/${merchantId}/settlements`;
    const requestHash = this.idempotency.hashRequest(operation, body);
    const earlier = await this.idempotency.find(scope, idempotencyKey, requestHash);
    if (earlier !== null) {
      return earlier;
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const settlement = await this.settleInTransaction(manager, merchantId, cutoff, 'MANUAL', adminId);
        const stored: StoredResponse = { code: 201, body: settlement };
        await this.idempotency.saveInTransaction(manager, scope, idempotencyKey, requestHash, stored);
        return stored;
      });
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      if (isUniqueViolationOn(error, 'uq_idempotency_keys_scope_key')) {
        const replay = await this.idempotency.find(scope, idempotencyKey, requestHash);
        if (replay !== null) {
          return replay;
        }
      }
      if (isPgCode(error, '55P03') || isPgCode(error, '40P01')) {
        throw new ConflictException('A settlement for this merchant is running, please retry');
      }
      throw error;
    }
  }

  /** रोज़ 00:30 IST (= 19:00 UTC): हर ACTIVE merchant का T+1 settlement। */
  @Cron('0 0 19 * * *', { name: 'daily-settlement', timeZone: 'UTC' })
  async runScheduled(): Promise<number> {
    const merchants: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM merchants WHERE status = 'ACTIVE' ORDER BY id`,
    );
    let settled = 0;
    for (const merchant of merchants) {
      try {
        await this.dataSource.transaction(async (manager) => {
          await this.settleInTransaction(manager, merchant.id, null, 'SCHEDULED', null);
        });
        settled = settled + 1;
      } catch (error) {
        if (error instanceof UnprocessableEntityException) {
          continue; // इस merchant के पास settle करने को कुछ नहीं
        }
        // एक merchant की गड़बड़ी बाकियों को न रोके
        this.logger.error(`Scheduled settlement failed for merchant ${merchant.id}`, error instanceof Error ? error.stack : undefined);
      }
    }
    this.logger.log(`Scheduled settlement: ${settled} merchant(s) settled`);
    return settled;
  }

  /**
   * एक merchant का settlement, caller के transaction में।
   * cutoff null = T+1 (आज 00:00 IST से पहले की entries)।
   */
  private async settleInTransaction(
    manager: EntityManager,
    merchantId: string,
    cutoff: Date | null,
    trigger: 'MANUAL' | 'SCHEDULED',
    createdBy: string | null,
  ): Promise<SettlementView> {
    await manager.query(`SET LOCAL lock_timeout = '5s'`);
    await manager.query(`SET LOCAL statement_timeout = '30s'`);

    // 1. Merchant lock — एक merchant का एक समय पर एक settlement
    const merchants: {
      id: string;
      status: string;
      fee_bps: number;
      settlement_account_id: string;
      pending_ledger_account_id: string;
    }[] = await manager.query(
      `SELECT id, status, fee_bps, settlement_account_id, pending_ledger_account_id
         FROM merchants WHERE id = $1 FOR UPDATE`,
      [merchantId],
    );
    if (merchants.length === 0) {
      throw new NotFoundException('Merchant not found');
    }
    const merchant = merchants[0];
    if (merchant.status !== 'ACTIVE') {
      throw new UnprocessableEntityException('This merchant is not active');
    }

    // 2. Settlement (MERCHANT) account lock
    const accounts: { status: string; currency: string; ledger_account_id: string }[] = await manager.query(
      `SELECT status, currency, ledger_account_id FROM accounts WHERE id = $1 FOR UPDATE`,
      [merchant.settlement_account_id],
    );
    if (accounts.length === 0 || accounts[0].status !== 'ACTIVE') {
      throw new UnprocessableEntityException('The merchant settlement account is not active');
    }
    const account = accounts[0];

    const feeRows: { id: string }[] = await manager.query(
      `SELECT id FROM ledger_accounts WHERE code = $1 AND currency = $2`,
      [FEE_REVENUE_CODE, account.currency],
    );
    if (feeRows.length === 0) {
      throw new UnprocessableEntityException('Fee revenue account missing for this currency');
    }
    const feeLedgerId = feeRows[0].id;

    // 3. Ledger accounts lock (id क्रम में — deadlock नहीं)
    const ledgerIds = [merchant.pending_ledger_account_id, account.ledger_account_id, feeLedgerId].sort();
    for (const id of ledgerIds) {
      await manager.query(`SELECT id FROM ledger_accounts WHERE id = $1 FOR UPDATE`, [id]);
    }

    // 4. Cutoff (T+1 default)
    let cutoffValue: string;
    if (cutoff === null) {
      const rows: { cutoff: Date }[] = await manager.query(
        `SELECT date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS cutoff`,
      );
      cutoffValue = new Date(rows[0].cutoff).toISOString();
    } else {
      cutoffValue = cutoff.toISOString();
    }

    // 5. अभी तक settle न हुई entries (settlement journals खुद नहीं गिने जाते)
    const entryRows: { id: string; direction: string; amount: string }[] = await manager.query(
      `SELECT e.id, e.direction, e.amount::text AS amount
         FROM ledger_entries e JOIN journal_entries j ON j.id = e.journal_entry_id
        WHERE e.ledger_account_id = $1
          AND e.created_at < $2::timestamptz
          AND j.type <> 'SETTLEMENT'
          AND NOT EXISTS (SELECT 1 FROM settlement_items i WHERE i.ledger_entry_id = e.id)
        ORDER BY e.created_at, e.id
        LIMIT $3`,
      [merchant.pending_ledger_account_id, cutoffValue, MAX_ITEMS_PER_SETTLEMENT],
    );
    const entries: PendingEntry[] = [];
    for (const row of entryRows) {
      entries.push({ id: row.id, direction: row.direction, amount: BigInt(row.amount) });
    }
    const amounts = computeSettlement(entries, merchant.fee_bps);
    if (amounts === null) {
      throw new UnprocessableEntityException('Nothing to settle for this merchant');
    }

    // 6. Journal
    const settlementId = randomUUID();
    const lines: PostingLine[] = [
      { ledgerAccountId: merchant.pending_ledger_account_id, direction: 'DEBIT', amount: amounts.gross - amounts.refunds },
      { ledgerAccountId: account.ledger_account_id, direction: 'CREDIT', amount: amounts.net },
    ];
    if (amounts.fees > 0n) {
      lines.push({ ledgerAccountId: feeLedgerId, direction: 'CREDIT', amount: amounts.fees });
    }
    const posted = await this.ledger.post(manager, {
      type: 'SETTLEMENT',
      referenceType: 'settlement',
      referenceId: settlementId,
      description: 'Merchant settlement',
      createdBy: createdBy,
      currency: account.currency,
      lines: lines,
    });

    // 7. Settlement + items (UNIQUE entry → दो बार settle नामुमकिन)
    await manager.query(
      `INSERT INTO settlements
         (id, merchant_id, period_end, currency, gross, fees, refunds, net, item_count,
          journal_entry_id, trigger, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        settlementId,
        merchantId,
        cutoffValue,
        account.currency,
        amounts.gross.toString(),
        amounts.fees.toString(),
        amounts.refunds.toString(),
        amounts.net.toString(),
        entries.length,
        posted.journalEntryId,
        trigger,
        createdBy,
      ],
    );
    for (const entry of entries) {
      await manager.query(
        `INSERT INTO settlement_items (settlement_id, ledger_entry_id, direction, amount)
         VALUES ($1, $2, $3, $4)`,
        [settlementId, entry.id, entry.direction, entry.amount.toString()],
      );
    }

    // 8. settlement.completed event (merchant webhook Module 4/5 में)
    await this.outbox.write(manager, 'settlement', settlementId, 'settlement.completed', {
      settlementId: settlementId,
      merchantId: merchantId,
      netMinor: amounts.net.toString(),
      currency: account.currency,
    });

    const rows: SettlementRow[] = await manager.query(`${SETTLEMENT_SELECT} WHERE id = $1`, [settlementId]);
    this.logger.log(`Settlement ${settlementId} completed for merchant ${merchantId} (${entries.length} items)`);
    return toSettlementView(rows[0]);
  }

  // ======================= Reports =======================

  async listSettlements(
    query: ListSettlementsQueryDto,
  ): Promise<{ items: SettlementView[]; nextCursor: string | null }> {
    let limit = 50;
    if (query.limit !== undefined) {
      limit = query.limit;
    }
    const params: unknown[] = [];
    const conditions: string[] = ['true'];
    if (query.merchantId !== undefined) {
      params.push(query.merchantId);
      conditions.push(`merchant_id = $${params.length}`);
    }
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time);
      const timeIndex = params.length;
      params.push(decoded.id);
      conditions.push(`(created_at, id) < ($${timeIndex}::timestamptz, $${params.length}::uuid)`);
    }
    params.push(limit + 1);
    const rows: SettlementRow[] = await this.dataSource.query(
      `${SETTLEMENT_SELECT} WHERE ${conditions.join(' AND ')}
        ORDER BY created_at DESC, id DESC LIMIT $${params.length}`,
      params,
    );
    const items: SettlementView[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      items.push(toSettlementView(rows[index]));
    }
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      nextCursor = encodeCursor(rows[limit - 1].cursor_time, rows[limit - 1].id);
    }
    return { items: items, nextCursor: nextCursor };
  }

  /** एक settlement + उसकी items (कौन सी pending entries settle हुईं)। */
  async getSettlement(id: string): Promise<
    SettlementView & { items: { ledgerEntryId: string; direction: string; amountMinor: string }[] }
  > {
    const rows: SettlementRow[] = await this.dataSource.query(`${SETTLEMENT_SELECT} WHERE id = $1`, [id]);
    if (rows.length === 0) {
      throw new NotFoundException('Settlement not found');
    }
    const itemRows: { ledger_entry_id: string; direction: string; amount: string }[] = await this.dataSource.query(
      `SELECT ledger_entry_id, direction, amount::text AS amount
         FROM settlement_items WHERE settlement_id = $1 ORDER BY id`,
      [id],
    );
    const items: { ledgerEntryId: string; direction: string; amountMinor: string }[] = [];
    for (const row of itemRows) {
      items.push({ ledgerEntryId: row.ledger_entry_id, direction: row.direction, amountMinor: row.amount });
    }
    return { ...toSettlementView(rows[0]), items: items };
  }
}

function toMerchantView(row: MerchantRow): MerchantView {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    legalName: row.legal_name,
    displayName: row.display_name,
    status: row.status,
    feeBps: row.fee_bps,
    settlementAccountId: row.settlement_account_id,
    settlementAccountNumberMasked: maskAccountNumber(row.account_number),
    pendingLedgerAccountId: row.pending_ledger_account_id,
    pendingBalanceMinor: row.pending_balance,
    availableBalanceMinor: row.available_balance,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function toSettlementView(row: SettlementRow): SettlementView {
  return {
    id: row.id,
    merchantId: row.merchant_id,
    periodEnd: new Date(row.period_end).toISOString(),
    currency: row.currency,
    grossMinor: row.gross,
    feesMinor: row.fees,
    refundsMinor: row.refunds,
    netMinor: row.net,
    itemCount: row.item_count,
    status: row.status,
    journalEntryId: row.journal_entry_id,
    trigger: row.trigger,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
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
