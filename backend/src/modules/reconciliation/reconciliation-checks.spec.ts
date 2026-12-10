import { differenceOf, RECONCILIATION_CHECKS, toFinding } from './reconciliation-checks.js';

describe('reconciliation checks', () => {
  it('has a unique code for every check, including the required health checks', () => {
    const codes = RECONCILIATION_CHECKS.map((check) => check.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(
      expect.arrayContaining([
        'BALANCE_MATCHES_ENTRIES',
        'NO_NEGATIVE_CUSTOMER_BALANCE',
        'JOURNAL_BALANCED',
        'SYSTEM_TOTAL_BALANCED',
        'TRANSACTION_MATCHES_JOURNAL',
      ]),
    );
  });

  it('checks are read-only SQL', () => {
    for (const check of RECONCILIATION_CHECKS) {
      expect(check.sql.trim().toUpperCase().startsWith('SELECT')).toBe(true);
      expect(check.sql).not.toMatch(/\b(UPDATE|DELETE|INSERT|TRUNCATE)\b/i);
    }
  });

  it('maps a row to a finding and computes difference with BigInt', () => {
    const check = RECONCILIATION_CHECKS[0];
    const finding = toFinding(check, {
      ledger_account_id: 'abc',
      expected: '9007199254740993',
      actual: '9007199254740995',
    });
    expect(finding.ledgerAccountId).toBe('abc');
    expect(finding.referenceId).toBeNull();
    expect(differenceOf(finding)).toBe('2');
  });

  it('negative difference when money is missing', () => {
    const check = RECONCILIATION_CHECKS.find((item) => item.code === 'JOURNAL_BALANCED');
    if (check === undefined) {
      throw new Error('missing check');
    }
    const finding = toFinding(check, { reference_id: 'j1', expected: '1000', actual: '900' });
    expect(finding.referenceId).toBe('j1');
    expect(finding.ledgerAccountId).toBeNull();
    expect(differenceOf(finding)).toBe('-100');
  });
});
