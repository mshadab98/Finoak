import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRolesAndPermissions1796888104638 implements MigrationInterface {
  name = 'CreateRolesAndPermissions1796888104638';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "permissions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" character varying(100) NOT NULL, "description" character varying(255), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_permissions_code_format" CHECK (code ~ '^[a-z_]+:[a-z_]+$'), CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_permissions_code" ON "permissions"  ("code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "roles" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" character varying(50) NOT NULL, "name" character varying(100) NOT NULL, "description" character varying(255), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_roles_code_format" CHECK (code ~ '^[A-Z][A-Z_]*$'), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_roles_code" ON "roles"  ("code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_roles" ("user_id" uuid NOT NULL, "role_id" uuid NOT NULL, "assigned_by" uuid, "assigned_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_23ed6f04fe43066df08379fd034" PRIMARY KEY ("user_id", "role_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_user_roles_role_id" ON "user_roles"  ("role_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "role_permissions" ("role_id" uuid NOT NULL, "permission_id" uuid NOT NULL, CONSTRAINT "PK_25d24010f53bb80b78e412c9656" PRIMARY KEY ("role_id", "permission_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_178199805b901ccd220ab7740e" ON "role_permissions"  ("role_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_17022daf3f885f7d35423e9971" ON "role_permissions"  ("permission_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "fk_user_roles_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" ADD CONSTRAINT "fk_user_roles_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "fk_role_permissions_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "fk_role_permissions_permission" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    // ---- Seed data (Rule 11: reference data comes from migrations) ----
    await queryRunner.query(`INSERT INTO "roles" ("code", "name", "description") VALUES
            ('CUSTOMER', 'Customer', 'Default role for every signed-up user'),
            ('MERCHANT', 'Merchant', 'Business accepting payments'),
            ('SUPPORT', 'Support', 'Read-only support staff'),
            ('ADMIN', 'Admin', 'Platform administrator'),
            ('SUPER_ADMIN', 'Super Admin', 'Full platform control, grants admin roles')`);
    await queryRunner.query(`INSERT INTO "permissions" ("code", "description") VALUES
            ('users:read', 'List and view users'),
            ('users:block', 'Block and unblock users'),
            ('roles:read', 'List roles and permissions'),
            ('roles:assign', 'Grant and remove roles')`);
    await queryRunner.query(`INSERT INTO "role_permissions" ("role_id", "permission_id")
            SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON (r.code, p.code) IN (
                ('SUPPORT', 'users:read'),
                ('ADMIN', 'users:read'), ('ADMIN', 'users:block'),
                ('ADMIN', 'roles:read'), ('ADMIN', 'roles:assign'),
                ('SUPER_ADMIN', 'users:read'), ('SUPER_ADMIN', 'users:block'),
                ('SUPER_ADMIN', 'roles:read'), ('SUPER_ADMIN', 'roles:assign'))`);
    // Existing users become customers.
    await queryRunner.query(`INSERT INTO "user_roles" ("user_id", "role_id")
            SELECT u.id, r.id FROM "users" u CROSS JOIN "roles" r WHERE r.code = 'CUSTOMER'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Tables are dropped below; their seed rows go with them.
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "fk_role_permissions_permission"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "fk_role_permissions_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "fk_user_roles_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_roles" DROP CONSTRAINT "fk_user_roles_user"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_17022daf3f885f7d35423e9971"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_178199805b901ccd220ab7740e"`,
    );
    await queryRunner.query(`DROP TABLE "role_permissions"`);
    await queryRunner.query(`DROP INDEX "public"."ix_user_roles_role_id"`);
    await queryRunner.query(`DROP TABLE "user_roles"`);
    await queryRunner.query(`DROP INDEX "public"."uq_roles_code"`);
    await queryRunner.query(`DROP TABLE "roles"`);
    await queryRunner.query(`DROP INDEX "public"."uq_permissions_code"`);
    await queryRunner.query(`DROP TABLE "permissions"`);
  }
}
