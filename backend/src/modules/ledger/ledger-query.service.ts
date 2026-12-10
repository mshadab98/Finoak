import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { decodeCursor, encodeCursor } from '../../common/utils/cursor.js';
import type { ListLedgerAccountsQueryDto, PageQueryDto } from './dto/ledger.dto.js';

/** Admin को दिखने वाला ledger account। Balance paise में string (Rule 03)। */
export interface LedgerAccountView {
  id: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  balanceMinor: string;
  isCustomerAccount: boolean;
  updatedAt: string;
}

export interface LedgerEntryView {
  id: string;
  journalEntryId: string;
  journalType: string;
  direction: string;
  amountMinor: string;
  balanceAfterMinor: string;
  createdAt: string;
}

export interface JournalView {
  id: string;
  type: string;
  referenceType: string;
  referenceId: string;
  description: string;
  createdBy: string | null;
  createdAt: string;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  lines: {
    ledgerAccountId: string;
    ledgerAccountCode: string;
    ledgerAccountType: string;
    direction: string;
    amountMinor: string;
    balanceAfterMinor: string;
  }[];
  totalDebitMinor: string;
  totalCreditMinor: string;
}

/** Trial balance: हर type के कुल debit/credit और balance। */
export interface TrialBalance {
  currency: string;
  rows: { type: string; debitMinor: string; creditMinor: string; balanceMinor: string }[];
  totalDebitMinor: string;
  totalCreditMinor: string;
  /** Assets + Expenses − (Liabilities + Equity + Revenue) — हमेशा 0 होना चाहिए। */
  equationDifferenceMinor: string;
  balanced: boolean;
  generatedAt: string;
}

interface LedgerAccountRow {
  id: string;
  code: string;
  name: string;
  type: string;
  currency: string;
  balance: string;
  is_customer_account: boolean;
  updated_at: Date;
  cursor_time: string;
}

/**
 * Ledger पढ़ना (सिर्फ SELECT) — admin के लिए।
 * पैसा सिर्फ LedgerService.post() से बदलता है; यहाँ कुछ नहीं लिखा जाता।
 */
@Injectable()
export class LedgerQueryService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listAccounts(
    query: ListLedgerAccountsQueryDto,
  ): Promise<{ items: LedgerAccountView[]; nextCursor: string | null }> {
    const limit = pageLimit(query.limit);
    const conditions: string[] = ['true'];
    const params: unknown[] = [];
    if (query.type !== undefined) {
      params.push(query.type);
      conditions.push(`type = $${params.length}`);
    }
    if (query.customer !== undefined) {
      params.push(query.customer === 'true');
      conditions.push(`is_customer_account = $${params.length}`);
    }
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time);
      const timeIndex = params.length;
      params.push(decoded.id);
      conditions.push(`(created_at, id) > ($${timeIndex}::timestamptz, $${params.length}::uuid)`);
    }
    params.push(limit + 1);
    const rows: LedgerAccountRow[] = await this.dataSource.query(
      `SELECT id, code, name, type, currency, balance::text AS balance, is_customer_account, updated_at,
              to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time
         FROM ledger_accounts
        WHERE ${conditions.join(' AND ')}
        ORDER BY created_at, id
        LIMIT $${params.length}`,
      params,
    );
    const items: LedgerAccountView[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      items.push(toAccountView(rows[index]));
    }
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      nextCursor = encodeCursor(rows[limit - 1].cursor_time, rows[limit - 1].id);
    }
    return { items: items, nextCursor: nextCursor };
  }

  async getAccount(id: string): Promise<LedgerAccountView> {
    const rows: LedgerAccountRow[] = await this.dataSource.query(
      `SELECT id, code, name, type, currency, balance::text AS balance, is_customer_account, updated_at,
              '' AS cursor_time
         FROM ledger_accounts WHERE id = $1`,
      [id],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Ledger account not found');
    }
    return toAccountView(rows[0]);
  }

  /** एक ledger account की entries, नई पहले। */
  async listEntries(
    ledgerAccountId: string,
    query: PageQueryDto,
  ): Promise<{ account: LedgerAccountView; items: LedgerEntryView[]; nextCursor: string | null }> {
    const account = await this.getAccount(ledgerAccountId);
    const limit = pageLimit(query.limit);
    const params: unknown[] = [ledgerAccountId];
    let cursorCondition = '';
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time, decoded.id);
      cursorCondition = `AND (e.created_at, e.id) < ($2::timestamptz, $3::uuid)`;
    }
    params.push(limit + 1);
    const rows: {
      id: string;
      journal_entry_id: string;
      journal_type: string;
      direction: string;
      amount: string;
      balance_after: string;
      created_at: Date;
      cursor_time: string;
    }[] = await this.dataSource.query(
      `SELECT e.id, e.journal_entry_id, j.type AS journal_type, e.direction, e.amount::text AS amount,
              e.balance_after::text AS balance_after, e.created_at,
              to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time
         FROM ledger_entries e JOIN journal_entries j ON j.id = e.journal_entry_id
        WHERE e.ledger_account_id = $1 ${cursorCondition}
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT $${params.length}`,
      params,
    );
    const items: LedgerEntryView[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      const row = rows[index];
      items.push({
        id: row.id,
        journalEntryId: row.journal_entry_id,
        journalType: row.journal_type,
        direction: row.direction,
        amountMinor: row.amount,
        balanceAfterMinor: row.balance_after,
        createdAt: new Date(row.created_at).toISOString(),
      });
    }
    let nextCursor: string | null = null;
    if (rows.length > limit) {
      nextCursor = encodeCursor(rows[limit - 1].cursor_time, rows[limit - 1].id);
    }
    return { account: account, items: items, nextCursor: nextCursor };
  }

  /** एक journal और उसकी सारी lines (Visual Money Flow की नींव)। */
  async getJournal(id: string): Promise<JournalView> {
    const journals: {
      id: string;
      type: string;
      reference_type: string;
      reference_id: string;
      description: string;
      created_by: string | null;
      created_at: Date;
      reverses_entry_id: string | null;
      reversed_by: string | null;
    }[] = await this.dataSource.query(
      `SELECT j.id, j.type, j.reference_type, j.reference_id, j.description, j.created_by, j.created_at,
              j.reverses_entry_id,
              (SELECT r.id FROM journal_entries r WHERE r.reverses_entry_id = j.id) AS reversed_by
         FROM journal_entries j WHERE j.id = $1`,
      [id],
    );
    if (journals.length === 0) {
      throw new NotFoundException('Journal not found');
    }
    const journal = journals[0];
    const lines: {
      ledger_account_id: string;
      code: string;
      type: string;
      direction: string;
      amount: string;
      balance_after: string;
    }[] = await this.dataSource.query(
      `SELECT e.ledger_account_id, l.code, l.type, e.direction, e.amount::text AS amount,
              e.balance_after::text AS balance_after
         FROM ledger_entries e JOIN ledger_accounts l ON l.id = e.ledger_account_id
        WHERE e.journal_entry_id = $1
        ORDER BY e.direction DESC, e.id`,
      [id],
    );
    let totalDebit = 0n;
    let totalCredit = 0n;
    const lineViews: JournalView['lines'] = [];
    for (const line of lines) {
      if (line.direction === 'DEBIT') {
        totalDebit = totalDebit + BigInt(line.amount);
      } else {
        totalCredit = totalCredit + BigInt(line.amount);
      }
      lineViews.push({
        ledgerAccountId: line.ledger_account_id,
        ledgerAccountCode: line.code,
        ledgerAccountType: line.type,
        direction: line.direction,
        amountMinor: line.amount,
        balanceAfterMinor: line.balance_after,
      });
    }
    return {
      id: journal.id,
      type: journal.type,
      referenceType: journal.reference_type,
      referenceId: journal.reference_id,
      description: journal.description,
      createdBy: journal.created_by,
      createdAt: new Date(journal.created_at).toISOString(),
      reversesEntryId: journal.reverses_entry_id,
      reversedByEntryId: journal.reversed_by,
      lines: lineViews,
      totalDebitMinor: totalDebit.toString(),
      totalCreditMinor: totalCredit.toString(),
    };
  }

  /**
   * Trial balance — ledger_entries से (cached balance से नहीं), हर currency के लिए अलग।
   * REPEATABLE READ: सारी गिनती एक ही snapshot से, ताकि बीच में आया transfer गड़बड़ न करे।
   */
  async trialBalance(): Promise<TrialBalance[]> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const rows: { currency: string; type: string; debit: string; credit: string }[] = await manager.query(
        `SELECT l.currency, l.type,
                coalesce(sum(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0)::text AS debit,
                coalesce(sum(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0)::text AS credit
           FROM ledger_accounts l LEFT JOIN ledger_entries e ON e.ledger_account_id = l.id
          GROUP BY l.currency, l.type
          ORDER BY l.currency, l.type`,
      );
      return buildTrialBalances(rows, new Date().toISOString());
    });
  }
}

