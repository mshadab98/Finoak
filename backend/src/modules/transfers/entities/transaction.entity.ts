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
} from 'typeorm';
import { Account } from '../../accounts/entities/account.entity.js';
import { JournalEntry } from '../../ledger/entities/journal.entity.js';
import { User } from '../../users/user.entity.js';

/**
 * Business रूप में एक पैसे की movement (receipt इसी से बनती है)।
 * पैसे का असली हिसाब journal/ledger में है; यहाँ से कभी balance नहीं बदलता।
 *  - DEPOSIT: sandbox reserve → मेरा account (from_account_id खाली)
 *  - TRANSFER: मेरा account → दूसरा account
 *  - REVERSAL: किसी TRANSFER को उल्टा (admin); मूल transaction का status REVERSED हो जाता है
 */
@Entity('transactions')
@Index('ix_transactions_from_created', ['fromAccountId', 'createdAt'])
@Index('ix_transactions_to_created', ['toAccountId', 'createdAt'])
@Index('ix_transactions_initiated_by', ['initiatedBy', 'createdAt'])
@Check('chk_transactions_type', `type IN ('DEPOSIT', 'TRANSFER', 'REVERSAL')`)
@Check('chk_transactions_status', `status IN ('COMPLETED', 'FAILED', 'REVERSED')`)
@Check('chk_transactions_amount', `amount > 0`)
@Check(
  'chk_transactions_accounts',
  `(type = 'DEPOSIT' AND from_account_id IS NULL AND reverses_transaction_id IS NULL)
   OR (type = 'TRANSFER' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id AND reverses_transaction_id IS NULL)
   OR (type = 'REVERSAL' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id AND reverses_transaction_id IS NOT NULL)`,
)
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'bigint' })
  amount: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'from_account_id', type: 'uuid', nullable: true })
  fromAccountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_account_id', foreignKeyConstraintName: 'fk_transactions_from' })
  fromAccount?: Account;

  @Column({ name: 'to_account_id', type: 'uuid' })
  toAccountId: string;

  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_account_id', foreignKeyConstraintName: 'fk_transactions_to' })
  toAccount?: Account;

  @Column({ name: 'journal_entry_id', type: 'uuid', unique: true })
  journalEntryId: string;

  @OneToOne(() => JournalEntry, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'journal_entry_id', foreignKeyConstraintName: 'fk_transactions_journal' })
  journalEntry?: JournalEntry;

  @Column({ name: 'initiated_by', type: 'uuid' })
  initiatedBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'initiated_by', foreignKeyConstraintName: 'fk_transactions_initiated_by' })
  initiator?: User;

  /** REVERSAL हो तो किस transaction को उल्टा किया (unique: दो बार reverse नहीं)। */
  @Column({ name: 'reverses_transaction_id', type: 'uuid', nullable: true, unique: true })
  reversesTransactionId: string | null;

  @OneToOne(() => Transaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reverses_transaction_id', foreignKeyConstraintName: 'fk_transactions_reverses' })
  reverses?: Transaction;

  @Column({ type: 'varchar', length: 140, nullable: true })
  note: string | null;

  @Column({ name: 'failure_reason', type: 'varchar', length: 200, nullable: true })
  failureReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
