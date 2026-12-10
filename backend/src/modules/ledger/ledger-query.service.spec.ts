import { buildTrialBalances } from './ledger-query.service.js';

describe('buildTrialBalances', () => {
  it('balanced books: debit = credit and equation difference 0', () => {
    const result = buildTrialBalances(
      [
        { currency: 'INR', type: 'ASSET', debit: '100000', credit: '20000' },
        { currency: 'INR', type: 'LIABILITY', debit: '20000', credit: '100000' },
      ],
      '2026-12-10T00:00:00.000Z',
    );
    expect(result).toHaveLength(1);
    expect(result[0].totalDebitMinor).toBe('120000');
    expect(result[0].totalCreditMinor).toBe('120000');
    expect(result[0].equationDifferenceMinor).toBe('0');
    expect(result[0].balanced).toBe(true);
    // ASSET का balance debit − credit, LIABILITY का credit − debit
    expect(result[0].rows[0].balanceMinor).toBe('80000');
    expect(result[0].rows[1].balanceMinor).toBe('80000');
  });

  it('unbalanced books are flagged', () => {
    const result = buildTrialBalances(
      [
        { currency: 'INR', type: 'ASSET', debit: '500', credit: '0' },
        { currency: 'INR', type: 'LIABILITY', debit: '0', credit: '499' },
      ],
      'now',
    );
    expect(result[0].balanced).toBe(false);
    expect(result[0].equationDifferenceMinor).toBe('1');
  });

  it('keeps currencies separate and handles amounts above 2^53 exactly', () => {
    const huge = '9007199254740993'; // 2^53 + 1 — number में गलत हो जाता
    const result = buildTrialBalances(
      [
        { currency: 'INR', type: 'ASSET', debit: huge, credit: '0' },
        { currency: 'INR', type: 'LIABILITY', debit: '0', credit: huge },
        { currency: 'USD', type: 'ASSET', debit: '1', credit: '0' },
      ],
      'now',
    );
    expect(result).toHaveLength(2);
    expect(result[0].totalDebitMinor).toBe(huge);
    expect(result[0].balanced).toBe(true);
    expect(result[1].currency).toBe('USD');
    expect(result[1].balanced).toBe(false);
  });
});
