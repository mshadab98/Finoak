import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/user.entity.js';

/**
 * एक KYC request: user ने documents भेजे, admin approve/reject करेगा।
 * एक subject की एक समय में सिर्फ एक PENDING request (partial unique index)।
 */
@Entity('kyc_requests')
@Index('ix_kyc_requests_status_created_at', ['status', 'createdAt'])
@Index('ix_kyc_requests_subject', ['subjectType', 'subjectId'])
@Index('uq_kyc_requests_one_pending', ['subjectType', 'subjectId'], {
  unique: true,
  where: `status = 'PENDING'`,
})
@Check('chk_kyc_requests_subject_type', `subject_type IN ('USER', 'MERCHANT')`)
@Check('chk_kyc_requests_level', `level IN ('MIN', 'FULL')`)
@Check(
  'chk_kyc_requests_status',
  `status IN ('PENDING', 'APPROVED', 'REJECTED')`,
)
@Check(
  'chk_kyc_requests_review',
  `(status = 'PENDING' AND reviewed_by IS NULL AND reviewed_at IS NULL AND rejection_reason IS NULL)
   OR (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND rejection_reason IS NULL)
   OR (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND rejection_reason IS NOT NULL)`,
)
export class KycRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'subject_type', type: 'varchar', length: 20 })
  subjectType: string;

  @Column({ name: 'subject_id', type: 'uuid' })
  subjectId: string;

  @Column({ type: 'varchar', length: 10 })
  level: string;

  @Column({ type: 'varchar', length: 20, default: 'PENDING' })
  status: string;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  /** Approve/reject करने वाला admin (users table से जुड़ा)। */
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reviewed_by',
    foreignKeyConstraintName: 'fk_kyc_requests_reviewed_by',
  })
  reviewer?: User;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({
    name: 'rejection_reason',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  rejectionReason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * Request के साथ भेजा गया एक document।
 * File DB में नहीं — private folder में, यहाँ सिर्फ उसकी key।
 * Number encrypt होकर रहता है; दिखाने के लिए सिर्फ masked रूप (Rule 12)।
 */
@Entity('kyc_documents')
@Index('ix_kyc_documents_request_id', ['kycRequestId'])
@Check(
  'chk_kyc_documents_doc_type',
  `doc_type IN ('AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE')`,
)
@Check('chk_kyc_documents_size', `size_bytes > 0 AND size_bytes <= 2097152`)
export class KycDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'kyc_request_id', type: 'uuid' })
  kycRequestId: string;

  @ManyToOne(() => KycRequest, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'kyc_request_id',
    foreignKeyConstraintName: 'fk_kyc_documents_request',
  })
  kycRequest?: KycRequest;

  @Column({ name: 'doc_type', type: 'varchar', length: 30 })
  docType: string;

  @Column({ name: 'storage_key', type: 'varchar', length: 100, unique: true })
  storageKey: string;

  @Column({ name: 'file_sha256', type: 'char', length: 64 })
  fileSha256: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 50 })
  mimeType: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes: number;

  @Column({ name: 'number_encrypted', type: 'text' })
  numberEncrypted: string;

  @Column({ name: 'number_masked', type: 'varchar', length: 40 })
  numberMasked: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
