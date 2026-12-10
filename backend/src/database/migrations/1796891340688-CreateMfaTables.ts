import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateMfaTables1796891340688 implements MigrationInterface {
    name = 'CreateMfaTables1796891340688'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "mfa_totp" ("user_id" character varying(128) NOT NULL, "secret" text NOT NULL, "confirmed" boolean NOT NULL, "pending_secret" text, "last_used_step" bigint, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_33e55535b96c5ee98c7d8ac47a1" PRIMARY KEY ("user_id"))`);
        await queryRunner.query(`CREATE TABLE "mfa_recovery_codes" ("user_id" character varying(128) NOT NULL, "code_hash" character varying(255) NOT NULL, CONSTRAINT "PK_7456255c55d67d6ec629dc6ea78" PRIMARY KEY ("user_id", "code_hash"))`);
        await queryRunner.query(`CREATE TABLE "mfa_failures" ("id" BIGSERIAL NOT NULL, "user_id" character varying(128) NOT NULL, "at_ms" bigint NOT NULL, CONSTRAINT "PK_8632655ee5490ea90e7cb81e956" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_mfa_failures_user_id_at" ON "mfa_failures"  ("user_id", "at_ms") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."ix_mfa_failures_user_id_at"`);
        await queryRunner.query(`DROP TABLE "mfa_failures"`);
        await queryRunner.query(`DROP TABLE "mfa_recovery_codes"`);
        await queryRunner.query(`DROP TABLE "mfa_totp"`);
    }

}
