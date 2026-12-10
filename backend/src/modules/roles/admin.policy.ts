import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import {
  highestRank,
  PermissionCode,
  PRIVILEGED_ROLES,
  RoleCode,
} from './roles.constants.js';

/** Admin action किस user पर हो रहा है (target)। */
export interface AdminTarget {
  id: string;
  roles: string[];
}

/**
 * Admin area में कौन क्या कर सकता है — सारे नियम यहाँ हैं।
 *
 * दो तरह की जांच:
 *  1. Route की जांच (viewUsers, blockUsers...): क्या user के पास permission है?
 *     ये controller पर @Can() से अपने आप चलती है।
 *  2. Target की जांच (blockUser, changeRole): किस पर action हो रहा है, उसे देखकर।
 *     ये service में चलती है।
 *
 * ये नियम SUPER_ADMIN पर भी लागू हैं (कोई छूट नहीं)।
 */
@Policy()
export class AdminPolicy {
  // ---------- 1. Route की जांच ----------

  /** Users की list/details देख सकता है? */
  viewUsers(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.UsersRead);
  }

  /** Block/unblock कर सकता है? */
  blockUsers(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.UsersBlock);
  }

  /** Roles की list देख सकता है? */
  viewRoles(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.RolesRead);
  }

  /** Roles दे/हटा सकता है? */
  manageRoles(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.RolesAssign);
  }

  // ---------- 2. Target की जांच ----------

  /**
   * क्या user इस target को block/unblock कर सकता है?
   *  - permission होनी चाहिए
   *  - खुद को नहीं
   *  - सिर्फ अपने से नीचे वाले को
   */
  blockUser(user: AuthUser, target: AdminTarget): boolean {
    if (!hasPermission(user, PermissionCode.UsersBlock)) {
      return false;
    }
    if (user.id === target.id) {
      return false;
    }
    return isHigherRank(user, target);
  }

  /**
   * क्या user इस target को ये role दे/हटा सकता है?
   *  - permission होनी चाहिए
   *  - अपना role नहीं बदल सकता
   *  - ADMIN / SUPER_ADMIN सिर्फ SUPER_ADMIN दे सकता है
   *  - सिर्फ अपने से नीचे वाले का
   */
  changeRole(user: AuthUser, target: AdminTarget, roleCode: string): boolean {
    if (!hasPermission(user, PermissionCode.RolesAssign)) {
      return false;
    }

    if (user.id === target.id) {
      return false;
    }

    const roleIsPrivileged = PRIVILEGED_ROLES.includes(roleCode);
    const userIsSuperAdmin = user.roles.includes(RoleCode.SuperAdmin);
    if (roleIsPrivileged && !userIsSuperAdmin) {
      return false;
    }

    return isHigherRank(user, target);
  }
}

/** क्या user के पास ये permission है? (login न हो तो false) */
function hasPermission(
  user: AuthUser | null,
  permission: PermissionCode,
): boolean {
  if (user === null) {
    return false;
  }
  return user.permissions.includes(permission);
}

/** क्या user का rank target से ज़्यादा है? (बराबर हो तो false) */
function isHigherRank(user: AuthUser, target: AdminTarget): boolean {
  const userRank = highestRank(user.roles);
  const targetRank = highestRank(target.roles);
  return userRank > targetRank;
}
