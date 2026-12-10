import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Outbox: पैसे वाले transaction के अंदर ही event लिखा जाता है।
 * बाद में worker (Notifications/Webhooks module) इसे पढ़कर भेजेगा।
 * Event तभी बचता है जब पैसा सच में गया (एक ही COMMIT)।
 */
@Entity('outbox_events')
@Index('ix_outbox_events_status_next', ['status', 'nextAttemptAt'])
@Check('chk_outbox_events_status', `status IN ('PENDING', 'PROCESSED', 'FAILED')`)
export class OutboxEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'aggregate_type', type: 'varchar', length: 40 })
  aggregateType: string;

  @Column({ name: 'aggregate_id', type: 'uuid' })
  aggregateId: string;

  @Column({ name: 'event_type', type: 'varchar', length: 60 })
  eventType: string;

  /** Sensitive data नहीं (Rule 12) — सिर्फ ids, amount, currency। */
  @Column({ type: 'jsonb' })
  payload: unknown;

  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ name: 'next_attempt_at', type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
