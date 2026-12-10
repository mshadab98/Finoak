import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OutboxService } from '../outbox/outbox.service.js';
import type { ListRunsQueryDto } from './dto/reconciliation.dto.js';
import {
  type CheckFinding,
  differenceOf,
  RECONCILIATION_CHECKS,
  toFinding,
} from './reconciliation-checks.js';

export interface RunView {
  id: string;
  trigger: string;
  triggeredBy: string | null;
  status: string;
  accountsChecked: number;
  journalsChecked: number;
  transactionsChecked: number;
  mismatchCount: number;
  startedAt: string;
  finishedAt: string;
}

export interface RecordView {
  id: string;
  runId: string;
  checkCode: string;
  ledgerAccountId: string | null;
  referenceId: string | null;
  expectedMinor: string;
  actualMinor: string;
  differenceMinor: string;
  status: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

interface RunRow {
  id: string;
  trigger: string;
  triggered_by: string | null;
  status: string;
  accounts_checked: number;
  journals_checked: number;
  transactions_checked: number;
  mismatch_count: number;
  started_at: Date;
  finished_at: Date;
}

interface RecordRow {
  id: string;
  run_id: string;
  check_code: string;
  ledger_account_id: string | null;
  reference_id: string | null;
  expected_amount: string;
  actual_amount: string;
  difference: string;
  status: string;
  resolved_by: string | null;
  resolved_at: Date | null;
  resolution_note: string | null;
  created_at: Date;
}

/** एक समय पर सिर्फ एक run (Postgres advisory lock की key)। */
const RECONCILIATION_LOCK_KEY = 7310001;

/**
 * Reconciliation — Ledger Health Monitor (UNIQUE_FEATURES #4)।
 *  - सारे checks एक ही REPEATABLE READ snapshot पर (बीच का transfer गिनती नहीं बिगाड़ता)
 *  - सिर्फ पढ़ता है; ledger कभी नहीं बदलता (Rule 04) — गड़बड़ हो तो record + alert
 *  - रोज़ 02:00 IST अपने-आप, और admin के कहने पर
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
  ) {}

  /** रोज़ 02:00 IST (= 20:30 UTC)। दूसरी run चल रही हो तो छोड़ दो। */
  @Cron('0 30 20 * * *', { name: 'daily-reconciliation', timeZone: 'UTC' })
  async runScheduled(): Promise<void> {
    try {
      await this.run('SCHEDULED', null);
    } catch (error) {
      if (error instanceof ConflictException) {
        this.logger.warn('Scheduled reconciliation skipped: another run is in progress');
        return;
      }
      this.logger.error('Scheduled reconciliation failed', error instanceof Error ? error.stack : undefined);
    }
  }

