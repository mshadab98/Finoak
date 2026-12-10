import { computeSettlement, type PendingEntry } from './settlement-math.js';

const credit = (amount: bigint): PendingEntry => ({ id: 'c', direction: 'CREDIT', amount: amount });
const debit = (amount: bigint): PendingEntry => ({ id: 'd', direction: 'DEBIT', amount: amount });

describe('computeSettlement', () => {
  it('gross − fees = net (2% fee, integer paise)', () => {
    const result = computeSettlement([credit(100000n), credit(50000n)], 200);
    expect(result).toEqual({ gross: 150000n, refunds: 0n, fees: 3000n, net: 147000n });
  });

  it('subtracts refunds and rounds the fee down (merchant never loses a paisa to rounding)', () => {
    // 999 × 2.5% = 24.975 → 24
    const result = computeSettlement([credit(999n), debit(100n)], 250);
    expect(result).toEqual({ gross: 999n, refunds: 100n, fees: 24n, net: 875n });
    if (result !== null) {
      expect(result.gross - result.refunds - result.fees).toBe(result.net);
    }
  });

  it('nothing to settle: no payments, or refunds eat everything', () => {
    expect(computeSettlement([], 200)).toBeNull();
    expect(computeSettlement([debit(500n)], 200)).toBeNull();
    expect(computeSettlement([credit(1000n), debit(1000n)], 0)).toBeNull();
  });

  it('zero fee keeps everything for the merchant', () => {
    expect(computeSettlement([credit(1n)], 0)).toEqual({ gross: 1n, refunds: 0n, fees: 0n, net: 1n });
  });

  it('exact for amounts above 2^53 (BigInt, never float)', () => {
    const huge = 9007199254740993n;
    const result = computeSettlement([credit(huge)], 100);
    expect(result?.fees).toBe(huge / 100n);
    expect(result?.net).toBe(huge - huge / 100n);
  });

  it('rejects bad fee and bad amounts', () => {
    expect(() => computeSettlement([credit(100n)], 1001)).toThrow();
    expect(() => computeSettlement([credit(100n)], -1)).toThrow();
    expect(() => computeSettlement([credit(100n)], 1.5)).toThrow();
    expect(() => computeSettlement([credit(0n)], 100)).toThrow();
  });
});
