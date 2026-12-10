import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service.js';

/** Double-entry ledger: दूसरे modules सिर्फ LedgerService.post() से पैसा हिलाते हैं। */
@Module({
  providers: [LedgerService],
  exports: [LedgerService],
})
export class LedgerModule {}
