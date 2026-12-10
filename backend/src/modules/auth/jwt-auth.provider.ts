import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { RolesService } from '../roles/roles.service.js';
import { UsersService } from '../users/users.service.js';
import type { AuthUser } from './auth.types.js';

/**
 * Verifies `Authorization: Bearer <access token>` and loads the user on
 * every request, so a blocked user is locked out immediately (not when
 * their token expires). Roles are never trusted from token claims.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly users: UsersService,
    private readonly roles: RolesService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    if (!sub) return null;
    const user = await this.users.findActiveById(sub);
    if (!user) return null;
    return { ...user, ...(await this.roles.getUserAccess(user.id)) };
  }
}
