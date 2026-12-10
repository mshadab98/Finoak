import { Module } from '@nestjs/common';
import { AdminLedgerController } from './ledger.controller.js';
import { LedgerQueryService } from './ledger-query.service.js';
import { FinancePolicy } from './ledger.policy.js';
import { LedgerService } from './ledger.service.js';

/**
 * Double-entry ledger: दूसरे modules सिर्फ LedgerService.post() से पैसा हिलाते हैं।
 * Admin के लिए पढ़ने वाले endpoints (LedgerQueryService)।
 */
@Module({
  controllers: [AdminLedgerController],
  providers: [LedgerService, LedgerQueryService, FinancePolicy],
  exports: [LedgerService, LedgerQueryService, FinancePolicy],
})
export class LedgerModule {}
