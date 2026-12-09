import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSystemSettings1796839889526 implements MigrationInterface {
  name = 'CreateSystemSettings1796839889526';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "system_settings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "key" character varying(100) NOT NULL, "value" jsonb NOT NULL, "description" character varying(255), "is_secret" boolean NOT NULL DEFAULT false, "updated_by" uuid, "version" integer NOT NULL DEFAULT '1', CONSTRAINT "chk_system_settings_key_format" CHECK (key ~ '^[a-z][a-z0-9_]*$'), CONSTRAINT "PK_82521f08790d248b2a80cc85d40" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_system_settings_key" ON "system_settings"  ("key") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."uq_system_settings_key"`);
    await queryRunner.query(`DROP TABLE "system_settings"`);
  }
}
