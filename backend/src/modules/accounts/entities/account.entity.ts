import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { User } from '../../users/user.entity.js';
import { LedgerAccount } from '../../ledger/entities/ledger-account.entity.js';

/**
 * Bank account (SAVINGS / WALLET / MERCHANT)।
 * Balance यहाँ नहीं रखा — वो सिर्फ ledger account में है (एक ही जगह, bugs कम)।
 * एक user का एक प्रकार का सिर्फ एक खुला (ACTIVE/FROZEN) account।
 */
@Entity('accounts')
@Index('ix_accounts_user_id', ['userId'])
@Index('uq_accounts_user_type_open', ['userId', 'type'], {
  unique: true,
  where: `status <> 'CLOSED'`,
})
@Check('chk_accounts_type', `type IN ('SAVINGS', 'WALLET', 'MERCHANT')`)
@Check('chk_accounts_status', `status IN ('ACTIVE', 'FROZEN', 'CLOSED')`)
@Check('chk_accounts_number', `account_number ~ '^[0-9]{14}$'`)
@Check('chk_accounts_currency', `currency ~ '^[A-Z]{3}$'`)
@Check(
  'chk_accounts_status_fields',
  `(status = 'ACTIVE' AND status_reason IS NULL AND closed_at IS NULL)
   OR (status = 'FROZEN' AND status_reason IS NOT NULL AND closed_at IS NULL)
   OR (status = 'CLOSED' AND status_reason IS NOT NULL AND closed_at IS NOT NULL)`,
)
export class Account {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_accounts_user' })
  user?: User;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  /** पूरा number — API में सिर्फ मालिक को, logs में कभी नहीं (Rule 12)। */
  @Column({ name: 'account_number', type: 'char', length: 14, unique: true })
  accountNumber: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  /** Freeze/close का कारण (admin ने लिखा)। */
  @Column({
    name: 'status_reason',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  statusReason: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'ledger_account_id', type: 'uuid', unique: true })
  ledgerAccountId: string;

  @OneToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'ledger_account_id',
    foreignKeyConstraintName: 'fk_accounts_ledger_account',
  })
  ledgerAccount?: LedgerAccount;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
