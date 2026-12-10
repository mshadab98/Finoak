import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesModule } from '../roles/roles.module.js';
import { UsersModule } from '../users/users.module.js';
import './auth.types.js';
import { AuthController } from './auth.controller.js';
import { CredentialsService } from './credentials.service.js';
import { LoginAttempt } from './entities/login-attempt.entity.js';
import {
  RefreshToken,
  RefreshTokenRevocation,
} from './entities/refresh-token.entity.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { SessionsService } from './sessions/sessions.service.js';
import { TypeOrmRefreshTokenStore } from './typeorm-refresh-token.store.js';

/**
 * Sign-up, sign-in, token refresh/rotation, sign-out.
 * The global guard itself comes from AuthenticationModule (AppModule):
 * every route needs a valid access token unless marked @Public().
 */
@Module({
  imports: [
    UsersModule,
    RolesModule,
    TypeOrmModule.forFeature([
      LoginAttempt,
      RefreshToken,
      RefreshTokenRevocation,
    ]),
  ],
  controllers: [AuthController, SessionsController],
  providers: [
    CredentialsService,
    JwtAuth,
    TypeOrmRefreshTokenStore,
    SessionsService,
  ],
})
export class AuthModule {}
