import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** A single capability, e.g. `users:block`. */
@Entity('permissions')
@Check('chk_permissions_code_format', `code ~ '^[a-z_]+:[a-z_]+$'`)
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('uq_permissions_code', { unique: true })
  @Column({ type: 'varchar', length: 100 })
  code: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
