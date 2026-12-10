import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { IdempotencyModule } from '../idempotency/idempotency.module.js';
import { KycModule } from '../kyc/kyc.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { AdminSettlementsController, MyMerchantController } from './settlements.controller.js';
import { SettlementsService } from './settlements.service.js';

/** Settlements: merchant pending → available (T+1), platform fee के साथ। */
@Module({
  imports: [AccountsModule, IdempotencyModule, KycModule, LedgerModule, OutboxModule],
  controllers: [AdminSettlementsController, MyMerchantController],
  providers: [SettlementsService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
