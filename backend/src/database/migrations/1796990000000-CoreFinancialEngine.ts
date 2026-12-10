import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module 3 — Core Financial Engine:
 *  - transactions: REVERSAL type, REVERSED status, reverses_transaction_id (एक transaction सिर्फ एक बार reverse — DB unique)
 *  - journal_entries: एक journal की सिर्फ एक reversal (partial unique index)
 *  - reconciliation_runs / reconciliation_records (Ledger Health Monitor)
 *  - नई permissions
 */
export class CoreFinancialEngine1796990000000 implements MigrationInterface {
    name = 'CoreFinancialEngine1796990000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // ---- transactions ----
        await queryRunner.query(`ALTER TABLE "transactions" ADD "reverses_transaction_id" uuid`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "uq_transactions_reverses" UNIQUE ("reverses_transaction_id")`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "fk_transactions_reverses" FOREIGN KEY ("reverses_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_type"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_status"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_accounts"`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_type" CHECK (type IN ('DEPOSIT', 'TRANSFER', 'REVERSAL'))`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_status" CHECK (status IN ('COMPLETED', 'FAILED', 'REVERSED'))`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_accounts" CHECK ((type = 'DEPOSIT' AND from_account_id IS NULL AND reverses_transaction_id IS NULL)
   OR (type = 'TRANSFER' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id AND reverses_transaction_id IS NULL)
   OR (type = 'REVERSAL' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id AND reverses_transaction_id IS NOT NULL))`);

        // ---- journal: एक ही journal की दो reversal नहीं ----
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_journal_entries_reverses" ON "journal_entries" ("reverses_entry_id") WHERE reverses_entry_id IS NOT NULL`);

        // ---- reconciliation ----
        await queryRunner.query(`CREATE TABLE "reconciliation_runs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "trigger" character varying(20) NOT NULL, "triggered_by" uuid, "status" character varying(20) NOT NULL, "accounts_checked" integer NOT NULL, "journals_checked" integer NOT NULL, "transactions_checked" integer NOT NULL, "mismatch_count" integer NOT NULL, "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "finished_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_reconciliation_runs_trigger" CHECK (trigger IN ('SCHEDULED', 'MANUAL')), CONSTRAINT "chk_reconciliation_runs_status" CHECK (status IN ('MATCHED', 'MISMATCH')), CONSTRAINT "PK_reconciliation_runs" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_reconciliation_runs_started" ON "reconciliation_runs" ("started_at") `);
        await queryRunner.query(`ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "fk_reconciliation_runs_user" FOREIGN KEY ("triggered_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`CREATE TABLE "reconciliation_records" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "run_id" uuid NOT NULL, "check_code" character varying(40) NOT NULL, "ledger_account_id" uuid, "reference_id" uuid, "expected_amount" bigint NOT NULL, "actual_amount" bigint NOT NULL, "difference" bigint NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'MISMATCH', "resolved_by" uuid, "resolved_at" TIMESTAMP WITH TIME ZONE, "resolution_note" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_reconciliation_records_status" CHECK (status IN ('MISMATCH', 'RESOLVED')), CONSTRAINT "chk_reconciliation_records_resolved" CHECK ((status = 'MISMATCH' AND resolved_by IS NULL AND resolved_at IS NULL) OR (status = 'RESOLVED' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND resolution_note IS NOT NULL)), CONSTRAINT "PK_reconciliation_records" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_reconciliation_records_run" ON "reconciliation_records" ("run_id") `);
        await queryRunner.query(`CREATE INDEX "ix_reconciliation_records_status" ON "reconciliation_records" ("status") `);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD CONSTRAINT "fk_reconciliation_records_run" FOREIGN KEY ("run_id") REFERENCES "reconciliation_runs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD CONSTRAINT "fk_reconciliation_records_ledger" FOREIGN KEY ("ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reconciliation_records" ADD CONSTRAINT "fk_reconciliation_records_resolver" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        // ---- permissions ----
        await queryRunner.query(`INSERT INTO "permissions" ("code", "description") VALUES
            ('ledger:read', 'View ledger accounts, journals, trial balance and reconciliation'),
            ('transactions:read', 'View all transactions'),
            ('transactions:reverse', 'Reverse a completed transfer'),
            ('reconciliation:manage', 'Run reconciliation and resolve mismatches')`);
        await queryRunner.query(`INSERT INTO "role_permissions" ("role_id", "permission_id")
            SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON (r.code, p.code) IN (
                ('SUPPORT', 'transactions:read'),
                ('ADMIN', 'ledger:read'), ('ADMIN', 'transactions:read'), ('ADMIN', 'transactions:reverse'), ('ADMIN', 'reconciliation:manage'),
                ('SUPER_ADMIN', 'ledger:read'), ('SUPER_ADMIN', 'transactions:read'), ('SUPER_ADMIN', 'transactions:reverse'), ('SUPER_ADMIN', 'reconciliation:manage'))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" IN ('ledger:read', 'transactions:read', 'transactions:reverse', 'reconciliation:manage')`);
        await queryRunner.query(`DROP TABLE "reconciliation_records"`);
        await queryRunner.query(`DROP TABLE "reconciliation_runs"`);
        await queryRunner.query(`DROP INDEX "public"."uq_journal_entries_reverses"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_accounts"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_status"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "chk_transactions_type"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "fk_transactions_reverses"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "uq_transactions_reverses"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP COLUMN "reverses_transaction_id"`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_type" CHECK (type IN ('DEPOSIT', 'TRANSFER'))`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_status" CHECK (status IN ('COMPLETED', 'FAILED'))`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "chk_transactions_accounts" CHECK ((type = 'DEPOSIT' AND from_account_id IS NULL)
   OR (type = 'TRANSFER' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id))`);
    }

}
