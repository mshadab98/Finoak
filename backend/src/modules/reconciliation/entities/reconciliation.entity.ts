import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { LedgerAccount } from '../../ledger/entities/ledger-account.entity.js';
import { User } from '../../users/user.entity.js';

/**
 * Reconciliation की एक run (Ledger Health Monitor)।
 * Run सिर्फ पढ़ती है और नतीजा लिखती है — ledger कभी नहीं बदलती।
 */
@Entity('reconciliation_runs')
@Index('ix_reconciliation_runs_started', ['startedAt'])
@Check('chk_reconciliation_runs_trigger', `trigger IN ('SCHEDULED', 'MANUAL')`)
@Check('chk_reconciliation_runs_status', `status IN ('MATCHED', 'MISMATCH')`)
export class ReconciliationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  trigger: string;

  @Column({ name: 'triggered_by', type: 'uuid', nullable: true })
  triggeredBy: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'triggered_by', foreignKeyConstraintName: 'fk_reconciliation_runs_user' })
  triggeredByUser?: User;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ name: 'accounts_checked', type: 'integer' })
  accountsChecked: number;

  @Column({ name: 'journals_checked', type: 'integer' })
  journalsChecked: number;

  @Column({ name: 'transactions_checked', type: 'integer' })
  transactionsChecked: number;

  @Column({ name: 'mismatch_count', type: 'integer' })
  mismatchCount: number;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', default: () => 'now()' })
  finishedAt: Date;
}

/** एक गड़बड़ी (mismatch)। Amounts paise में BIGINT (Rule 03)। */
@Entity('reconciliation_records')
@Index('ix_reconciliation_records_run', ['runId'])
@Index('ix_reconciliation_records_status', ['status'])
@Check('chk_reconciliation_records_status', `status IN ('MISMATCH', 'RESOLVED')`)
@Check(
  'chk_reconciliation_records_resolved',
  `(status = 'MISMATCH' AND resolved_by IS NULL AND resolved_at IS NULL) OR (status = 'RESOLVED' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND resolution_note IS NOT NULL)`,
)
export class ReconciliationRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'run_id', type: 'uuid' })
  runId: string;

  @ManyToOne(() => ReconciliationRun, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'run_id', foreignKeyConstraintName: 'fk_reconciliation_records_run' })
  run?: ReconciliationRun;

  @Column({ name: 'check_code', type: 'varchar', length: 40 })
  checkCode: string;

  @Column({ name: 'ledger_account_id', type: 'uuid', nullable: true })
  ledgerAccountId: string | null;

  @ManyToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ledger_account_id', foreignKeyConstraintName: 'fk_reconciliation_records_ledger' })
  ledgerAccount?: LedgerAccount;

  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  referenceId: string | null;

  @Column({ name: 'expected_amount', type: 'bigint' })
  expectedAmount: string;

  @Column({ name: 'actual_amount', type: 'bigint' })
  actualAmount: string;

  @Column({ type: 'bigint' })
  difference: string;

  @Column({ type: 'varchar', length: 20, default: 'MISMATCH' })
  status: string;

  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resolved_by', foreignKeyConstraintName: 'fk_reconciliation_records_resolver' })
  resolver?: User;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'resolution_note', type: 'varchar', length: 500, nullable: true })
  resolutionNote: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}
