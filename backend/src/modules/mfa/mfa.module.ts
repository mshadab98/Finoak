import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { MfaAccountService } from './mfa-account.service.js';
import { MfaController } from './mfa.controller.js';
import { TypeOrmMfaStore } from './typeorm-mfa.store.js';

/** MFA (TOTP + recovery codes): data PostgreSQL में, logic library में। */
@Module({
  imports: [UsersModule],
  controllers: [MfaController],
  providers: [TypeOrmMfaStore, MfaAccountService],
})
export class MfaModule {}
