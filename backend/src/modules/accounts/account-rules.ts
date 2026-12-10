import { randomInt } from 'node:crypto';
import {
  ACCOUNT_NUMBER_LENGTH,
  ACCOUNT_NUMBER_PREFIX,
  AccountAction,
  AccountStatus,
  AccountType,
} from './accounts.constants.js';

/**
 * नया account number: "7" + 13 random अंक = 14 अंक।
 * crypto.randomInt — Math.random नहीं (अंदाज़ा न लगाया जा सके)।
 */
export function generateAccountNumber(): string {
  let digits = ACCOUNT_NUMBER_PREFIX;
  while (digits.length < ACCOUNT_NUMBER_LENGTH) {
    digits = digits + String(randomInt(0, 10));
  }
  return digits;
}

/** दिखाने के लिए: सिर्फ आख़िरी 4 अंक, बाकी X (Rule 12)। */
export function maskAccountNumber(accountNumber: string): string {
  if (accountNumber.length <= 4) {
    return 'XXXX';
  }
  const lastFour = accountNumber.slice(accountNumber.length - 4);
  const hiddenCount = accountNumber.length - 4;
  return 'X'.repeat(hiddenCount) + lastFour;
}

/**
 * Action के बाद नई status। Action इस status पर allowed न हो तो null।
 *  - FREEZE:   ACTIVE → FROZEN
 *  - UNFREEZE: FROZEN → ACTIVE
 *  - CLOSE:    ACTIVE या FROZEN → CLOSED (CLOSED आख़िरी है)
 */
export function nextStatus(
  current: string,
  action: AccountAction,
): AccountStatus | null {
  if (action === AccountAction.Freeze) {
    if (current === AccountStatus.Active) {
      return AccountStatus.Frozen;
    }
    return null;
  }
  if (action === AccountAction.Unfreeze) {
    if (current === AccountStatus.Frozen) {
      return AccountStatus.Active;
    }
    return null;
  }
  if (action === AccountAction.Close) {
    if (current === AccountStatus.Active || current === AccountStatus.Frozen) {
      return AccountStatus.Closed;
    }
    return null;
  }
  return null;
}

/**
 * ये account खोलने के लिए कौन सा KYC level चाहिए।
 *  - WALLET: MIN (या FULL)
 *  - SAVINGS: FULL
 */
export function hasKycForAccount(type: string, approvedLevel: string): boolean {
  if (approvedLevel === 'FULL') {
    return true;
  }
  if (type === AccountType.Wallet && approvedLevel === 'MIN') {
    return true;
  }
  return false;
}
