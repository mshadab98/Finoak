import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAccountTables1796902748070 implements MigrationInterface {
    name = 'CreateAccountTables1796902748070'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "ledger_accounts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" character varying(60) NOT NULL, "name" character varying(120) NOT NULL, "type" character varying(20) NOT NULL, "currency" character(3) NOT NULL, "balance" bigint NOT NULL DEFAULT '0', "is_customer_account" boolean NOT NULL DEFAULT false, "version" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_38110ab19259ee2e6cf0adc82c5" UNIQUE ("code"), CONSTRAINT "chk_ledger_accounts_customer_balance" CHECK (is_customer_account = false OR balance >= 0), CONSTRAINT "chk_ledger_accounts_currency" CHECK (currency ~ '^[A-Z]{3}$'), CONSTRAINT "chk_ledger_accounts_type" CHECK (type IN ('ASSET', 'LIABILITY', 'REVENUE', 'EXPENSE', 'EQUITY')), CONSTRAINT "PK_62b34396dda564757cf123fff0e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "accounts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "type" character varying(20) NOT NULL, "account_number" character(14) NOT NULL, "currency" character(3) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'ACTIVE', "status_reason" character varying(500), "closed_at" TIMESTAMP WITH TIME ZONE, "ledger_account_id" uuid NOT NULL, "version" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ffd1ae96513bfb2c6eada0f7d31" UNIQUE ("account_number"), CONSTRAINT "UQ_05c685cedd8bf412f9c4d468e39" UNIQUE ("ledger_account_id"), CONSTRAINT "REL_05c685cedd8bf412f9c4d468e3" UNIQUE ("ledger_account_id"), CONSTRAINT "chk_accounts_status_fields" CHECK ((status = 'ACTIVE' AND status_reason IS NULL AND closed_at IS NULL)
   OR (status = 'FROZEN' AND status_reason IS NOT NULL AND closed_at IS NULL)
   OR (status = 'CLOSED' AND status_reason IS NOT NULL AND closed_at IS NOT NULL)), CONSTRAINT "chk_accounts_currency" CHECK (currency ~ '^[A-Z]{3}$'), CONSTRAINT "chk_accounts_number" CHECK (account_number ~ '^[0-9]{14}$'), CONSTRAINT "chk_accounts_status" CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')), CONSTRAINT "chk_accounts_type" CHECK (type IN ('SAVINGS', 'WALLET', 'MERCHANT')), CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_accounts_user_type_open" ON "accounts"  ("user_id", "type") WHERE status <> 'CLOSED'`);
        await queryRunner.query(`CREATE INDEX "ix_accounts_user_id" ON "accounts"  ("user_id") `);
        await queryRunner.query(`ALTER TABLE "accounts" ADD CONSTRAINT "fk_accounts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "accounts" ADD CONSTRAINT "fk_accounts_ledger_account" FOREIGN KEY ("ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        // नई permissions: accounts देखना (SUPPORT, ADMIN, SUPER_ADMIN) और freeze/unfreeze/close (ADMIN, SUPER_ADMIN)
        await queryRunner.query(`INSERT INTO "permissions" ("code", "description") VALUES
            ('accounts:read', 'View customer bank accounts'),
            ('accounts:manage', 'Freeze, unfreeze or close bank accounts')`);
        await queryRunner.query(`INSERT INTO "role_permissions" ("role_id", "permission_id")
            SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON (r.code, p.code) IN (
                ('SUPPORT', 'accounts:read'),
                ('ADMIN', 'accounts:read'), ('ADMIN', 'accounts:manage'),
                ('SUPER_ADMIN', 'accounts:read'), ('SUPER_ADMIN', 'accounts:manage'))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" IN ('accounts:read', 'accounts:manage')`);
        await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "fk_accounts_ledger_account"`);
        await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "fk_accounts_user"`);
        await queryRunner.query(`DROP INDEX "public"."ix_accounts_user_id"`);
        await queryRunner.query(`DROP INDEX "public"."uq_accounts_user_type_open"`);
        await queryRunner.query(`DROP TABLE "accounts"`);
        await queryRunner.query(`DROP TABLE "ledger_accounts"`);
    }

}
