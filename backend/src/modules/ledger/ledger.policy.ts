import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { PermissionCode } from '../roles/roles.constants.js';

/**
 * Core Financial Engine के admin area में कौन क्या कर सकता है (Rule 10)।
 *  - viewLedger: ledger, trial balance, reconciliation देखना (ledger:read)
 *  - viewTransactions: सारे transactions देखना (transactions:read)
 *  - reverseTransactions: transfer उल्टा करना (transactions:reverse)
 *  - manageReconciliation: reconciliation चलाना / mismatch resolve (reconciliation:manage)
 *  - manageSettlements: merchant बनाना, settlement चलाना (settlements:manage)
 */
@Policy()
export class FinancePolicy {
  viewLedger(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.LedgerRead);
  }

  viewTransactions(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.TransactionsRead);
  }

  reverseTransactions(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.TransactionsReverse);
  }

  manageReconciliation(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.ReconciliationManage);
  }

  manageSettlements(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.SettlementsManage);
  }
}

/** क्या user के पास ये permission है? */
function hasPermission(user: AuthUser | null, permission: PermissionCode): boolean {
  if (user === null) {
    return false;
  }
  return user.permissions.includes(permission);
}
