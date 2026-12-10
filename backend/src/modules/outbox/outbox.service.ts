import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * Outbox में event लिखो — हमेशा पैसे वाले transaction के अंदर।
 * Notification/webhook यहाँ से कभी नहीं भेजे जाते; worker बाद में भेजेगा।
 */
@Injectable()
export class OutboxService {
  async write(
    manager: EntityManager,
    aggregateType: string,
    aggregateId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
       VALUES ($1, $2, $3, $4)`,
      [aggregateType, aggregateId, eventType, JSON.stringify(payload)],
    );
  }
}
