import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Sign-in audit trail for brute-force detection. Stores a SHA-256 of the
 * email, never the email or password itself (Rule 12).
 */
@Entity('login_attempts')
@Index('ix_login_attempts_email_hash_created_at', ['emailHash', 'createdAt'])
@Index('ix_login_attempts_ip_created_at', ['ip', 'createdAt'])
export class LoginAttempt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'email_hash', type: 'char', length: 64 })
  emailHash: string;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'boolean' })
  success: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
