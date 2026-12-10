import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module.js';
import { OutboxModule } from '../outbox/outbox.module.js';
import { AdminReconciliationController } from './reconciliation.controller.js';
import { ReconciliationService } from './reconciliation.service.js';

/** Reconciliation / Ledger Health Monitor। */
@Module({
  imports: [LedgerModule, OutboxModule],
  controllers: [AdminReconciliationController],
  providers: [ReconciliationService],
})
export class ReconciliationModule {}
