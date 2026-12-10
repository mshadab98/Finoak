import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { LedgerAccount } from './ledger-account.entity.js';

/**
 * एक journal = एक पैसे की movement (जैसे एक transfer)।
 * Append-only (Rule 04): कोई updated_at नहीं; DB trigger UPDATE/DELETE रोकता है।
 * गलती सुधारनी हो तो नया REVERSAL journal, पुराना कभी नहीं बदलता।
 */
@Entity('journal_entries')
@Index('ix_journal_entries_reference', ['referenceType', 'referenceId'])
@Index('uq_journal_entries_reverses', ['reversesEntryId'], {
  unique: true,
  where: 'reverses_entry_id IS NOT NULL',
})
@Check(
  'chk_journal_entries_type',
  `type IN ('DEPOSIT', 'TRANSFER', 'PAYMENT', 'REFUND', 'SETTLEMENT', 'REVERSAL', 'ADJUSTMENT')`,
)
export class JournalEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ name: 'reference_type', type: 'varchar', length: 30 })
  referenceType: string;

  @Column({ name: 'reference_id', type: 'uuid' })
  referenceId: string;

  @Column({ name: 'reverses_entry_id', type: 'uuid', nullable: true })
  reversesEntryId: string | null;

  @ManyToOne(() => JournalEntry, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reverses_entry_id',
    foreignKeyConstraintName: 'fk_journal_entries_reverses',
  })
  reverses?: JournalEntry;

  @Column({ type: 'varchar', length: 200 })
  description: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/**
 * Journal की एक line: एक ledger account पर DEBIT या CREDIT।
 * amount हमेशा > 0 (paise, BIGINT)। balance_after = इस line के बाद उस खाते का balance।
 */
@Entity('ledger_entries')
@Index('ix_ledger_entries_journal', ['journalEntryId'])
@Index('ix_ledger_entries_account_created', ['ledgerAccountId', 'createdAt', 'id'])
@Check('chk_ledger_entries_direction', `direction IN ('DEBIT', 'CREDIT')`)
@Check('chk_ledger_entries_amount', `amount > 0`)
@Check('chk_ledger_entries_currency', `currency ~ '^[A-Z]{3}$'`)
export class LedgerEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'journal_entry_id', type: 'uuid' })
  journalEntryId: string;

  @ManyToOne(() => JournalEntry, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'journal_entry_id',
    foreignKeyConstraintName: 'fk_ledger_entries_journal',
  })
  journalEntry?: JournalEntry;

  @Column({ name: 'ledger_account_id', type: 'uuid' })
  ledgerAccountId: string;

  @ManyToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'ledger_account_id',
    foreignKeyConstraintName: 'fk_ledger_entries_account',
  })
  ledgerAccount?: LedgerAccount;

  @Column({ type: 'varchar', length: 6 })
  direction: string;

  @Column({ type: 'bigint' })
  amount: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'balance_after', type: 'bigint' })
  balanceAfter: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
