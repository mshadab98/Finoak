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
 * हर request पर "Authorization: Bearer <token>" वाला token जांचता है।
 *
 * Token सही होने पर user को हर बार DB से दोबारा पढ़ता है, ताकि:
 *  - block हुआ user तुरंत बाहर हो जाए
 *  - role बदलने का असर तुरंत हो
 * Roles कभी token के अंदर से नहीं लिए जाते।
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly usersService: UsersService,
    private readonly rolesService: RolesService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate(claims: JwtClaims): Promise<AuthUser | null> {
    // "sub" में user की id होती है
    const userId = claims.sub;
    if (!userId) {
      return null;
    }

    // सिर्फ ACTIVE user ही मिलेगा
    const user = await this.usersService.findActiveById(userId);
    if (user === null) {
      return null;
    }

    const access = await this.rolesService.getUserAccess(user.id);

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      createdAt: user.createdAt,
      roles: access.roles,
      permissions: access.permissions,
    };
    return authUser;
  }
}
