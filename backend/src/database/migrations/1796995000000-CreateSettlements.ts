import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Settlements (Module 3) — merchant का pending पैसा → उसका available (MERCHANT) account, fee काटकर।
 *  - merchants: अभी सिर्फ settlement के लिए ज़रूरी हिस्सा; onboarding/API keys Module 5 में
 *  - settlements: net = gross − fees − refunds (DB CHECK)
 *  - settlement_items: हर ledger entry सिर्फ एक बार settle (DB UNIQUE)
 *  - PLATFORM_FEE_REVENUE system ledger account
 */
export class CreateSettlements1796995000000 implements MigrationInterface {
    name = 'CreateSettlements1796995000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "merchants" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "owner_user_id" uuid NOT NULL, "legal_name" character varying(160) NOT NULL, "display_name" character varying(80) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'ACTIVE', "fee_bps" integer NOT NULL, "settlement_account_id" uuid NOT NULL, "pending_ledger_account_id" uuid NOT NULL, "version" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_merchants_settlement_account" UNIQUE ("settlement_account_id"), CONSTRAINT "uq_merchants_pending_ledger" UNIQUE ("pending_ledger_account_id"), CONSTRAINT "chk_merchants_status" CHECK (status IN ('ACTIVE', 'SUSPENDED')), CONSTRAINT "chk_merchants_fee_bps" CHECK (fee_bps >= 0 AND fee_bps <= 1000), CONSTRAINT "PK_merchants" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_merchants_owner" ON "merchants" ("owner_user_id") `);
        await queryRunner.query(`ALTER TABLE "merchants" ADD CONSTRAINT "fk_merchants_owner" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "merchants" ADD CONSTRAINT "fk_merchants_settlement_account" FOREIGN KEY ("settlement_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "merchants" ADD CONSTRAINT "fk_merchants_pending_ledger" FOREIGN KEY ("pending_ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        await queryRunner.query(`CREATE TABLE "settlements" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "merchant_id" uuid NOT NULL, "period_end" TIMESTAMP WITH TIME ZONE NOT NULL, "currency" character(3) NOT NULL, "gross" bigint NOT NULL, "fees" bigint NOT NULL, "refunds" bigint NOT NULL, "net" bigint NOT NULL, "item_count" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'COMPLETED', "journal_entry_id" uuid NOT NULL, "trigger" character varying(20) NOT NULL, "created_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "uq_settlements_journal" UNIQUE ("journal_entry_id"), CONSTRAINT "chk_settlements_amounts" CHECK (gross > 0 AND fees >= 0 AND refunds >= 0 AND net > 0 AND net = gross - fees - refunds), CONSTRAINT "chk_settlements_status" CHECK (status IN ('COMPLETED')), CONSTRAINT "chk_settlements_trigger" CHECK (trigger IN ('SCHEDULED', 'MANUAL')), CONSTRAINT "PK_settlements" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_settlements_merchant_created" ON "settlements" ("merchant_id", "created_at") `);
        await queryRunner.query(`ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_merchant" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_journal" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_created_by" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        await queryRunner.query(`CREATE TABLE "settlement_items" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "settlement_id" uuid NOT NULL, "ledger_entry_id" uuid NOT NULL, "direction" character varying(6) NOT NULL, "amount" bigint NOT NULL, CONSTRAINT "uq_settlement_items_entry" UNIQUE ("ledger_entry_id"), CONSTRAINT "chk_settlement_items_direction" CHECK (direction IN ('DEBIT', 'CREDIT')), CONSTRAINT "chk_settlement_items_amount" CHECK (amount > 0), CONSTRAINT "PK_settlement_items" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_settlement_items_settlement" ON "settlement_items" ("settlement_id") `);
        await queryRunner.query(`ALTER TABLE "settlement_items" ADD CONSTRAINT "fk_settlement_items_settlement" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "settlement_items" ADD CONSTRAINT "fk_settlement_items_entry" FOREIGN KEY ("ledger_entry_id") REFERENCES "ledger_entries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        // Platform की fee की कमाई (REVENUE)
        await queryRunner.query(`INSERT INTO "ledger_accounts" ("code", "name", "type", "currency", "balance", "is_customer_account")
            VALUES ('PLATFORM_FEE_REVENUE', 'Platform fee revenue', 'REVENUE', 'INR', 0, false)`);

        await queryRunner.query(`INSERT INTO "permissions" ("code", "description") VALUES
            ('settlements:manage', 'Create merchants for settlement and run settlements')`);
        await queryRunner.query(`INSERT INTO "role_permissions" ("role_id", "permission_id")
            SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON (r.code, p.code) IN (
                ('ADMIN', 'settlements:manage'), ('SUPER_ADMIN', 'settlements:manage'))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" = 'settlements:manage'`);
        await queryRunner.query(`DELETE FROM "ledger_accounts" WHERE "code" = 'PLATFORM_FEE_REVENUE' AND NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.ledger_account_id = ledger_accounts.id)`);
        await queryRunner.query(`DROP TABLE "settlement_items"`);
        await queryRunner.query(`DROP TABLE "settlements"`);
        await queryRunner.query(`DROP TABLE "merchants"`);
    }

}