  /** एक run चलाओ और उसका नतीजा लौटाओ। */
  async run(trigger: 'SCHEDULED' | 'MANUAL', triggeredBy: string | null): Promise<RunView & { records: RecordView[] }> {
    const runId = await this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const locks: { locked: boolean }[] = await manager.query(
        `SELECT pg_try_advisory_xact_lock($1) AS locked`,
        [RECONCILIATION_LOCK_KEY],
      );
      if (!locks[0].locked) {
        throw new ConflictException('A reconciliation run is already in progress');
      }
      const startedRows: { now: Date }[] = await manager.query(`SELECT clock_timestamp() AS now`);
      const startedAt = startedRows[0].now;

      const findings: CheckFinding[] = [];
      for (const check of RECONCILIATION_CHECKS) {
        const rows: Record<string, unknown>[] = await manager.query(check.sql);
        for (const row of rows) {
          findings.push(toFinding(check, row));
        }
      }

      const counts: { accounts: number; journals: number; transactions: number }[] = await manager.query(
        `SELECT (SELECT count(*) FROM ledger_accounts)::int AS accounts,
                (SELECT count(*) FROM journal_entries)::int AS journals,
                (SELECT count(*) FROM transactions)::int AS transactions`,
      );

      let status = 'MATCHED';
      if (findings.length > 0) {
        status = 'MISMATCH';
      }
      const inserted: { id: string }[] = await manager.query(
        `INSERT INTO reconciliation_runs
           (trigger, triggered_by, status, accounts_checked, journals_checked, transactions_checked,
            mismatch_count, started_at, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, clock_timestamp())
         RETURNING id`,
        [
          trigger,
          triggeredBy,
          status,
          counts[0].accounts,
          counts[0].journals,
          counts[0].transactions,
          findings.length,
          startedAt,
        ],
      );
      const newRunId = inserted[0].id;

      for (const finding of findings) {
        await manager.query(
          `INSERT INTO reconciliation_records
             (run_id, check_code, ledger_account_id, reference_id, expected_amount, actual_amount, difference)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            newRunId,
            finding.checkCode,
            finding.ledgerAccountId,
            finding.referenceId,
            finding.expected,
            finding.actual,
            differenceOf(finding),
          ],
        );
      }

      if (findings.length > 0) {
        // Super Admin के लिए alert — notification worker outbox से भेजेगा
        await this.outbox.write(manager, 'reconciliation_run', newRunId, 'ReconciliationMismatch', {
          runId: newRunId,
          mismatchCount: findings.length,
        });
      }
      return newRunId;
    });

    const result = await this.getRun(runId);
    if (result.mismatchCount > 0) {
      // Rule 12: सिर्फ id और गिनती
      this.logger.warn(`Reconciliation ${runId}: ${result.mismatchCount} mismatch(es) found`);
    } else {
      this.logger.log(`Reconciliation ${runId}: all checks matched`);
    }
    return result;
  }

  async listRuns(query: ListRunsQueryDto): Promise<RunView[]> {
    let limit = 20;
    if (query.limit !== undefined) {
      limit = query.limit;
    }
    const params: unknown[] = [];
    let where = '';
    if (query.status !== undefined) {
      params.push(query.status);
      where = `WHERE status = $1`;
    }
    params.push(limit);
    const rows: RunRow[] = await this.dataSource.query(
      `SELECT * FROM reconciliation_runs ${where} ORDER BY started_at DESC, id DESC LIMIT $${params.length}`,
      params,
    );
    const runs: RunView[] = [];
    for (const row of rows) {
      runs.push(toRunView(row));
    }
    return runs;
  }

  async getRun(id: string): Promise<RunView & { records: RecordView[] }> {
    const rows: RunRow[] = await this.dataSource.query(`SELECT * FROM reconciliation_runs WHERE id = $1`, [id]);
    if (rows.length === 0) {
      throw new NotFoundException('Reconciliation run not found');
    }
    const recordRows: RecordRow[] = await this.dataSource.query(
      `SELECT id, run_id, check_code, ledger_account_id, reference_id, expected_amount::text AS expected_amount,
              actual_amount::text AS actual_amount, difference::text AS difference, status, resolved_by,
              resolved_at, resolution_note, created_at
         FROM reconciliation_records WHERE run_id = $1 ORDER BY check_code, id`,
      [id],
    );
    const records: RecordView[] = [];
    for (const row of recordRows) {
      records.push(toRecordView(row));
    }
    return { ...toRunView(rows[0]), records: records };
  }

  /**
   * Mismatch को resolved मार्क करो (जाँच हो गई)। Ledger नहीं बदलता —
   * असली सुधार हमेशा नए journal (reversal/adjustment) से।
   */
  async resolve(adminId: string, recordId: string, note: string): Promise<RecordView> {
    const updated: unknown = await this.dataSource.query(
      `UPDATE reconciliation_records
          SET status = 'RESOLVED', resolved_by = $2, resolved_at = now(), resolution_note = $3
        WHERE id = $1 AND status = 'MISMATCH'
        RETURNING id`,
      [recordId, adminId, note],
    );
    if (!hasUpdatedRow(updated)) {
      const existing: { status: string }[] = await this.dataSource.query(
        `SELECT status FROM reconciliation_records WHERE id = $1`,
        [recordId],
      );
      if (existing.length === 0) {
        throw new NotFoundException('Reconciliation record not found');
      }
      throw new ConflictException('This record is already resolved');
    }
    const rows: RecordRow[] = await this.dataSource.query(
      `SELECT id, run_id, check_code, ledger_account_id, reference_id, expected_amount::text AS expected_amount,
              actual_amount::text AS actual_amount, difference::text AS difference, status, resolved_by,
              resolved_at, resolution_note, created_at
         FROM reconciliation_records WHERE id = $1`,
      [recordId],
    );
    this.logger.log(`Reconciliation record ${recordId} resolved by admin ${adminId}`);
    return toRecordView(rows[0]);
  }
}

/** UPDATE ... RETURNING पर TypeORM [rows, count] या rows देता है। */
function hasUpdatedRow(result: unknown): boolean {
  if (Array.isArray(result) && result.length === 2 && Array.isArray(result[0])) {
    return result[0].length > 0;
  }
  return Array.isArray(result) && result.length > 0;
}

function toRunView(row: RunRow): RunView {
  return {
    id: row.id,
    trigger: row.trigger,
    triggeredBy: row.triggered_by,
    status: row.status,
    accountsChecked: row.accounts_checked,
    journalsChecked: row.journals_checked,
    transactionsChecked: row.transactions_checked,
    mismatchCount: row.mismatch_count,
    startedAt: new Date(row.started_at).toISOString(),
    finishedAt: new Date(row.finished_at).toISOString(),
  };
}

function toRecordView(row: RecordRow): RecordView {
  let resolvedAt: string | null = null;
  if (row.resolved_at !== null) {
    resolvedAt = new Date(row.resolved_at).toISOString();
  }
  return {
    id: row.id,
    runId: row.run_id,
    checkCode: row.check_code,
    ledgerAccountId: row.ledger_account_id,
    referenceId: row.reference_id,
    expectedMinor: row.expected_amount,
    actualMinor: row.actual_amount,
    differenceMinor: row.difference,
    status: row.status,
    resolvedBy: row.resolved_by,
    resolvedAt: resolvedAt,
    resolutionNote: row.resolution_note,
    createdAt: new Date(row.created_at).toISOString(),
  };
}
