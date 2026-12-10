import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { PublicUser } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';

/**
 * Verifies `Authorization: Bearer <access token>` and loads the user on
 * every request, so a blocked user is locked out immediately (not when
 * their token expires). Roles are never trusted from token claims.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<PublicUser> {
  constructor(
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate({ sub }: JwtClaims): Promise<PublicUser | null> | null {
    return sub ? this.users.findActiveById(sub) : null;
  }
}
