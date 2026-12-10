import { Module } from '@nestjs/common';
import { OutboxService } from './outbox.service.js';

/** Transactional outbox (worker बाद के module में)। */
@Module({
  providers: [OutboxService],
  exports: [OutboxService],
})
export class OutboxModule {}
