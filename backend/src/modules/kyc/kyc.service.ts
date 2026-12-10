import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import type { ReadStream } from 'node:fs';
import { DataSource, QueryFailedError } from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { countUpdatedRows } from '../../common/utils/count-updated-rows.js';
import { KycCipher, maskNumber } from './kyc-cipher.js';
import { KycFileStorage } from './kyc-file-storage.js';
import { detectFileType } from './kyc-file-type.js';
import {
  KycLevel,
  KycStatus,
  KycSubjectType,
  MAX_FILE_BYTES,
} from './kyc.constants.js';
import { KycPolicy } from './kyc.policy.js';
import type { SubmitKycDto } from './dto/kyc.dto.js';

/** Upload हुई file (multer से)। */
export interface UploadedKycFile {
  buffer: Buffer;
  size: number;
}

/** User को दिखने वाली request (reviewer की id नहीं)। */
export interface MyKycRequest {
  id: string;
  level: string;
  status: string;
  rejectionReason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

/** User की KYC हालत। */
export interface MyKycStatus {
  approvedLevel: string;
  latestRequest: MyKycRequest | null;
}

/** Admin को दिखने वाली request। */
export interface AdminKycRequest {
  id: string;
  subjectType: string;
  subjectId: string;
  level: string;
  status: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  submittedAt: string;
}

/** Admin को दिखने वाला document: number सिर्फ masked। */
export interface AdminKycDocument {
  id: string;
  documentType: string;
  numberMasked: string;
  mimeType: string;
  sizeBytes: number;
  fileSha256: string;
  uploadedAt: string;
}

/** DB से आई request row। */
interface RequestRow {
  id: string;
  subject_type: string;
  subject_id: string;
  level: string;
  status: string;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  rejection_reason: string | null;
  created_at: Date;
}

/** DB से आई document row। */
interface DocumentRow {
  id: string;
  doc_type: string;
  number_masked: string;
  mime_type: string;
  size_bytes: number;
  file_sha256: string;
  created_at: Date;
  storage_key: string;
}

const REQUEST_COLUMNS = `id, subject_type, subject_id, level, status, reviewed_by,
  reviewed_at, rejection_reason, created_at`;

/**
 * KYC: user documents भेजता है, admin approve या reject करता है।
 *
 * Rules:
 *  - 16: सिर्फ dummy documents (number "DUMMY-" से शुरू, DTO में जाँच)
 *  - 12: document number encrypt होकर रहता है; API में सिर्फ masked; log में कभी नहीं
 *  - 10: admin अपनी KYC approve नहीं कर सकता; permission अलग से
 *  - 08: एक request दो बार review नहीं हो सकती (conditional UPDATE),
 *        एक user की एक समय में एक ही PENDING request (unique index)
 */
@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);
  private readonly cipher: KycCipher;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly fileStorage: KycFileStorage,
    private readonly authorizationService: AuthorizationService,
    config: ConfigService,
  ) {
    this.cipher = new KycCipher(config.getOrThrow<string>('kyc.encryptionKey'));
  }

  // ---------------- User ----------------

  /** User की KYC हालत: कौन सा level approved है और आख़िरी request। */
  async getMyStatus(userId: string): Promise<MyKycStatus> {
    const approvedLevel = await this.findApprovedLevel(userId);

    const rows: RequestRow[] = await this.dataSource.query(
      `SELECT ${REQUEST_COLUMNS} FROM kyc_requests
        WHERE subject_type = $1 AND subject_id = $2
        ORDER BY created_at DESC LIMIT 1`,
      [KycSubjectType.User, userId],
    );

    let latestRequest: MyKycRequest | null = null;
    if (rows.length > 0) {
      const row = rows[0];
      latestRequest = {
        id: row.id,
        level: row.level,
        status: row.status,
        rejectionReason: row.rejection_reason,
        submittedAt: new Date(row.created_at).toISOString(),
        reviewedAt: toIsoOrNull(row.reviewed_at),
      };
    }

    return { approvedLevel: approvedLevel, latestRequest: latestRequest };
  }

  /** User KYC भेजता है: एक document + file। */
  async submit(
    userId: string,
    body: SubmitKycDto,
    file: UploadedKycFile | undefined,
  ): Promise<MyKycRequest> {
    // 1. File जाँचो
    if (file === undefined) {
      throw new BadRequestException('file is required');
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('file must be between 1 byte and 2 MB');
    }
    const fileType = detectFileType(file.buffer);
    if (fileType === null) {
      throw new BadRequestException('Only PDF, PNG or JPEG files are allowed');
    }

    // 2. ये level पहले से approved है?
    const approvedLevel = await this.findApprovedLevel(userId);
    if (approvedLevel === KycLevel.Full) {
      throw new ConflictException('KYC is already fully approved');
    }
    if (approvedLevel === KycLevel.Min && body.level === KycLevel.Min) {
      throw new ConflictException('This KYC level is already approved');
    }

    // 3. File private folder में रखो
    const storageKey = await this.fileStorage.save(file.buffer, fileType.extension);

    // 4. DB में request + document, एक ही transaction में
    const requestId = randomUUID();
    const documentId = randomUUID();
    const fileSha256 = createHash('sha256').update(file.buffer).digest('hex');
    const numberEncrypted = this.cipher.encrypt(body.documentNumber, documentId);
    const numberMasked = maskNumber(body.documentNumber);

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.query(
          `INSERT INTO kyc_requests (id, subject_type, subject_id, level, status)
           VALUES ($1, $2, $3, $4, 'PENDING')`,
          [requestId, KycSubjectType.User, userId, body.level],
        );
        await manager.query(
          `INSERT INTO kyc_documents
             (id, kyc_request_id, doc_type, storage_key, file_sha256,
              mime_type, size_bytes, number_encrypted, number_masked)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            documentId,
            requestId,
            body.documentType,
            storageKey,
            fileSha256,
            fileType.mimeType,
            file.size,
            numberEncrypted,
            numberMasked,
          ],
        );
      });
    } catch (error) {
      // DB में save नहीं हुआ तो file भी हटा दो (कचरा न बचे)
      await this.fileStorage.remove(storageKey);
      if (isUniqueViolation(error)) {
        throw new ConflictException('A KYC request is already pending');
      }
      throw error;
    }

    this.logger.log(`KYC request ${requestId} submitted (${body.level})`);

    return {
      id: requestId,
      level: body.level,
      status: KycStatus.Pending,
      rejectionReason: null,
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };
  }

  // ---------------- Admin ----------------

  /** Requests की list। PENDING वाली पुरानी पहले (queue की तरह)। */
  async list(status: KycStatus | undefined): Promise<AdminKycRequest[]> {
    let rows: RequestRow[];
    if (status === undefined) {
      rows = await this.dataSource.query(
        `SELECT ${REQUEST_COLUMNS} FROM kyc_requests
          ORDER BY created_at DESC LIMIT 100`,
      );
    } else if (status === KycStatus.Pending) {
      rows = await this.dataSource.query(
        `SELECT ${REQUEST_COLUMNS} FROM kyc_requests
          WHERE status = $1 ORDER BY created_at ASC LIMIT 100`,
        [status],
      );
    } else {
      rows = await this.dataSource.query(
        `SELECT ${REQUEST_COLUMNS} FROM kyc_requests
          WHERE status = $1 ORDER BY created_at DESC LIMIT 100`,
        [status],
      );
    }

    const result: AdminKycRequest[] = [];
    for (const row of rows) {
      result.push(toAdminRequest(row));
    }
    return result;
  }

  /** एक request और उसके documents (number masked)। */
  async get(
    requestId: string,
  ): Promise<{ request: AdminKycRequest; documents: AdminKycDocument[] }> {
    const request = await this.findRequest(requestId);

    const rows: DocumentRow[] = await this.dataSource.query(
      `SELECT id, doc_type, number_masked, mime_type, size_bytes, file_sha256,
              created_at, storage_key
         FROM kyc_documents WHERE kyc_request_id = $1 ORDER BY created_at`,
      [requestId],
    );

    const documents: AdminKycDocument[] = [];
    for (const row of rows) {
      documents.push({
        id: row.id,
        documentType: row.doc_type,
        numberMasked: row.number_masked,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        fileSha256: row.file_sha256,
        uploadedAt: new Date(row.created_at).toISOString(),
      });
    }

    return { request: request, documents: documents };
  }

  /** Document की file खोलो (admin देखने के लिए)। */
  async openDocument(
    documentId: string,
  ): Promise<{ stream: ReadStream; mimeType: string; fileName: string }> {
    const rows: DocumentRow[] = await this.dataSource.query(
      `SELECT id, storage_key, mime_type FROM kyc_documents WHERE id = $1`,
      [documentId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('Document not found');
    }
    const row = rows[0];
    return {
      stream: this.fileStorage.open(row.storage_key),
      mimeType: row.mime_type,
      fileName: row.storage_key,
    };
  }

  /** Request approve करो। */
  async approve(admin: AuthUser, requestId: string): Promise<AdminKycRequest> {
    const request = await this.findRequest(requestId);
    await this.authorizationService.authorize(
      KycPolicy,
      'reviewRequest',
      admin,
      { subjectId: request.subjectId },
    );

    // सिर्फ PENDING हो तभी बदलो — दो admins एक साथ करें तो एक ही जीतेगा
    const result: unknown[] = await this.dataSource.query(
      `UPDATE kyc_requests
          SET status = 'APPROVED', reviewed_by = $2, reviewed_at = now(),
              updated_at = now()
        WHERE id = $1 AND status = 'PENDING'
        RETURNING id`,
      [requestId, admin.id],
    );
    if (countUpdatedRows(result) === 0) {
      throw new ConflictException('KYC request is already reviewed');
    }

    this.logger.log(`KYC request ${requestId} approved`);
    return this.findRequest(requestId);
  }

  /** Request reject करो (कारण के साथ)। */
  async reject(
    admin: AuthUser,
    requestId: string,
    reason: string,
  ): Promise<AdminKycRequest> {
    const request = await this.findRequest(requestId);
    await this.authorizationService.authorize(
      KycPolicy,
      'reviewRequest',
      admin,
      { subjectId: request.subjectId },
    );

    const result: unknown[] = await this.dataSource.query(
      `UPDATE kyc_requests
          SET status = 'REJECTED', reviewed_by = $2, reviewed_at = now(),
              rejection_reason = $3, updated_at = now()
        WHERE id = $1 AND status = 'PENDING'
        RETURNING id`,
      [requestId, admin.id, reason],
    );
    if (countUpdatedRows(result) === 0) {
      throw new ConflictException('KYC request is already reviewed');
    }

    this.logger.log(`KYC request ${requestId} rejected`);
    return this.findRequest(requestId);
  }

  // ---------------- Helpers ----------------

  /** User का सबसे बड़ा approved level: FULL, MIN या NONE। */
  private async findApprovedLevel(userId: string): Promise<string> {
    const rows: { level: string }[] = await this.dataSource.query(
      `SELECT DISTINCT level FROM kyc_requests
        WHERE subject_type = $1 AND subject_id = $2 AND status = 'APPROVED'`,
      [KycSubjectType.User, userId],
    );

    let hasMin = false;
    for (const row of rows) {
      if (row.level === KycLevel.Full) {
        return KycLevel.Full;
      }
      if (row.level === KycLevel.Min) {
        hasMin = true;
      }
    }
    if (hasMin) {
      return KycLevel.Min;
    }
    return 'NONE';
  }

  /** Id से request ढूँढो; न मिले तो 404। */
  private async findRequest(requestId: string): Promise<AdminKycRequest> {
    const rows: RequestRow[] = await this.dataSource.query(
      `SELECT ${REQUEST_COLUMNS} FROM kyc_requests WHERE id = $1`,
      [requestId],
    );
    if (rows.length === 0) {
      throw new NotFoundException('KYC request not found');
    }
    return toAdminRequest(rows[0]);
  }
}

/** DB row → admin वाला object। */
function toAdminRequest(row: RequestRow): AdminKycRequest {
  return {
    id: row.id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    level: row.level,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: toIsoOrNull(row.reviewed_at),
    rejectionReason: row.rejection_reason,
    submittedAt: new Date(row.created_at).toISOString(),
  };
}

/** Date हो तो ISO text, नहीं तो null। */
function toIsoOrNull(value: Date | null): string | null {
  if (value === null) {
    return null;
  }
  return new Date(value).toISOString();
}

/** क्या ये "unique वाली row पहले से है" error है (Postgres 23505)? */
function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string };
  return driverError.code === '23505';
}
