import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuthTables1796887448416 implements MigrationInterface {
  name = 'CreateAuthTables1796887448416';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "email" character varying(254) NOT NULL, "password_hash" character varying(255) NOT NULL, "full_name" character varying(100) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'ACTIVE', "failed_login_count" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "last_login_at" TIMESTAMP WITH TIME ZONE, "version" integer NOT NULL DEFAULT '1', CONSTRAINT "chk_users_status" CHECK (status IN ('ACTIVE', 'BLOCKED', 'CLOSED')), CONSTRAINT "chk_users_failed_login_count" CHECK (failed_login_count >= 0), CONSTRAINT "chk_users_email_lowercase" CHECK (email = lower(email)), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email" ON "users"  ("email") `,
    );
    await queryRunner.query(
      `CREATE TABLE "login_attempts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email_hash" character(64) NOT NULL, "ip" character varying(45), "success" boolean NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_070e613c8f768b1a70742705c5b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_login_attempts_ip_created_at" ON "login_attempts"  ("ip", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_login_attempts_email_hash_created_at" ON "login_attempts"  ("email_hash", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" character varying(128) NOT NULL, "family_id" character varying(128) NOT NULL, "user_id" character varying(128) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "family_expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "claims" jsonb, CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_tokens_family_expires_at" ON "refresh_tokens"  ("family_expires_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_tokens_family_id" ON "refresh_tokens"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_tokens_user_id" ON "refresh_tokens"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_token_revocations" ("family_id" character varying(128) NOT NULL, "user_id" character varying(128), "revoked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "family_expires_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_cee118a8922d3cb9e01db2e402d" PRIMARY KEY ("family_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_refresh_token_revocations_user_id" ON "refresh_token_revocations"  ("user_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."ix_refresh_token_revocations_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_token_revocations"`);
    await queryRunner.query(`DROP INDEX "public"."ix_refresh_tokens_user_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."ix_refresh_tokens_family_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_refresh_tokens_family_expires_at"`,
    );
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(
      `DROP INDEX "public"."ix_login_attempts_email_hash_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_login_attempts_ip_created_at"`,
    );
    await queryRunner.query(`DROP TABLE "login_attempts"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
