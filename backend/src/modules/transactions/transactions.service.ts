import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { decodeCursor, encodeCursor } from '../../common/utils/cursor.js';
import { maskAccountNumber } from '../accounts/account-rules.js';
import { maskHolderName } from '../beneficiaries/beneficiaries.service.js';
import { LedgerQueryService, type JournalView } from '../ledger/ledger-query.service.js';
import {
  ADMIN_TRANSACTION_SELECT,
  type AdminTransactionRow,
  type AdminTransactionView,
  loadAdminTransaction,
  toAdminTransaction,
} from '../transfers/transaction-view.js';
import type { AdminTransactionsQueryDto, MyTransactionsQueryDto } from './dto/transactions.dto.js';

/** Customer की history की एक line — मेरे नज़रिए से। */
export interface MyTransactionItem {
  id: string;
  type: string;
  status: string;
  /** DEPOSIT / SENT / RECEIVED / SELF। */
  direction: string;
  amountMinor: string;
  currency: string;
  /** दूसरी तरफ़ (masked), Add Money में null। */
  counterparty: string | null;
  note: string | null;
  createdAt: string;
}

interface MyRow {
  id: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  note: string | null;
  created_at: Date;
  cursor_time: string;
  from_user: string | null;
  from_number: string | null;
  from_name: string | null;
  to_user: string;
  to_number: string;
  to_name: string;
}

/**
 * Transactions पढ़ना: customer (सिर्फ अपने) और admin (सब)।
 * पैसा यहाँ नहीं हिलता — reversal TransfersService में है।
 */
@Injectable()
export class TransactionsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ledgerQuery: LedgerQueryService,
  ) {}

  /** मेरी history: जिनमें मेरा कोई account भेजने या पाने वाला है। नई पहले। */
  async listMine(
    userId: string,
    query: MyTransactionsQueryDto,
  ): Promise<{ items: MyTransactionItem[]; nextCursor: string | null }> {
    let limit = 20;
    if (query.limit !== undefined) {
      limit = query.limit;
    }
    const params: unknown[] = [userId];
    const conditions: string[] = ['(fa.user_id = $1 OR ta.user_id = $1)'];
    if (query.accountId !== undefined) {
      // किसी और का account → सिर्फ खाली list (कुछ leak नहीं) — पहले ownership जाँचो
      const owned: { id: string }[] = await this.dataSource.query(
        `SELECT id FROM accounts WHERE id = $1 AND user_id = $2`,
        [query.accountId, userId],
      );
      if (owned.length === 0) {
        throw new NotFoundException('Account not found');
      }
      params.push(query.accountId);
      conditions.push(`(t.from_account_id = $${params.length} OR t.to_account_id = $${params.length})`);
    }
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time);
      const timeIndex = params.length;
      params.push(decoded.id);
      conditions.push(`(t.created_at, t.id) < ($${timeIndex}::timestamptz, $${params.length}::uuid)`);
    }
    params.push(limit + 1);
    const rows: MyRow[] = await this.dataSource.query(
      `SELECT t.id, t.type, t.status, t.amount::text AS amount, t.currency, t.note, t.created_at,
              to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
              fa.user_id AS from_user, fa.account_number AS from_number, fu.full_name AS from_name,
              ta.user_id AS to_user, ta.account_number AS to_number, tu.full_name AS to_name
         FROM transactions t
         LEFT JOIN accounts fa ON fa.id = t.from_account_id
         LEFT JOIN users fu ON fu.id = fa.user_id
         JOIN accounts ta ON ta.id = t.to_account_id
         JOIN users tu ON tu.id = ta.user_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY t.created_at DESC, t.id DESC
        LIMIT $${params.length}`,
      params,
    );
    const items: MyTransactionItem[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      items.push(toMyItem(rows[index], userId));
    }
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      nextCursor = encodeCursor(rows[limit - 1].cursor_time, rows[limit - 1].id);
    }
    return { items: items, nextCursor: nextCursor };
  }

  /** Admin: सारे transactions, filters के साथ। */
  async listAll(
    query: AdminTransactionsQueryDto,
  ): Promise<{ items: AdminTransactionView[]; nextCursor: string | null }> {
    let limit = 50;
    if (query.limit !== undefined) {
      limit = query.limit;
    }
    const params: unknown[] = [];
    const conditions: string[] = ['true'];
    if (query.type !== undefined) {
      params.push(query.type);
      conditions.push(`t.type = $${params.length}`);
    }
    if (query.status !== undefined) {
      params.push(query.status);
      conditions.push(`t.status = $${params.length}`);
    }
    if (query.accountId !== undefined) {
      params.push(query.accountId);
      conditions.push(`(t.from_account_id = $${params.length} OR t.to_account_id = $${params.length})`);
    }
    if (query.userId !== undefined) {
      params.push(query.userId);
      conditions.push(`(fa.user_id = $${params.length} OR ta.user_id = $${params.length})`);
    }
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time);
      const timeIndex = params.length;
      params.push(decoded.id);
      conditions.push(`(t.created_at, t.id) < ($${timeIndex}::timestamptz, $${params.length}::uuid)`);
    }
    params.push(limit + 1);
    const rows: AdminTransactionRow[] = await this.dataSource.query(
      `${ADMIN_TRANSACTION_SELECT}
        WHERE ${conditions.join(' AND ')}
        ORDER BY t.created_at DESC, t.id DESC
        LIMIT $${params.length}`,
      params,
    );
    const items: AdminTransactionView[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      items.push(toAdminTransaction(rows[index]));
    }
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      nextCursor = encodeCursor(rows[limit - 1].cursor_time, rows[limit - 1].id);
    }
    return { items: items, nextCursor: nextCursor };
  }

  /** Admin: एक transaction + उसका journal (कौन सा पैसा किस ledger account में गया)। */
  async getForAdmin(id: string): Promise<AdminTransactionView & { journal: JournalView }> {
    const transaction = await loadAdminTransaction(this.dataSource.manager, id);
    if (transaction === null) {
      throw new NotFoundException('Transaction not found');
    }
    const journal = await this.ledgerQuery.getJournal(transaction.journalEntryId);
    return { ...transaction, journal: journal };
  }
}

/** Row → मेरे नज़रिए वाली line। */
export function toMyItem(row: MyRow, userId: string): MyTransactionItem {
  const isSender = row.from_user === userId;
  const isReceiver = row.to_user === userId;
  let direction = 'RECEIVED';
  let counterparty: string | null = null;
  if (row.type === 'DEPOSIT') {
    direction = 'DEPOSIT';
  } else if (isSender && isReceiver) {
    direction = 'SELF';
  } else if (isSender) {
    direction = 'SENT';
    counterparty = maskHolderName(row.to_name) + ' · ' + maskAccountNumber(row.to_number);
  } else if (row.from_name !== null && row.from_number !== null) {
    counterparty = maskHolderName(row.from_name) + ' · ' + maskAccountNumber(row.from_number);
  }
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    direction: direction,
    amountMinor: row.amount,
    currency: row.currency,
    counterparty: counterparty,
    note: row.note,
    createdAt: new Date(row.created_at).toISOString(),
  };
}
