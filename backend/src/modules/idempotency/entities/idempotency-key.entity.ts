import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Idempotency key (Rule 06): वही request दोबारा आए तो पैसा दोबारा न जाए।
 * (scope, key) unique — एक साथ दो एक जैसी requests में DB ही आख़िरी पहरेदार है।
 * Row पैसे वाले transaction के अंदर ही बनती है: पैसा गया तो row भी, वरना कुछ नहीं।
 */
@Entity('idempotency_keys')
@Index('uq_idempotency_keys_scope_key', ['scope', 'key'], { unique: true })
@Index('ix_idempotency_keys_expires_at', ['expiresAt'])
@Check('chk_idempotency_keys_status', `status IN ('PROCESSING', 'COMPLETED')`)
@Check('chk_idempotency_keys_hash', `request_hash ~ '^[0-9a-f]{64}$'`)
export class IdempotencyKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** किसकी key: "user:<id>" (बाद में "api_key:<id>")। */
  @Column({ type: 'varchar', length: 80 })
  scope: string;

  @Column({ type: 'varchar', length: 100 })
  key: string;

  /** Request का SHA-256 (method + path + body) — दूसरी body पर 409। */
  @Column({ name: 'request_hash', type: 'char', length: 64 })
  requestHash: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ name: 'response_code', type: 'integer', nullable: true })
  responseCode: number | null;

  @Column({ name: 'response_body', type: 'jsonb', nullable: true })
  responseBody: unknown;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
