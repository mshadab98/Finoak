/** Pending ledger की एक entry जो settle होनी है। */
export interface PendingEntry {
  id: string;
  /** CREDIT = payment आया, DEBIT = refund गया (merchant pending LIABILITY है)। */
  direction: string;
  amount: bigint;
}

export interface SettlementAmounts {
  gross: bigint;
  refunds: bigint;
  fees: bigint;
  net: bigint;
}

/** fee_bps की ऊपरी सीमा: 1000 = 10%। */
export const MAX_FEE_BPS = 1000;

/**
 * Settlement का हिसाब — सब BigInt (Rule 03), float कभी नहीं।
 *  gross   = सारे CREDIT (payments)
 *  refunds = सारे DEBIT (refunds)
 *  fees    = gross × fee_bps / 10000, नीचे की ओर round (merchant के फ़ायदे में)
 *  net     = gross − refunds − fees
 * Settle करने लायक कुछ नहीं (gross 0 या net ≤ 0) → null।
 */
export function computeSettlement(entries: PendingEntry[], feeBps: number): SettlementAmounts | null {
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > MAX_FEE_BPS) {
    throw new Error('fee_bps must be an integer between 0 and 1000');
  }
  let gross = 0n;
  let refunds = 0n;
  for (const entry of entries) {
    if (entry.amount <= 0n) {
      throw new Error('Ledger amounts must be positive');
    }
    if (entry.direction === 'CREDIT') {
      gross = gross + entry.amount;
    } else {
      refunds = refunds + entry.amount;
    }
  }
  if (gross === 0n) {
    return null;
  }
  const fees = (gross * BigInt(feeBps)) / 10000n;
  const net = gross - refunds - fees;
  if (net <= 0n) {
    return null;
  }
  return { gross: gross, refunds: refunds, fees: fees, net: net };
}
