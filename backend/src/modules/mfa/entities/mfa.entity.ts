import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * User का authenticator app (TOTP)।
 * secret हमेशा encrypted (AES-256-GCM) save होता है — plain कभी नहीं।
 */
@Entity('mfa_totp')
export class MfaTotp {
  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 128 })
  userId: string;

  /** Encrypted secret। */
  @Column({ type: 'text' })
  secret: string;

  /** false = user ने अभी app में code डालकर confirm नहीं किया। */
  @Column({ type: 'boolean' })
  confirmed: boolean;

  /** नया app लगाते समय का secret (confirm होने तक पुराना चलता रहता है)। */
  @Column({ name: 'pending_secret', type: 'text', nullable: true })
  pendingSecret: string | null;

  /** आखिरी बार इस्तेमाल हुआ time-step — एक code दो बार नहीं चलेगा। */
  @Column({ name: 'last_used_step', type: 'bigint', nullable: true })
  lastUsedStep: string | null;

  @Column({ name: 'updated_at', type: 'timestamptz', default: () => 'now()' })
  updatedAt: Date;
}

/** Recovery codes — सिर्फ उनका hash save होता है। */
@Entity('mfa_recovery_codes')
export class MfaRecoveryCode {
  @PrimaryColumn({ name: 'user_id', type: 'varchar', length: 128 })
  userId: string;

  @PrimaryColumn({ name: 'code_hash', type: 'varchar', length: 255 })
  codeHash: string;
}

/** गलत MFA code की हर कोशिश (5 गलत पर 15 मिनट lock)। */
@Entity('mfa_failures')
@Index('ix_mfa_failures_user_id_at', ['userId', 'atMs'])
export class MfaFailure {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @Column({ name: 'user_id', type: 'varchar', length: 128 })
  userId: string;

  /** समय, epoch milliseconds में (package यही देता है)। */
  @Column({ name: 'at_ms', type: 'bigint' })
  atMs: string;
}
