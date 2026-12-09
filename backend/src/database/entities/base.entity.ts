import {
  CreateDateColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Common columns for regular (mutable) tables: UUID id + timestamps.
 *
 * - UUIDs, not sequential ids, so ids can't be guessed/enumerated.
 * - `timestamptz` so times are stored unambiguously in UTC.
 *
 * NOTE (Rule 04): append-only ledger tables must NOT extend this class —
 * they get no `updatedAt`, because ledger rows are never updated.
 */
export abstract class BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt: Date;
}
