import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';

/**
 * Ledger का एक खाता (double-entry ledger की नींव)।
 * हर bank account का अपना एक ledger account होता है (1:1)।
 *
 * - balance: paise में BIGINT (Rule 03) — float कभी नहीं।
 * - balance सिर्फ ledger entries से बदलेगा (Module 3 में); अभी हर नया खाता 0 से शुरू।
 * - Customer खाते का balance कभी minus में नहीं जा सकता (DB CHECK)।
 */
@Entity('ledger_accounts')
@Check(
  'chk_ledger_accounts_type',
  `type IN ('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY')`,
)
@Check('chk_ledger_accounts_currency', `currency ~ '^[A-Z]{3}$'`)
@Check(
  'chk_ledger_accounts_customer_balance',
  `is_customer_account = false OR balance >= 0`,
)
export class LedgerAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Unique code, जैसे CUST-<account id> या system खाते PLATFORM_FEE_REVENUE। */
  @Column({ type: 'varchar', length: 60, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  /** Paise में। pg BIGINT को string में लौटाता है — JS number में मत बदलो। */
  @Column({ type: 'bigint', default: 0 })
  balance: string;

  @Column({ name: 'is_customer_account', type: 'boolean', default: false })
  isCustomerAccount: boolean;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
