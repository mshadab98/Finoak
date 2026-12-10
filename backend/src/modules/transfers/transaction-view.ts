import type { EntityManager } from 'typeorm';
import { maskAccountNumber } from '../accounts/account-rules.js';
import { maskHolderName } from '../beneficiaries/beneficiaries.service.js';

/** Admin को दिखने वाला transaction। Account numbers masked (Rule 12), amounts string (Rule 03)। */
export interface AdminTransactionView {
  id: string;
  type: string;
  status: string;
  amountMinor: string;
  currency: string;
  from: AdminParty | null;
  to: AdminParty;
  journalEntryId: string;
  initiatedBy: string;
  note: string | null;
  reversesTransactionId: string | null;
  reversedByTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminParty {
  accountId: string;
  userId: string;
  accountNumberMasked: string;
  holderName: string;
  accountType: string;
}

export interface AdminTransactionRow {
  id: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  journal_entry_id: string;
  initiated_by: string;
  note: string | null;
  reverses_transaction_id: string | null;
  reversed_by: string | null;
  created_at: Date;
  updated_at: Date;
  cursor_time: string;
  from_account_id: string | null;
  from_user: string | null;
  from_number: string | null;
  from_type: string | null;
  from_name: string | null;
  to_account_id: string;
  to_user: string;
  to_number: string;
  to_type: string;
  to_name: string;
}

/** Admin list और detail दोनों यही SELECT इस्तेमाल करते हैं। */
export const ADMIN_TRANSACTION_SELECT = `
  SELECT t.id, t.type, t.status, t.amount::text AS amount, t.currency, t.journal_entry_id,
         t.initiated_by, t.note, t.reverses_transaction_id,
         (SELECT r.id FROM transactions r WHERE r.reverses_transaction_id = t.id) AS reversed_by,
         t.created_at, t.updated_at,
         to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time,
         t.from_account_id, fa.user_id AS from_user, fa.account_number AS from_number,
         fa.type AS from_type, fu.full_name AS from_name,
         t.to_account_id, ta.user_id AS to_user, ta.account_number AS to_number,
         ta.type AS to_type, tu.full_name AS to_name
    FROM transactions t
    LEFT JOIN accounts fa ON fa.id = t.from_account_id
    LEFT JOIN users fu ON fu.id = fa.user_id
    JOIN accounts ta ON ta.id = t.to_account_id
    JOIN users tu ON tu.id = ta.user_id`;

/** एक transaction (admin) — न मिले तो null। */
export async function loadAdminTransaction(
  manager: EntityManager,
  transactionId: string,
): Promise<AdminTransactionView | null> {
  const rows: AdminTransactionRow[] = await manager.query(
    `${ADMIN_TRANSACTION_SELECT} WHERE t.id = $1`,
    [transactionId],
  );
  if (rows.length === 0) {
    return null;
  }
  return toAdminTransaction(rows[0]);
}

export function toAdminTransaction(row: AdminTransactionRow): AdminTransactionView {
  let from: AdminParty | null = null;
  if (
    row.from_account_id !== null &&
    row.from_user !== null &&
    row.from_number !== null &&
    row.from_type !== null &&
    row.from_name !== null
  ) {
    from = {
      accountId: row.from_account_id,
      userId: row.from_user,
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
      accountId: row.to_account_id,
      userId: row.to_user,
      accountNumberMasked: maskAccountNumber(row.to_number),
      holderName: maskHolderName(row.to_name),
      accountType: row.to_type,
    },
    journalEntryId: row.journal_entry_id,
    initiatedBy: row.initiated_by,
    note: row.note,
    reversesTransactionId: row.reverses_transaction_id,
    reversedByTransactionId: row.reversed_by,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}
