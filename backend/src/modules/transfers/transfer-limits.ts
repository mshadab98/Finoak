/**
 * पैसे की सीमाएँ (paise में, BigInt — Rule 03)।
 * Transaction Limits module (Module 6) आने तक ये तय हैं।
 */
export const MIN_AMOUNT = 100n; // ₹1

/** Add Money (sandbox virtual पैसा)। */
export const DEPOSIT_MAX_PER_TXN = 5_000_000n; // ₹50,000
export const DEPOSIT_MAX_PER_DAY = 10_000_000n; // ₹1,00,000 हर account

/** Transfer। */
export const TRANSFER_MAX_PER_TXN = 10_000_000n; // ₹1,00,000
export const TRANSFER_MAX_PER_DAY = 20_000_000n; // ₹2,00,000 हर भेजने वाले account

/**
 * आज के total में ये रकम जोड़ने से सीमा पार होगी?
 * (पूरा हिसाब BigInt में — कोई float नहीं)
 */
export function exceedsDailyLimit(usedToday: bigint, amount: bigint, dailyLimit: bigint): boolean {
  return usedToday + amount > dailyLimit;
}
