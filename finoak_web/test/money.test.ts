import { describe, expect, it } from 'vitest';
import { formatBps, formatMinor } from '@/lib/client/money';

describe('formatMinor (string math, never float — Rule 03)', () => {
  it('formats paise with Indian grouping', () => {
    expect(formatMinor('0')).toBe('₹0.00');
    expect(formatMinor('5')).toBe('₹0.05');
    expect(formatMinor('12345')).toBe('₹123.45');
    expect(formatMinor('12345678')).toBe('₹1,23,456.78');
    expect(formatMinor('1000000000')).toBe('₹1,00,00,000.00');
  });

  it('keeps huge values exact (beyond 2^53)', () => {
    expect(formatMinor('900719925474099312')).toBe('₹9,00,71,99,25,47,40,993.12');
  });

  it('negative and other currencies', () => {
    expect(formatMinor('-777')).toBe('−₹7.77');
    expect(formatMinor('150', 'USD')).toBe('USD 1.50');
  });

  it('leaves garbage untouched instead of guessing', () => {
    expect(formatMinor('12.5')).toBe('12.5');
  });

  it('formats basis points', () => {
    expect(formatBps(200)).toBe('2.00%');
    expect(formatBps(250)).toBe('2.50%');
    expect(formatBps(5)).toBe('0.05%');
    expect(formatBps(1000)).toBe('10.00%');
  });
});
