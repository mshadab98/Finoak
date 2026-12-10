import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { maskAccountNumber } from '../accounts/account-rules.js';
import { maskHolderName } from '../beneficiaries/beneficiaries.service.js';
import type { StatementQueryDto } from './dto/statements.dto.js';

/** Statement की एक line — मेरे account के नज़रिए से। */
export interface StatementLine {
  entryId: string;
  transactionId: string;
  postedAt: string;
  type: string;
  /** CREDIT = पैसा आया, DEBIT = पैसा गया। */
  direction: string;
  amountMinor: string;
  balanceAfterMinor: string;
  description: string;
  counterparty: string | null;
  note: string | null;
}

export interface Statement {
  accountId: string;
  accountNumberMasked: string;
  currency: string;
  currentBalanceMinor: string;
  lines: StatementLine[];
  nextCursor: string | null;
}

interface LineRow {
  id: string;
  direction: string;
  amount: string;
  balance_after: string;
  created_at: Date;
  cursor_time: string;
  transaction_id: string;
  type: string;
  note: string | null;
  from_account_id: string | null;
  to_account_id: string;
  from_number: string | null;
  from_name: string | null;
  to_number: string;
  to_name: string;
}

/**
 * Bank statement: ledger_entries से (पैसे का असली स्रोत), नई lines पहले।
 * Cursor paging (OFFSET नहीं): (created_at, id) से आगे।
 */
@Injectable()
export class StatementsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async statement(userId: string, accountId: string, query: StatementQueryDto): Promise<Statement> {
    // Ownership: किसी और का account = 404
    const accounts: {
      account_number: string;
      currency: string;
      ledger_account_id: string;
      balance: string;
    }[] = await this.dataSource.query(
      `SELECT a.account_number, a.currency, a.ledger_account_id, l.balance::text AS balance
         FROM accounts a JOIN ledger_accounts l ON l.id = a.ledger_account_id
        WHERE a.id = $1 AND a.user_id = $2`,
      [accountId, userId],
    );
    if (accounts.length === 0) {
      throw new NotFoundException('Account not found');
    }
    const account = accounts[0];

    let limit = 30;
    if (query.limit !== undefined) {
      limit = query.limit;
    }
    if (query.from !== undefined && query.to !== undefined && query.from > query.to) {
      throw new BadRequestException('from must be on or before to');
    }

    const conditions: string[] = ['e.ledger_account_id = $1'];
    const params: unknown[] = [account.ledger_account_id];
    if (query.from !== undefined) {
      params.push(query.from);
      conditions.push(`e.created_at >= ($${params.length}::date)::timestamp AT TIME ZONE 'Asia/Kolkata'`);
    }
    if (query.to !== undefined) {
      params.push(query.to);
      conditions.push(
        `e.created_at < ($${params.length}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'`,
      );
    }
    if (query.cursor !== undefined) {
      const decoded = decodeCursor(query.cursor);
      params.push(decoded.time);
      const timeIndex = params.length;
      params.push(decoded.id);
      const idIndex = params.length;
      conditions.push(`(e.created_at, e.id) < ($${timeIndex}::timestamptz, $${idIndex}::uuid)`);
    }
    params.push(limit + 1);
    const limitIndex = params.length;

    const rows: LineRow[] = await this.dataSource.query(
      `SELECT e.id, e.direction, e.amount::text AS amount, e.balance_after::text AS balance_after,
              e.created_at, to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
              t.id AS transaction_id, t.type, t.note, t.from_account_id, t.to_account_id,
              fa.account_number AS from_number, fu.full_name AS from_name,
              ta.account_number AS to_number, tu.full_name AS to_name
         FROM ledger_entries e
         JOIN transactions t ON t.journal_entry_id = e.journal_entry_id
         LEFT JOIN accounts fa ON fa.id = t.from_account_id
         LEFT JOIN users fu ON fu.id = fa.user_id
         JOIN accounts ta ON ta.id = t.to_account_id
         JOIN users tu ON tu.id = ta.user_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT $${limitIndex}`,
      params,
    );

    let nextCursor: string | null = null;
    if (rows.length > limit) {
      const last = rows[limit - 1];
      nextCursor = encodeCursor(last.cursor_time, last.id);
    }

    const lines: StatementLine[] = [];
    for (let index = 0; index < rows.length && index < limit; index++) {
      lines.push(toLine(rows[index], accountId));
    }

    return {
      accountId: accountId,
      accountNumberMasked: maskAccountNumber(account.account_number),
      currency: account.currency,
      currentBalanceMinor: account.balance,
      lines: lines,
      nextCursor: nextCursor,
    };
  }
}

/** Ledger line → statement line (customer account LIABILITY है: CREDIT = पैसा आया)। */
function toLine(row: LineRow, accountId: string): StatementLine {
  let description = 'Transfer';
  let counterparty: string | null = null;
  if (row.type === 'DEPOSIT') {
    description = 'Added money (virtual)';
  } else if (row.from_account_id === accountId) {
    description = 'Sent';
    counterparty = maskHolderName(row.to_name) + ' · ' + maskAccountNumber(row.to_number);
  } else {
    description = 'Received';
    if (row.from_name !== null && row.from_number !== null) {
      counterparty = maskHolderName(row.from_name) + ' · ' + maskAccountNumber(row.from_number);
    }
  }
  return {
    entryId: row.id,
    transactionId: row.transaction_id,
    postedAt: new Date(row.created_at).toISOString(),
    type: row.type,
    direction: row.direction,
    amountMinor: row.amount,
    balanceAfterMinor: row.balance_after,
    description: description,
    counterparty: counterparty,
    note: row.note,
  };
}

/** Cursor = base64url("time|id")। */
export function encodeCursor(time: string, id: string): string {
  return Buffer.from(time + '|' + id, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): { time: string; id: string } {
  const text = Buffer.from(cursor, 'base64url').toString('utf8');
  const parts = text.split('|');
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  if (parts.length !== 2 || Number.isNaN(Date.parse(parts[0])) || !uuidPattern.test(parts[1])) {
    throw new BadRequestException('Invalid cursor');
  }
  return { time: parts[0], id: parts[1] };
}
