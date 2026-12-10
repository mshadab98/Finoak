import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module.js';
import { TransfersModule } from '../transfers/transfers.module.js';
import { AdminTransactionsController, MyTransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';

/** Transactions: history (customer), list/detail/reversal (admin)। */
@Module({
  imports: [LedgerModule, TransfersModule],
  controllers: [MyTransactionsController, AdminTransactionsController],
  providers: [TransactionsService],
})
export class TransactionsModule {}
