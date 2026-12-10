import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KycModule } from '../kyc/kyc.module.js';
import { LedgerAccount } from '../ledger/entities/ledger-account.entity.js';
import { AdminAccountsController, MyAccountsController } from './accounts.controller.js';
import { AccountsPolicy } from './accounts.policy.js';
import { AccountsService } from './accounts.service.js';
import { Account } from './entities/account.entity.js';

/** Bank accounts (SAVINGS / WALLET)। KYC module से सिर्फ उसकी public service लेते हैं। */
@Module({
  imports: [TypeOrmModule.forFeature([Account, LedgerAccount]), KycModule],
  controllers: [MyAccountsController, AdminAccountsController],
  providers: [AccountsService, AccountsPolicy],
  exports: [AccountsService],
})
export class AccountsModule {}
