import { Check, Column, Entity, Index, VersionColumn } from 'typeorm';
import { BaseEntity } from '../../database/entities/base.entity.js';

export enum UserStatus {
  Active = 'ACTIVE',
  Blocked = 'BLOCKED',
  Closed = 'CLOSED',
}

/**
 * A person who signs in. Users are never hard-deleted (status instead).
 *
 * `passwordHash` has `select: false`: it is only loaded by the one query
 * that checks passwords, so it can't leak into responses or logs (Rule 12).
 */
@Entity('users')
@Check('chk_users_email_lowercase', 'email = lower(email)')
@Check('chk_users_failed_login_count', 'failed_login_count >= 0')
@Check('chk_users_status', `status IN ('ACTIVE', 'BLOCKED', 'CLOSED')`)
export class User extends BaseEntity {
  @Index('uq_users_email', { unique: true })
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash: string;

  @Column({ name: 'full_name', type: 'varchar', length: 100 })
  fullName: string;

  @Column({ type: 'varchar', length: 20, default: UserStatus.Active })
  status: UserStatus;

  @Column({ name: 'failed_login_count', type: 'int', default: 0 })
  failedLoginCount: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @VersionColumn({ default: 1 })
  version: number;
}

/** What the rest of the app sees: never the hash or lockout internals. */
export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  createdAt: Date;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    createdAt: user.createdAt,
  };
}
