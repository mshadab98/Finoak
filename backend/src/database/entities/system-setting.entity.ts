import { Check, Column, Entity, Index, VersionColumn } from 'typeorm';
import { BaseEntity } from './base.entity.js';

/**
 * Platform-wide settings (e.g. transfer limits, maintenance mode).
 *
 * - `key` is unique and lower_snake_case (e.g. `maintenance_mode`).
 * - `value` is JSONB so a setting can hold a boolean, number or object.
 *   Money values inside must be integer minor units (Rule 03).
 * - `isSecret` settings are never returned by the API (Rule 12).
 * - `version` gives optimistic locking so two admins can't silently
 *   overwrite each other's change.
 */
@Entity('system_settings')
@Check('chk_system_settings_key_format', "key ~ '^[a-z][a-z0-9_]*$'")
export class SystemSetting extends BaseEntity {
  @Index('uq_system_settings_key', { unique: true })
  @Column({ type: 'varchar', length: 100 })
  key: string;

  @Column({ type: 'jsonb' })
  value: unknown;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ name: 'is_secret', type: 'boolean', default: false })
  isSecret: boolean;

  /** Admin user who last changed it (FK added once the users table exists). */
  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @VersionColumn({ default: 1 })
  version: number;
}
