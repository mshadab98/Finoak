/**
 * Reconciliation के checks — हर check SQL में चलता है और सिर्फ गड़बड़ rows लौटाता है।
 * हर row: expected (क्या होना चाहिए) और actual (क्या है)। पैसा BIGINT text में (Rule 03)।
 */
export interface CheckFinding {
  checkCode: string;
  ledgerAccountId: string | null;
  referenceId: string | null;
  expected: string;
  actual: string;
}

export interface CheckDefinition {
  code: string;
  description: string;
  sql: string;
  /** Row का कौन सा column ledger account / reference है। */
  ledgerColumn: string | null;
  referenceColumn: string | null;
}

export const RECONCILIATION_CHECKS: CheckDefinition[] = [
  {
    // हर ledger account का cached balance = उसकी सारी entries का जोड़
    code: 'BALANCE_MATCHES_ENTRIES',
    description: 'Cached balance equals the sum of ledger entries',
    sql: `SELECT l.id AS ledger_account_id, l.balance::text AS actual,
                 coalesce(sum(CASE WHEN (l.type IN ('ASSET', 'EXPENSE')) = (e.direction = 'DEBIT')
                                   THEN e.amount ELSE -e.amount END), 0)::text AS expected
            FROM ledger_accounts l LEFT JOIN ledger_entries e ON e.ledger_account_id = l.id
           GROUP BY l.id
          HAVING l.balance <> coalesce(sum(CASE WHEN (l.type IN ('ASSET', 'EXPENSE')) = (e.direction = 'DEBIT')
                                                THEN e.amount ELSE -e.amount END), 0)`,
    ledgerColumn: 'ledger_account_id',
    referenceColumn: null,
  },
  {
    // Customer का balance कभी minus नहीं
    code: 'NO_NEGATIVE_CUSTOMER_BALANCE',
    description: 'No customer balance is negative',
    sql: `SELECT id AS ledger_account_id, '0' AS expected, balance::text AS actual
            FROM ledger_accounts WHERE is_customer_account AND balance < 0`,
    ledgerColumn: 'ledger_account_id',
    referenceColumn: null,
  },
  {
    // हर journal: debit = credit और कम से कम 2 lines (Rule 05)
    code: 'JOURNAL_BALANCED',
    description: 'Every journal has debits equal to credits',
    sql: `SELECT j.id AS reference_id,
                 coalesce(sum(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0)::text AS expected,
                 coalesce(sum(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0)::text AS actual
            FROM journal_entries j LEFT JOIN ledger_entries e ON e.journal_entry_id = j.id
           GROUP BY j.id
          HAVING count(e.id) < 2
              OR coalesce(sum(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0)
              <> coalesce(sum(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0)`,
    ledgerColumn: null,
    referenceColumn: 'reference_id',
  },
  {
    // System का कुल पैसा: Assets + Expenses = Liabilities + Equity + Revenue (हर currency में)
    code: 'SYSTEM_TOTAL_BALANCED',
    description: 'Total money in the system is unchanged (accounting equation holds)',
    sql: `SELECT '0' AS expected,
                 sum(CASE WHEN type IN ('ASSET', 'EXPENSE') THEN balance ELSE -balance END)::text AS actual
            FROM ledger_accounts
           GROUP BY currency
          HAVING sum(CASE WHEN type IN ('ASSET', 'EXPENSE') THEN balance ELSE -balance END) <> 0`,
    ledgerColumn: null,
    referenceColumn: null,
  },
  {
    // हर पूरे transaction का journal उतनी ही रकम का है
    code: 'TRANSACTION_MATCHES_JOURNAL',
    description: 'Each completed transaction matches its journal amount',
    sql: `SELECT t.id AS reference_id, t.amount::text AS expected,
                 coalesce(sum(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0)::text AS actual
            FROM transactions t LEFT JOIN ledger_entries e ON e.journal_entry_id = t.journal_entry_id
           WHERE t.status IN ('COMPLETED', 'REVERSED')
           GROUP BY t.id
          HAVING t.amount <> coalesce(sum(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0)`,
    ledgerColumn: null,
    referenceColumn: 'reference_id',
  },
  {
    // Settlement की रकम = उसकी items का जोड़ (payments − refunds)
    code: 'SETTLEMENT_MATCHES_ITEMS',
    description: 'Settlement totals match their settled items',
    sql: `SELECT s.id AS reference_id, (s.gross - s.refunds)::text AS expected,
                 coalesce(sum(CASE WHEN i.direction = 'CREDIT' THEN i.amount ELSE -i.amount END), 0)::text AS actual
            FROM settlements s LEFT JOIN settlement_items i ON i.settlement_id = s.id
           GROUP BY s.id
          HAVING s.gross - s.refunds
              <> coalesce(sum(CASE WHEN i.direction = 'CREDIT' THEN i.amount ELSE -i.amount END), 0)`,
    ledgerColumn: null,
    referenceColumn: 'reference_id',
  },
  {
    // Settlement का journal: pending से (gross − refunds) निकला, net + fees गया
    code: 'SETTLEMENT_MATCHES_JOURNAL',
    description: 'Settlement totals match their journal',
    sql: `SELECT s.id AS reference_id, (s.net + s.fees)::text AS expected,
                 coalesce(sum(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0)::text AS actual
            FROM settlements s LEFT JOIN ledger_entries e ON e.journal_entry_id = s.journal_entry_id
           GROUP BY s.id
          HAVING s.net + s.fees <> coalesce(sum(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0)`,
    ledgerColumn: null,
    referenceColumn: 'reference_id',
  },
];

/** SQL row → finding। */
export function toFinding(check: CheckDefinition, row: Record<string, unknown>): CheckFinding {
  let ledgerAccountId: string | null = null;
  if (check.ledgerColumn !== null) {
    ledgerAccountId = String(row[check.ledgerColumn]);
  }
  let referenceId: string | null = null;
  if (check.referenceColumn !== null) {
    referenceId = String(row[check.referenceColumn]);
  }
  return {
    checkCode: check.code,
    ledgerAccountId: ledgerAccountId,
    referenceId: referenceId,
    expected: String(row.expected),
    actual: String(row.actual),
  };
}

/** फ़र्क = actual − expected (BigInt, float कभी नहीं)। */
export function differenceOf(finding: CheckFinding): string {
  return (BigInt(finding.actual) - BigInt(finding.expected)).toString();
}
