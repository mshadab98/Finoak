import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import {
  highestRank,
  PermissionCode,
  PRIVILEGED_ROLES,
  RoleCode,
} from './roles.constants.js';

/** What an admin action targets: the user being changed. */
export interface AdminTarget {
  id: string;
  roles: string[];
}

const has = (user: AuthUser | null, permission: PermissionCode) =>
  !!user && user.permissions.includes(permission);

/**
 * Who may do what in the admin area. Deliberately no `before()` bypass:
 * the safety rules (no acting on yourself, nobody above you) bind even a
 * SUPER_ADMIN.
 */
@Policy()
export class AdminPolicy {
  // ---- Route abilities (checked by the guard) ----

  viewUsers(user: AuthUser | null): boolean {
    return has(user, PermissionCode.UsersRead);
  }

  blockUsers(user: AuthUser | null): boolean {
    return has(user, PermissionCode.UsersBlock);
  }

  viewRoles(user: AuthUser | null): boolean {
    return has(user, PermissionCode.RolesRead);
  }

  manageRoles(user: AuthUser | null): boolean {
    return has(user, PermissionCode.RolesAssign);
  }

  // ---- Record abilities (checked in services, with the target) ----

  /** Not yourself, and only on someone ranked below you. */
  blockUser(user: AuthUser, target: AdminTarget): boolean {
    return (
      has(user, PermissionCode.UsersBlock) &&
      user.id !== target.id &&
      outranks(user, target)
    );
  }

  /** Grant or remove `roleCode` on `target`. */
  changeRole(user: AuthUser, target: AdminTarget, roleCode: string): boolean {
    if (!has(user, PermissionCode.RolesAssign)) return false;
    if (user.id === target.id) return false; // no self-promotion / self-lockout
    const isSuper = user.roles.includes(RoleCode.SuperAdmin);
    if (PRIVILEGED_ROLES.includes(roleCode as RoleCode) && !isSuper) {
      return false;
    }
    return outranks(user, target);
  }
}

/** Strictly higher rank: equals can't act on each other (two SUPER_ADMINs neither). */
function outranks(user: AuthUser, target: AdminTarget): boolean {
  return highestRank(user.roles) > highestRank(target.roles);
}
