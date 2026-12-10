/**
 * Role and permission codes. The rows themselves are created by migrations
 * (Rule 11); these constants must match them.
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
}

/** Only a SUPER_ADMIN may grant or remove these. */
export const PRIVILEGED_ROLES: readonly RoleCode[] = [
  RoleCode.Admin,
  RoleCode.SuperAdmin,
];

/** Higher number = more power. Used so nobody can act on someone above them. */
export const ROLE_RANK: Record<RoleCode, number> = {
  [RoleCode.Customer]: 0,
  [RoleCode.Merchant]: 0,
  [RoleCode.Support]: 1,
  [RoleCode.Admin]: 2,
  [RoleCode.SuperAdmin]: 3,
};

export function highestRank(roles: readonly string[]): number {
  return Math.max(0, ...roles.map((r) => ROLE_RANK[r as RoleCode] ?? 0));
}

export function isRoleCode(value: string): value is RoleCode {
  return (Object.values(RoleCode) as string[]).includes(value);
}
