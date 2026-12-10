import type { PublicUser } from '../users/user.entity.js';

/**
 * The signed-in user as every handler and policy sees it. Roles and
 * permissions are loaded from the DB on each request (never from token
 * claims), so a revoked role takes effect immediately.
 */
export interface AuthUser extends PublicUser {
  roles: string[];
  permissions: string[];
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
