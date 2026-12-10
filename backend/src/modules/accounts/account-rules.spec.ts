import {
  generateAccountNumber,
  hasKycForAccount,
  maskAccountNumber,
  nextStatus,
} from './account-rules.js';
import { AccountAction, AccountStatus } from './accounts.constants.js';

describe('account rules', () => {
  it('account number: 14 अंक, 7 से शुरू', () => {
    for (let i = 0; i < 200; i++) {
      const number = generateAccountNumber();
      expect(number).toMatch(/^7[0-9]{13}$/);
    }
  });

  it('account numbers दोहराते नहीं (random)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      seen.add(generateAccountNumber());
    }
    expect(seen.size).toBe(1000);
  });

  it('mask सिर्फ आख़िरी 4 अंक दिखाता है', () => {
    expect(maskAccountNumber('71234567890123')).toBe('XXXXXXXXXX0123');
    expect(maskAccountNumber('12')).toBe('XXXX');
  });

  it('status transitions: सिर्फ allowed बदलाव', () => {
    expect(nextStatus('ACTIVE', AccountAction.Freeze)).toBe(AccountStatus.Frozen);
    expect(nextStatus('FROZEN', AccountAction.Freeze)).toBeNull();
    expect(nextStatus('FROZEN', AccountAction.Unfreeze)).toBe(AccountStatus.Active);
    expect(nextStatus('ACTIVE', AccountAction.Unfreeze)).toBeNull();
    expect(nextStatus('ACTIVE', AccountAction.Close)).toBe(AccountStatus.Closed);
    expect(nextStatus('FROZEN', AccountAction.Close)).toBe(AccountStatus.Closed);
    // CLOSED से कहीं वापसी नहीं
    expect(nextStatus('CLOSED', AccountAction.Close)).toBeNull();
    expect(nextStatus('CLOSED', AccountAction.Unfreeze)).toBeNull();
    expect(nextStatus('CLOSED', AccountAction.Freeze)).toBeNull();
  });

  it('KYC: wallet के लिए MIN, savings के लिए FULL', () => {
    expect(hasKycForAccount('WALLET', 'NONE')).toBe(false);
    expect(hasKycForAccount('WALLET', 'MIN')).toBe(true);
    expect(hasKycForAccount('SAVINGS', 'MIN')).toBe(false);
    expect(hasKycForAccount('SAVINGS', 'FULL')).toBe(true);
    expect(hasKycForAccount('MERCHANT', 'MIN')).toBe(false);
  });
});
