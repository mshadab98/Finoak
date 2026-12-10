import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * One refresh token. `id` is the SHA-256 of the token: the token itself is
 * never stored (Rule 02). Rows are kept until the family's absolute expiry
 * so reuse of a spent token can be detected (theft detection).
 *
 * user_id/family_id are text (not FKs) because @nestjs/authentication's
 * store contract treats them as opaque strings.
 */
@Entity('refresh_tokens')
@Index('ix_refresh_tokens_user_id', ['userId'])
@Index('ix_refresh_tokens_family_id', ['familyId'])
@Index('ix_refresh_tokens_family_expires_at', ['familyExpiresAt'])
export class RefreshToken {
  @PrimaryColumn({ type: 'varchar', length: 128 })
  id: string;

  @Column({ name: 'family_id', type: 'varchar', length: 128 })
  familyId: string;

  @Column({ name: 'user_id', type: 'varchar', length: 128 })
  userId: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'family_expires_at', type: 'timestamptz' })
  familyExpiresAt: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  claims: Record<string, unknown> | null;
}

/** A revoked sign-in (family). Covers tokens of the family saved later too. */
@Entity('refresh_token_revocations')
@Index('ix_refresh_token_revocations_user_id', ['userId'])
export class RefreshTokenRevocation {
  @PrimaryColumn({ name: 'family_id', type: 'varchar', length: 128 })
  familyId: string;

  @Column({ name: 'user_id', type: 'varchar', length: 128, nullable: true })
  userId: string | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', default: () => 'now()' })
  revokedAt: Date;

  /** When the revocation stops mattering (all family tokens expired). */
  @Column({ name: 'family_expires_at', type: 'timestamptz', nullable: true })
  familyExpiresAt: Date | null;
}
