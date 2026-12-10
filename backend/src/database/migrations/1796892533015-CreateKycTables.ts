import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateKycTables1796892533015 implements MigrationInterface {
    name = 'CreateKycTables1796892533015'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "kyc_requests" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "subject_type" character varying(20) NOT NULL, "subject_id" uuid NOT NULL, "level" character varying(10) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "reviewed_by" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, "rejection_reason" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "chk_kyc_requests_review" CHECK ((status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND rejection_reason IS NULL)
   OR (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND rejection_reason IS NULL)
   OR (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND rejection_reason IS NOT NULL)), CONSTRAINT "chk_kyc_requests_status" CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')), CONSTRAINT "chk_kyc_requests_level" CHECK (level IN ('MIN', 'FULL')), CONSTRAINT "chk_kyc_requests_subject_type" CHECK (subject_type IN ('USER', 'MERCHANT')), CONSTRAINT "PK_ce187720ec0f6c6369db339785c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_kyc_requests_one_pending" ON "kyc_requests"  ("subject_type", "subject_id") WHERE status = 'PENDING'`);
        await queryRunner.query(`CREATE INDEX "ix_kyc_requests_subject" ON "kyc_requests"  ("subject_type", "subject_id") `);
        await queryRunner.query(`CREATE INDEX "ix_kyc_requests_status_created_at" ON "kyc_requests"  ("status", "created_at") `);
        await queryRunner.query(`CREATE TABLE "kyc_documents" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "kyc_request_id" uuid NOT NULL, "doc_type" character varying(30) NOT NULL, "storage_key" character varying(100) NOT NULL, "file_sha256" character(64) NOT NULL, "mime_type" character varying(50) NOT NULL, "size_bytes" integer NOT NULL, "number_encrypted" text NOT NULL, "number_masked" character varying(40) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_dd2acd568c61a21b640afa68462" UNIQUE ("storage_key"), CONSTRAINT "chk_kyc_documents_size" CHECK (size_bytes > 0 AND size_bytes <= 2097152), CONSTRAINT "chk_kyc_documents_doc_type" CHECK (doc_type IN ('AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE')), CONSTRAINT "PK_02e49877f1578e6285f84e57ab6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "ix_kyc_documents_request_id" ON "kyc_documents"  ("kyc_request_id") `);
        await queryRunner.query(`ALTER TABLE "kyc_requests" ADD CONSTRAINT "fk_kyc_requests_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "kyc_documents" ADD CONSTRAINT "fk_kyc_documents_request" FOREIGN KEY ("kyc_request_id") REFERENCES "kyc_requests"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        // नई permissions: KYC देखना (SUPPORT, ADMIN, SUPER_ADMIN) और approve/reject (ADMIN, SUPER_ADMIN)
        await queryRunner.query(`INSERT INTO "permissions" ("code", "description") VALUES
            ('kyc:read', 'View KYC requests and documents'),
            ('kyc:review', 'Approve or reject KYC requests')`);
        await queryRunner.query(`INSERT INTO "role_permissions" ("role_id", "permission_id")
            SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON (r.code, p.code) IN (
                ('SUPPORT', 'kyc:read'),
                ('ADMIN', 'kyc:read'), ('ADMIN', 'kyc:review'),
                ('SUPER_ADMIN', 'kyc:read'), ('SUPER_ADMIN', 'kyc:review'))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" IN ('kyc:read', 'kyc:review')`);
        await queryRunner.query(`ALTER TABLE "kyc_documents" DROP CONSTRAINT "fk_kyc_documents_request"`);
        await queryRunner.query(`ALTER TABLE "kyc_requests" DROP CONSTRAINT "fk_kyc_requests_reviewed_by"`);
        await queryRunner.query(`DROP INDEX "public"."ix_kyc_documents_request_id"`);
        await queryRunner.query(`DROP TABLE "kyc_documents"`);
        await queryRunner.query(`DROP INDEX "public"."ix_kyc_requests_status_created_at"`);
        await queryRunner.query(`DROP INDEX "public"."ix_kyc_requests_subject"`);
        await queryRunner.query(`DROP INDEX "public"."uq_kyc_requests_one_pending"`);
        await queryRunner.query(`DROP TABLE "kyc_requests"`);
    }

}