/** SQL की rows से हर currency का trial balance (pure function — unit test होता है)। */
export function buildTrialBalances(
  rows: { currency: string; type: string; debit: string; credit: string }[],
  generatedAt: string,
): TrialBalance[] {
  const result: TrialBalance[] = [];
  const byCurrency = new Map<string, TrialBalance>();
  const totals = new Map<string, { debit: bigint; credit: bigint; equation: bigint }>();
  for (const row of rows) {
    let balance = byCurrency.get(row.currency);
    if (balance === undefined) {
      balance = {
        currency: row.currency,
        rows: [],
        totalDebitMinor: '0',
        totalCreditMinor: '0',
        equationDifferenceMinor: '0',
        balanced: true,
        generatedAt: generatedAt,
      };
      byCurrency.set(row.currency, balance);
      totals.set(row.currency, { debit: 0n, credit: 0n, equation: 0n });
      result.push(balance);
    }
    const debit = BigInt(row.debit);
    const credit = BigInt(row.credit);
    // ASSET/EXPENSE का normal side DEBIT; बाकी का CREDIT
    let typeBalance = credit - debit;
    if (row.type === 'ASSET' || row.type === 'EXPENSE') {
      typeBalance = debit - credit;
    }
    balance.rows.push({
      type: row.type,
      debitMinor: debit.toString(),
      creditMinor: credit.toString(),
      balanceMinor: typeBalance.toString(),
    });
    const total = totals.get(row.currency);
    if (total !== undefined) {
      total.debit = total.debit + debit;
      total.credit = total.credit + credit;
      total.equation = total.equation + (debit - credit);
    }
  }
  for (const balance of result) {
    const total = totals.get(balance.currency);
    if (total === undefined) {
      continue;
    }
    balance.totalDebitMinor = total.debit.toString();
    balance.totalCreditMinor = total.credit.toString();
    balance.equationDifferenceMinor = total.equation.toString();
    balance.balanced = total.debit === total.credit && total.equation === 0n;
  }
  return result;
}

function toAccountView(row: LedgerAccountRow): LedgerAccountView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type,
    currency: row.currency,
    balanceMinor: row.balance,
    isCustomerAccount: row.is_customer_account,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function pageLimit(limit: number | undefined): number {
  if (limit === undefined) {
    return 50;
  }
  return limit;
}
