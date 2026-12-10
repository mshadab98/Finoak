import type { EntityManager } from 'typeorm';
import { checkBalanced, LedgerService } from './ledger.service.js';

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

describe('LedgerService.post (reversal guard)', () => {
  it('REVERSAL journal बिना reversesEntryId के नहीं बनता — DB तक कुछ नहीं जाता', async () => {
    const queries: string[] = [];
    const manager = {
      query: async (sql: string) => {
        queries.push(sql);
        return [];
      },
    } as unknown as EntityManager;
    await expect(
      new LedgerService().post(manager, {
        type: 'REVERSAL',
        referenceType: 'transaction',
        referenceId: '00000000-0000-0000-0000-000000000001',
        description: 'x',
        createdBy: 'u',
        currency: 'INR',
        lines: [
          { ledgerAccountId: 'a', direction: 'DEBIT', amount: 100n },
          { ledgerAccountId: 'b', direction: 'CREDIT', amount: 100n },
        ],
      }),
    ).rejects.toThrow('must name the journal');
    expect(queries).toHaveLength(0);
  });
});
