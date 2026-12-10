/**
 * Roles और permissions के नाम।
 * असली rows migration से DB में बनती हैं (Rule 11) — ये नाम उनसे मेल खाने चाहिए।
 */
export enum RoleCode {
  Customer = 'CUSTOMER',
  Merchant = 'MERCHANT',
  Support = 'SUPPORT',
  Admin = 'ADMIN',
  SuperAdmin = 'SUPER_ADMIN',
}

export enum PermissionCode {
  UsersRead = 'users:read',
  UsersBlock = 'users:block',
  RolesRead = 'roles:read',
  RolesAssign = 'roles:assign',
  KycRead = 'kyc:read',
  KycReview = 'kyc:review',
  AccountsRead = 'accounts:read',
  AccountsManage = 'accounts:manage',
  LedgerRead = 'ledger:read',
  TransactionsRead = 'transactions:read',
  TransactionsReverse = 'transactions:reverse',
  ReconciliationManage = 'reconciliation:manage',
  SettlementsManage = 'settlements:manage',
}

/** ये roles सिर्फ SUPER_ADMIN दे या हटा सकता है। */
export const PRIVILEGED_ROLES: string[] = [RoleCode.Admin, RoleCode.SuperAdmin];

/**
 * हर role की ताकत (rank)। बड़ा नंबर = ज़्यादा ताकत।
 * कोई भी अपने बराबर या अपने से ऊपर वाले पर action नहीं ले सकता।
 */
export const ROLE_RANK: Record<string, number> = {
  CUSTOMER: 0,
  MERCHANT: 0,
  SUPPORT: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

/** किसी user के सारे roles में सबसे बड़ा rank। */
export function highestRank(roles: string[]): number {
  let highest = 0;
  for (const role of roles) {
    const rank = ROLE_RANK[role];
    if (rank !== undefined && rank > highest) {
      highest = rank;
    }
  }
  return highest;
}

/** क्या ये नाम हमारे roles में से एक है? */
export function isRoleCode(value: string): boolean {
  const allRoles: string[] = Object.values(RoleCode);
  return allRoles.includes(value);
}
