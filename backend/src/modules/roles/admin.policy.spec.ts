import 'reflect-metadata';
import type { AuthUser } from '../auth/auth.types.js';
import { UserStatus } from '../users/user.entity.js';
import { AdminPolicy, type AdminTarget } from './admin.policy.js';

const PERMS: Record<string, string[]> = {
  CUSTOMER: [],
  MERCHANT: [],
  SUPPORT: ['users:read'],
  ADMIN: ['users:read', 'users:block', 'roles:read', 'roles:assign'],
  SUPER_ADMIN: ['users:read', 'users:block', 'roles:read', 'roles:assign'],
};

function user(id: string, ...roles: string[]): AuthUser {
  return {
    id,
    email: `${id}@x.test`,
    fullName: id,
    status: UserStatus.Active,
    createdAt: new Date(),
    roles,
    permissions: [...new Set(roles.flatMap((r) => PERMS[r] ?? []))],
  };
}
const target = (id: string, ...roles: string[]): AdminTarget => ({ id, roles });

const policy = new AdminPolicy();
const customer = user('c', 'CUSTOMER');
const support = user('s', 'SUPPORT');
const admin = user('a', 'ADMIN');
const superAdmin = user('sa', 'SUPER_ADMIN');

describe('AdminPolicy', () => {
  describe('route abilities', () => {
    it('guests and customers get nothing', () => {
      for (const u of [null, customer]) {
        expect(policy.viewUsers(u)).toBe(false);
        expect(policy.blockUsers(u)).toBe(false);
        expect(policy.viewRoles(u)).toBe(false);
        expect(policy.manageRoles(u)).toBe(false);
      }
    });

    it('support can only view users', () => {
      expect(policy.viewUsers(support)).toBe(true);
      expect(policy.blockUsers(support)).toBe(false);
      expect(policy.manageRoles(support)).toBe(false);
    });

    it('admin and super admin can do all four', () => {
      for (const u of [admin, superAdmin]) {
        expect(policy.viewUsers(u)).toBe(true);
        expect(policy.blockUsers(u)).toBe(true);
        expect(policy.viewRoles(u)).toBe(true);
        expect(policy.manageRoles(u)).toBe(true);
      }
    });
  });

  describe('blockUser', () => {
    it('admin can block a customer or support', () => {
      expect(policy.blockUser(admin, target('t1', 'CUSTOMER'))).toBe(true);
      expect(policy.blockUser(admin, target('t2', 'SUPPORT'))).toBe(true);
    });

    it('nobody can block themselves, not even a super admin', () => {
      expect(policy.blockUser(admin, target('a', 'ADMIN'))).toBe(false);
      expect(policy.blockUser(superAdmin, target('sa', 'SUPER_ADMIN'))).toBe(
        false,
      );
    });

    it('nobody can block an equal or higher rank', () => {
      expect(policy.blockUser(admin, target('a2', 'ADMIN'))).toBe(false);
      expect(policy.blockUser(admin, target('sa', 'SUPER_ADMIN'))).toBe(false);
      expect(policy.blockUser(superAdmin, target('sa2', 'SUPER_ADMIN'))).toBe(
        false,
      );
    });

    it('super admin can block an admin', () => {
      expect(policy.blockUser(superAdmin, target('a', 'ADMIN'))).toBe(true);
    });

    it('a customer with extra roles counts at their highest role', () => {
      expect(policy.blockUser(admin, target('x', 'CUSTOMER', 'ADMIN'))).toBe(
        false,
      );
    });

    it('support cannot block anyone', () => {
      expect(policy.blockUser(support, target('t', 'CUSTOMER'))).toBe(false);
    });
  });

  describe('changeRole', () => {
    it('admin can grant non-privileged roles to lower users', () => {
      expect(
        policy.changeRole(admin, target('t', 'CUSTOMER'), 'MERCHANT'),
      ).toBe(true);
      expect(policy.changeRole(admin, target('t', 'CUSTOMER'), 'SUPPORT')).toBe(
        true,
      );
    });

    it('admin cannot grant ADMIN or SUPER_ADMIN', () => {
      expect(policy.changeRole(admin, target('t', 'CUSTOMER'), 'ADMIN')).toBe(
        false,
      );
      expect(
        policy.changeRole(admin, target('t', 'CUSTOMER'), 'SUPER_ADMIN'),
      ).toBe(false);
    });

    it('super admin can grant ADMIN', () => {
      expect(
        policy.changeRole(superAdmin, target('t', 'CUSTOMER'), 'ADMIN'),
      ).toBe(true);
    });

    it('nobody can change their own roles', () => {
      expect(
        policy.changeRole(superAdmin, target('sa', 'SUPER_ADMIN'), 'ADMIN'),
      ).toBe(false);
      expect(policy.changeRole(admin, target('a', 'ADMIN'), 'MERCHANT')).toBe(
        false,
      );
    });

    it('admin cannot change another admin', () => {
      expect(policy.changeRole(admin, target('a2', 'ADMIN'), 'MERCHANT')).toBe(
        false,
      );
    });

    it('support cannot change roles', () => {
      expect(
        policy.changeRole(support, target('t', 'CUSTOMER'), 'MERCHANT'),
      ).toBe(false);
    });
  });
});
