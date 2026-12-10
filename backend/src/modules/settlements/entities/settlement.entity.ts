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
  Unique,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Account } from '../../accounts/entities/account.entity.js';
import { JournalEntry, LedgerEntry } from '../../ledger/entities/journal.entity.js';
import { LedgerAccount } from '../../ledger/entities/ledger-account.entity.js';
import { User } from '../../users/user.entity.js';

/**
 * Merchant — अभी सिर्फ settlement वाला हिस्सा (onboarding, API keys Module 5 में)।
 *  - pending_ledger_account: payments यहाँ आएँगे (Module 4)
 *  - settlement_account: merchant का MERCHANT bank account (available पैसा)
 *  - fee_bps: integer basis points (100 = 1%) — float % कभी नहीं (Rule 03)
 */
@Entity('merchants')
@Unique('uq_merchants_pending_ledger', ['pendingLedgerAccountId'])
@Unique('uq_merchants_settlement_account', ['settlementAccountId'])
@Index('ix_merchants_owner', ['ownerUserId'])
@Check('chk_merchants_status', `status IN ('ACTIVE', 'SUSPENDED')`)
@Check('chk_merchants_fee_bps', `fee_bps >= 0 AND fee_bps <= 1000`)
export class Merchant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'owner_user_id', type: 'uuid' })
  ownerUserId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_user_id', foreignKeyConstraintName: 'fk_merchants_owner' })
  owner?: User;

  @Column({ name: 'legal_name', type: 'varchar', length: 160 })
  legalName: string;

  @Column({ name: 'display_name', type: 'varchar', length: 80 })
  displayName: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ name: 'fee_bps', type: 'integer' })
  feeBps: number;

  @Column({ name: 'settlement_account_id', type: 'uuid' })
  settlementAccountId: string;

  @OneToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'settlement_account_id', foreignKeyConstraintName: 'fk_merchants_settlement_account' })
  settlementAccount?: Account;

  @Column({ name: 'pending_ledger_account_id', type: 'uuid' })
  pendingLedgerAccountId: string;

  @OneToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pending_ledger_account_id', foreignKeyConstraintName: 'fk_merchants_pending_ledger' })
  pendingLedgerAccount?: LedgerAccount;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** एक settlement: gross − fees − refunds = net (DB CHECK)। Paise में BIGINT। */
@Entity('settlements')
@Unique('uq_settlements_journal', ['journalEntryId'])
@Index('ix_settlements_merchant_created', ['merchantId', 'createdAt'])
@Check(
  'chk_settlements_amounts',
  `gross > 0 AND fees >= 0 AND refunds >= 0 AND net > 0 AND net = gross - fees - refunds`,
)
@Check('chk_settlements_status', `status IN ('COMPLETED')`)
@Check('chk_settlements_trigger', `trigger IN ('SCHEDULED', 'MANUAL')`)
export class Settlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'merchant_id', type: 'uuid' })
  merchantId: string;

  @ManyToOne(() => Merchant, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'merchant_id', foreignKeyConstraintName: 'fk_settlements_merchant' })
  merchant?: Merchant;

  @Column({ name: 'period_end', type: 'timestamptz' })
  periodEnd: Date;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'bigint' })
  gross: string;

  @Column({ type: 'bigint' })
  fees: string;

  @Column({ type: 'bigint' })
  refunds: string;

  @Column({ type: 'bigint' })
  net: string;

  @Column({ name: 'item_count', type: 'integer' })
  itemCount: number;

  @Column({ type: 'varchar', length: 20, default: 'COMPLETED' })
  status: string;

  @Column({ name: 'journal_entry_id', type: 'uuid' })
  journalEntryId: string;

  @OneToOne(() => JournalEntry, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'journal_entry_id', foreignKeyConstraintName: 'fk_settlements_journal' })
  journalEntry?: JournalEntry;

  @Column({ type: 'varchar', length: 20 })
  trigger: string;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by', foreignKeyConstraintName: 'fk_settlements_created_by' })
  creator?: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** Settlement में शामिल एक pending ledger entry — UNIQUE: कोई entry दो बार settle नहीं। */
@Entity('settlement_items')
@Unique('uq_settlement_items_entry', ['ledgerEntryId'])
@Index('ix_settlement_items_settlement', ['settlementId'])
@Check('chk_settlement_items_direction', `direction IN ('DEBIT', 'CREDIT')`)
@Check('chk_settlement_items_amount', `amount > 0`)
export class SettlementItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'settlement_id', type: 'uuid' })
  settlementId: string;

  @ManyToOne(() => Settlement, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'settlement_id', foreignKeyConstraintName: 'fk_settlement_items_settlement' })
  settlement?: Settlement;

  @Column({ name: 'ledger_entry_id', type: 'uuid' })
  ledgerEntryId: string;

  @OneToOne(() => LedgerEntry, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ledger_entry_id', foreignKeyConstraintName: 'fk_settlement_items_entry' })
  ledgerEntry?: LedgerEntry;

  @Column({ type: 'varchar', length: 6 })
  direction: string;

  @Column({ type: 'bigint' })
  amount: string;
}
