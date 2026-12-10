import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateLedgerTransfers1796906620892 implements MigrationInterface {
    name = 'CreateLedgerTransfers1796906620892'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "beneficiaries" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "owner_user_id" uuid NOT NULL, "account_id" uuid NOT NULL, "nickname" character varying(40) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'ACTIVE', "activated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_beneficiaries_status" CHECK (status IN ('ACTIVE', 'REMOVED')), CONSTRAINT "PK_c9356d282dec80f7f12a9eef10a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_beneficiaries_owner_account_active" ON "beneficiaries"  ("owner_user_id", "account_id") WHERE status = 'ACTIVE'`);
        await queryRunner.query(`CREATE INDEX "ix_beneficiaries_owner" ON "beneficiaries"  ("owner_user_id") `);
        await queryRunner.query(`CREATE TABLE "idempotency_keys" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "scope" character varying(80) NOT NULL, "key" character varying(100) NOT NULL, "request_hash" character(64) NOT NULL, "status" character varying(20) NOT NULL, "response_code" integer, "response_body" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "chk_idempotency_keys_hash" CHECK (request_hash ~ '^[0-9a-f]{64}$'), CONSTRAINT "chk_idempotency_keys_status" CHECK (status IN ('PROCESSING', 'COMPLETED')), CONSTRAINT "PK_8ad20779ad0411107a56e53d0f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_idempotency_keys_expires_at" ON "idempotency_keys"  ("expires_at") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_idempotency_keys_scope_key" ON "idempotency_keys"  ("scope", "key") `);
        await queryRunner.query(`CREATE TABLE "journal_entries" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" character varying(20) NOT NULL, "reference_type" character varying(30) NOT NULL, "reference_id" uuid NOT NULL, "reverses_entry_id" uuid, "description" character varying(200) NOT NULL, "created_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_journal_entries_type" CHECK (type IN ('DEPOSIT', 'TRANSFER', 'PAYMENT', 'REFUND', 'SETTLEMENT', 'REVERSAL', 'ADJUSTMENT')), CONSTRAINT "PK_a70368e64230434457c8d007ab3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_journal_entries_reference" ON "journal_entries"  ("reference_type", "reference_id") `);
        await queryRunner.query(`CREATE TABLE "ledger_entries" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "journal_entry_id" uuid NOT NULL, "ledger_account_id" uuid NOT NULL, "direction" character varying(6) NOT NULL, "amount" bigint NOT NULL, "currency" character(3) NOT NULL, "balance_after" bigint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_ledger_entries_currency" CHECK (currency ~ '^[A-Z]{3}$'), CONSTRAINT "chk_ledger_entries_amount" CHECK (amount > 0), CONSTRAINT "chk_ledger_entries_direction" CHECK (direction IN ('DEBIT', 'CREDIT')), CONSTRAINT "PK_6efcb84411d3f08b08450ae75d5" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_ledger_entries_account_created" ON "ledger_entries"  ("ledger_account_id", "created_at", "id") `);
        await queryRunner.query(`CREATE INDEX "ix_ledger_entries_journal" ON "ledger_entries"  ("journal_entry_id") `);
        await queryRunner.query(`CREATE TABLE "outbox_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "aggregate_type" character varying(40) NOT NULL, "aggregate_id" uuid NOT NULL, "event_type" character varying(60) NOT NULL, "payload" jsonb NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "processed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_outbox_events_status" CHECK (status IN ('PENDING', 'PROCESSED', 'FAILED')), CONSTRAINT "PK_6689a16c00d09b8089f6237f1d2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_outbox_events_status_next" ON "outbox_events"  ("status", "next_attempt_at") `);
        await queryRunner.query(`CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" character varying(20) NOT NULL, "status" character varying(20) NOT NULL, "amount" bigint NOT NULL, "currency" character(3) NOT NULL, "from_account_id" uuid, "to_account_id" uuid NOT NULL, "journal_entry_id" uuid NOT NULL, "initiated_by" uuid NOT NULL, "note" character varying(140), "failure_reason" character varying(200), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_7025a8233d93fae290264993a9a" UNIQUE ("journal_entry_id"), CONSTRAINT "REL_7025a8233d93fae290264993a9" UNIQUE ("journal_entry_id"), CONSTRAINT "chk_transactions_accounts" CHECK ((type = 'DEPOSIT' AND from_account_id IS NULL)
   OR (type = 'TRANSFER' AND from_account_id IS NOT NULL AND from_account_id <> to_account_id)), CONSTRAINT "chk_transactions_amount" CHECK (amount > 0), CONSTRAINT "chk_transactions_status" CHECK (status IN ('COMPLETED', 'FAILED')), CONSTRAINT "chk_transactions_type" CHECK (type IN ('DEPOSIT', 'TRANSFER')), CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_transactions_initiated_by" ON "transactions"  ("initiated_by", "created_at") `);
        await queryRunner.query(`CREATE INDEX "ix_transactions_to_created" ON "transactions"  ("to_account_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "ix_transactions_from_created" ON "transactions"  ("from_account_id", "created_at") `);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD CONSTRAINT "fk_beneficiaries_owner" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" ADD CONSTRAINT "fk_beneficiaries_account" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "journal_entries" ADD CONSTRAINT "fk_journal_entries_reverses" FOREIGN KEY ("reverses_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_entries_journal" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ledger_entries" ADD CONSTRAINT "fk_ledger_entries_account" FOREIGN KEY ("ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "fk_transactions_from" FOREIGN KEY ("from_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "fk_transactions_to" FOREIGN KEY ("to_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "fk_transactions_journal" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "fk_transactions_initiated_by" FOREIGN KEY ("initiated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        // ---------- Rule 04: ledger append-only — UPDATE/DELETE DB ही रोक देता है ----------
        await queryRunner.query(`CREATE FUNCTION finoak_block_ledger_change() RETURNS trigger AS $$
            BEGIN
                RAISE EXCEPTION 'ledger rows are append-only (% on %)', TG_OP, TG_TABLE_NAME
                    USING ERRCODE = 'restrict_violation';
            END;
            $$ LANGUAGE plpgsql`);
        await queryRunner.query(`CREATE TRIGGER trg_journal_entries_append_only BEFORE UPDATE OR DELETE ON "journal_entries"
            FOR EACH ROW EXECUTE FUNCTION finoak_block_ledger_change()`);
        await queryRunner.query(`CREATE TRIGGER trg_ledger_entries_append_only BEFORE UPDATE OR DELETE ON "ledger_entries"
            FOR EACH ROW EXECUTE FUNCTION finoak_block_ledger_change()`);
        await queryRunner.query(`CREATE TRIGGER trg_journal_entries_no_truncate BEFORE TRUNCATE ON "journal_entries"
            FOR EACH STATEMENT EXECUTE FUNCTION finoak_block_ledger_change()`);
        await queryRunner.query(`CREATE TRIGGER trg_ledger_entries_no_truncate BEFORE TRUNCATE ON "ledger_entries"
            FOR EACH STATEMENT EXECUTE FUNCTION finoak_block_ledger_change()`);

        // ---------- Rule 05: हर journal balanced — COMMIT के समय जाँच (deferred) ----------
        // कम से कम 2 lines, एक ही currency, और कुल DEBIT = कुल CREDIT
        await queryRunner.query(`CREATE FUNCTION finoak_check_journal_balanced() RETURNS trigger AS $$
            DECLARE
                journal_id uuid;
                line_count integer;
                currency_count integer;
                total_debit numeric;
                total_credit numeric;
            BEGIN
                IF TG_TABLE_NAME = 'journal_entries' THEN
                    journal_id := NEW.id;
                ELSE
                    journal_id := NEW.journal_entry_id;
                END IF;
                SELECT count(*),
                       count(DISTINCT currency),
                       coalesce(sum(amount) FILTER (WHERE direction = 'DEBIT'), 0),
                       coalesce(sum(amount) FILTER (WHERE direction = 'CREDIT'), 0)
                  INTO line_count, currency_count, total_debit, total_credit
                  FROM ledger_entries WHERE journal_entry_id = journal_id;
                IF line_count < 2 OR currency_count <> 1 OR total_debit <> total_credit THEN
                    RAISE EXCEPTION 'journal % is not balanced (lines %, debit %, credit %)',
                        journal_id, line_count, total_debit, total_credit
                        USING ERRCODE = 'check_violation';
                END IF;
                RETURN NULL;
            END;
            $$ LANGUAGE plpgsql`);
        await queryRunner.query(`CREATE CONSTRAINT TRIGGER trg_ledger_entries_balanced AFTER INSERT ON "ledger_entries"
            DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finoak_check_journal_balanced()`);
        await queryRunner.query(`CREATE CONSTRAINT TRIGGER trg_journal_entries_balanced AFTER INSERT ON "journal_entries"
            DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finoak_check_journal_balanced()`);

        // ---------- System ledger account: sandbox का virtual पैसा यहीं से आता है (Rule 16) ----------
        await queryRunner.query(`INSERT INTO "ledger_accounts" ("code", "name", "type", "currency", "balance", "is_customer_account")
            VALUES ('SYSTEM_SANDBOX_RESERVE', 'Sandbox virtual money reserve', 'ASSET', 'INR', 0, false)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TRIGGER "trg_journal_entries_balanced" ON "journal_entries"`);
        await queryRunner.query(`DROP TRIGGER "trg_ledger_entries_balanced" ON "ledger_entries"`);
        await queryRunner.query(`DROP FUNCTION finoak_check_journal_balanced()`);
        await queryRunner.query(`DROP TRIGGER "trg_ledger_entries_no_truncate" ON "ledger_entries"`);
        await queryRunner.query(`DROP TRIGGER "trg_journal_entries_no_truncate" ON "journal_entries"`);
        await queryRunner.query(`DROP TRIGGER "trg_ledger_entries_append_only" ON "ledger_entries"`);
        await queryRunner.query(`DROP TRIGGER "trg_journal_entries_append_only" ON "journal_entries"`);
        await queryRunner.query(`DROP FUNCTION finoak_block_ledger_change()`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "fk_transactions_initiated_by"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "fk_transactions_journal"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "fk_transactions_to"`);
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "fk_transactions_from"`);
        await queryRunner.query(`ALTER TABLE "ledger_entries" DROP CONSTRAINT "fk_ledger_entries_account"`);
        await queryRunner.query(`ALTER TABLE "ledger_entries" DROP CONSTRAINT "fk_ledger_entries_journal"`);
        await queryRunner.query(`ALTER TABLE "journal_entries" DROP CONSTRAINT "fk_journal_entries_reverses"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP CONSTRAINT "fk_beneficiaries_account"`);
        await queryRunner.query(`ALTER TABLE "beneficiaries" DROP CONSTRAINT "fk_beneficiaries_owner"`);
        await queryRunner.query(`DROP INDEX "public"."ix_transactions_from_created"`);
        await queryRunner.query(`DROP INDEX "public"."ix_transactions_to_created"`);
        await queryRunner.query(`DROP INDEX "public"."ix_transactions_initiated_by"`);
        await queryRunner.query(`DROP TABLE "transactions"`);
        await queryRunner.query(`DROP INDEX "public"."ix_outbox_events_status_next"`);
        await queryRunner.query(`DROP TABLE "outbox_events"`);
        await queryRunner.query(`DROP INDEX "public"."ix_ledger_entries_journal"`);
        await queryRunner.query(`DROP INDEX "public"."ix_ledger_entries_account_created"`);
        // Down सिर्फ खाली dev DB पर (ledger का data कभी मिटाया नहीं जाता)
        await queryRunner.query(`DROP TABLE "ledger_entries"`);
        await queryRunner.query(`DROP INDEX "public"."ix_journal_entries_reference"`);
        await queryRunner.query(`DROP TABLE "journal_entries"`);
        await queryRunner.query(`DELETE FROM "ledger_accounts" WHERE "code" = 'SYSTEM_SANDBOX_RESERVE'`);
        await queryRunner.query(`DROP INDEX "public"."uq_idempotency_keys_scope_key"`);
        await queryRunner.query(`DROP INDEX "public"."ix_idempotency_keys_expires_at"`);
        await queryRunner.query(`DROP TABLE "idempotency_keys"`);
        await queryRunner.query(`DROP INDEX "public"."ix_beneficiaries_owner"`);
        await queryRunner.query(`DROP INDEX "public"."uq_beneficiaries_owner_account_active"`);
        await queryRunner.query(`DROP TABLE "beneficiaries"`);
    }

}
