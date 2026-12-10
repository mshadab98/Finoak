/** Bank account का प्रकार। MERCHANT खाते Merchant module में बनेंगे। */
export enum AccountType {
  Savings = 'SAVINGS',
  Wallet = 'WALLET',
  Merchant = 'MERCHANT',
}

/** Customer खुद ये प्रकार खोल सकता है। */
export enum OpenableAccountType {
  Savings = 'SAVINGS',
  Wallet = 'WALLET',
}

/** Account की हालत। CLOSED आख़िरी है — वहाँ से वापसी नहीं। */
export enum AccountStatus {
  Active = 'ACTIVE',
  Frozen = 'FROZEN',
  Closed = 'CLOSED',
}

/** Admin के action। */
export enum AccountAction {
  Freeze = 'FREEZE',
  Unfreeze = 'UNFREEZE',
  Close = 'CLOSE',
}

/** अभी सिर्फ भारतीय रुपया (virtual money, Rule 16)। */
export const DEFAULT_CURRENCY = 'INR';

/** Account number कितने अंकों का। */
export const ACCOUNT_NUMBER_LENGTH = 14;

/** Virtual bank का prefix — सब Finoak account numbers "7" से शुरू होते हैं। */
export const ACCOUNT_NUMBER_PREFIX = '7';
