import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';

/** पहले से पूरी हुई request का सहेजा हुआ जवाब। */
export interface StoredResponse {
  code: number;
  body: unknown;
}

/** Key कितनी देर याद रहती है। */
const KEY_LIFETIME_HOURS = 24;

/** Header में key: 8 से 100 अक्षर, सिर्फ letters, अंक, - और _। */
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;

/**
 * Idempotency (Rule 06)।
 *
 * तरीका:
 *  1. Transaction से पहले: key पहले से है? वही body → पुराना जवाब; दूसरी body → 409।
 *  2. पैसे वाले transaction के अंदर: key + जवाब INSERT (पैसा गया तो key भी, वरना कुछ नहीं)।
 *  3. एक साथ दो एक जैसी requests: दूसरी का INSERT unique index पर रुकता है;
 *     पहली commit हुई तो दूसरी को unique violation → caller फिर से find() करके पुराना जवाब लौटाता है।
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Key का format जाँचो। */
  isValidKey(key: string | undefined): boolean {
    if (key === undefined) {
      return false;
    }
    return KEY_PATTERN.test(key);
  }

  /** Request का fingerprint: SHA-256 (keys को क्रम में रखकर, ताकि क्रम बदलने से फ़र्क न पड़े)। */
  hashRequest(operation: string, body: unknown): string {
    const canonical = operation + '\n' + canonicalJson(body);
    return createHash('sha256').update(canonical).digest('hex');
  }

  /**
   * पहले की request ढूँढो।
   *  - नहीं मिली → null (आगे बढ़ो)
   *  - मिली पर hash अलग → 409
   *  - मिली और पूरी → उसका जवाब
   */
  async find(scope: string, key: string, requestHash: string): Promise<StoredResponse | null> {
    const rows: {
      request_hash: string;
      status: string;
      response_code: number | null;
      response_body: unknown;
      expired: boolean;
    }[] = await this.dataSource.query(
      `SELECT request_hash, status, response_code, response_body, expires_at < now() AS expired
         FROM idempotency_keys WHERE scope = $1 AND key = $2`,
      [scope, key],
    );
    if (rows.length === 0) {
      return null;
    }
    const row = rows[0];
    if (row.expired) {
      // पुरानी key: हटाकर नई request की तरह चलो
      await this.dataSource.query(
        `DELETE FROM idempotency_keys WHERE scope = $1 AND key = $2 AND expires_at < now()`,
        [scope, key],
      );
      return null;
    }
    if (row.request_hash !== requestHash) {
      throw new ConflictException(
        'This Idempotency-Key was already used with a different request',
      );
    }
    if (row.status !== 'COMPLETED' || row.response_code === null) {
      throw new ConflictException('A request with this Idempotency-Key is still processing');
    }
    return { code: row.response_code, body: row.response_body };
  }

  /**
   * Expire हो चुकी keys हटाओ (हर घंटे)। ये ledger नहीं है, इसलिए DELETE ठीक है।
   * एक बार में 5000 तक — बड़ा lock नहीं।
   */
  @Cron(CronExpression.EVERY_HOUR, { name: 'idempotency-cleanup' })
  async deleteExpired(): Promise<number> {
    const deleted: unknown = await this.dataSource.query(
      `DELETE FROM idempotency_keys
        WHERE id IN (SELECT id FROM idempotency_keys WHERE expires_at < now() LIMIT 5000)`,
    );
    let count = 0;
    if (Array.isArray(deleted) && deleted.length === 2 && typeof deleted[1] === 'number') {
      count = deleted[1];
    }
    if (count > 0) {
      this.logger.log(`Removed ${count} expired idempotency keys`);
    }
    return count;
  }

  /** Transaction के अंदर: key और उसका जवाब सहेजो। */
  async saveInTransaction(
    manager: EntityManager,
    scope: string,
    key: string,
    requestHash: string,
    response: StoredResponse,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO idempotency_keys
         (scope, key, request_hash, status, response_code, response_body, expires_at)
       VALUES ($1, $2, $3, 'COMPLETED', $4, $5, now() + make_interval(hours => $6))`,
      [scope, key, requestHash, response.code, JSON.stringify(response.body), KEY_LIFETIME_HOURS],
    );
  }
}

/** JSON जिसमें object की keys हमेशा a-z क्रम में हों। */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const text = JSON.stringify(value);
    if (text === undefined) {
      return 'null';
    }
    return text;
  }
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (const item of value) {
      parts.push(canonicalJson(item));
    }
    return '[' + parts.join(',') + ']';
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const parts: string[] = [];
  for (const key of keys) {
    if (record[key] === undefined) {
      continue;
    }
    parts.push(JSON.stringify(key) + ':' + canonicalJson(record[key]));
  }
  return '{' + parts.join(',') + '}';
}
