import { checkBalanced } from './ledger.service.js';

describe('checkBalanced (Rule 05)', () => {
  it('debit = credit हो तो ठीक', () => {
    expect(() =>
      checkBalanced([
        { ledgerAccountId: 'a', direction: 'DEBIT', amount: 500n },
        { ledgerAccountId: 'b', direction: 'CREDIT', amount: 300n },
        { ledgerAccountId: 'c', direction: 'CREDIT', amount: 200n },
      ]),
    ).not.toThrow();
  });

  it('बराबर न हो तो रुकता है', () => {
    expect(() =>
      checkBalanced([
        { ledgerAccountId: 'a', direction: 'DEBIT', amount: 500n },
        { ledgerAccountId: 'b', direction: 'CREDIT', amount: 499n },
      ]),
    ).toThrow(/not balanced/);
  });

  it('एक line या 0/minus amount नहीं चलता', () => {
    expect(() =>
      checkBalanced([{ ledgerAccountId: 'a', direction: 'DEBIT', amount: 1n }]),
    ).toThrow(/two lines/);
    expect(() =>
      checkBalanced([
        { ledgerAccountId: 'a', direction: 'DEBIT', amount: 0n },
        { ledgerAccountId: 'b', direction: 'CREDIT', amount: 0n },
      ]),
    ).toThrow(/positive/);
    expect(() =>
      checkBalanced([
        { ledgerAccountId: 'a', direction: 'DEBIT', amount: -5n },
        { ledgerAccountId: 'b', direction: 'CREDIT', amount: -5n },
      ]),
    ).toThrow(/positive/);
  });

  it('बहुत बड़ी रकम भी सही (BigInt, float नहीं)', () => {
    expect(() =>
      checkBalanced([
        { ledgerAccountId: 'a', direction: 'DEBIT', amount: 9007199254740993n },
        { ledgerAccountId: 'b', direction: 'CREDIT', amount: 9007199254740993n },
      ]),
    ).not.toThrow();
  });
});
