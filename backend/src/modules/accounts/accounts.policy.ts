import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { PermissionCode } from '../roles/roles.constants.js';

/** जिस account पर admin action हो रहा है। */
export interface AccountTarget {
  ownerId: string;
}

/**
 * Accounts के admin area में कौन क्या कर सकता है (Rule 10)।
 *  - viewAccounts: देखना (accounts:read)
 *  - manageAccounts: freeze/unfreeze/close (accounts:manage)
 *  - manageAccount: इस खास account को — अपना account खुद नहीं बदल सकते
 */
@Policy()
export class AccountsPolicy {
  viewAccounts(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.AccountsRead);
  }

  manageAccounts(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.AccountsManage);
  }

  manageAccount(user: AuthUser, target: AccountTarget): boolean {
    if (!hasPermission(user, PermissionCode.AccountsManage)) {
      return false;
    }
    if (user.id === target.ownerId) {
      return false;
    }
    return true;
  }
}

/** क्या user के पास ये permission है? */
function hasPermission(
  user: AuthUser | null,
  permission: PermissionCode,
): boolean {
  if (user === null) {
    return false;
  }
  return user.permissions.includes(permission);
}
