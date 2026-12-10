import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type MfaStore,
  type TotpRecord,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { countUpdatedRows } from '../../common/utils/count-updated-rows.js';

/** mfa_totp table की एक row। */
interface TotpRow {
  secret: string;
  confirmed: boolean;
  pending_secret: string | null;
  last_used_step: string | null;
}

/**
 * MFA का data PostgreSQL में रखता है।
 *
 * NestJS का MFA service सारा logic करता है (code बनाना, मिलाना, lock)।
 * ये class सिर्फ save और पढ़ने का काम करती है।
 *
 * ज़रूरी: कुछ methods एक ही query में लिखते हैं (पहले पढ़ो फिर लिखो नहीं),
 * ताकि एक साथ आई कई requests भी कोई code दो बार इस्तेमाल न कर सकें।
 */
@Injectable()
export class TypeOrmMfaStore implements MfaStore {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    storage?: AuthenticationStorage,
  ) {
    // App में register होता है; tests इसे बिना storage के बनाते हैं।
    if (storage) {
      storage.registerSource({ mfa: this });
    }
  }

  /** User का authenticator पढ़ो। न हो तो undefined। */
  async getTotp(userId: string): Promise<TotpRecord | undefined> {
    const rows: TotpRow[] = await this.dataSource.query(
      `SELECT secret, confirmed, pending_secret, last_used_step
         FROM mfa_totp WHERE user_id = $1`,
      [userId],
    );

    if (rows.length === 0) {
      return undefined;
    }
    const row = rows[0];

    const record: TotpRecord = {
      secret: row.secret,
      confirmed: row.confirmed,
    };
    if (row.pending_secret !== null) {
      record.pendingSecret = row.pending_secret;
    }
    if (row.last_used_step !== null) {
      record.lastUsedStep = Number(row.last_used_step);
    }
    return record;
  }

  /**
   * Authenticator save करो (या null हो तो हटाओ)।
   * last_used_step कभी कम नहीं होता (GREATEST), ताकि पुराना code दोबारा न खुले।
   */
  async saveTotp(userId: string, record: TotpRecord | null): Promise<void> {
    if (record === null) {
      await this.dataSource.query(`DELETE FROM mfa_totp WHERE user_id = $1`, [
        userId,
      ]);
      return;
    }

    let pendingSecret: string | null = null;
    if (record.pendingSecret) {
      pendingSecret = record.pendingSecret;
    }

    let lastUsedStep: number | null = null;
    if (record.lastUsedStep !== undefined) {
      lastUsedStep = record.lastUsedStep;
    }

    await this.dataSource.query(
      `INSERT INTO mfa_totp (user_id, secret, confirmed, pending_secret, last_used_step, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (user_id) DO UPDATE SET
         secret = EXCLUDED.secret,
         confirmed = EXCLUDED.confirmed,
         pending_secret = EXCLUDED.pending_secret,
         last_used_step = GREATEST(mfa_totp.last_used_step, EXCLUDED.last_used_step),
         updated_at = now()`,
      [userId, record.secret, record.confirmed, pendingSecret, lastUsedStep],
    );
  }

  /**
   * एक time-step को "इस्तेमाल हो गया" mark करो।
   * true सिर्फ तब, जब step पिछले वाले से नया हो — इसलिए एक code एक ही बार चलता है।
   */
  async claimTotpStep(userId: string, step: number): Promise<boolean> {
    const result: unknown[] = await this.dataSource.query(
      `UPDATE mfa_totp SET last_used_step = $2, updated_at = now()
        WHERE user_id = $1
          AND (last_used_step IS NULL OR last_used_step < $2)
        RETURNING user_id`,
      [userId, step],
    );
    return countUpdatedRows(result) === 1;
  }

  /** पुराने recovery codes हटाकर नए hashes save करो। */
  async saveRecoveryCodes(userId: string, hashes: string[]): Promise<void> {
    await this.dataSource.transaction(async (transaction) => {
      await transaction.query(
        `DELETE FROM mfa_recovery_codes WHERE user_id = $1`,
        [userId],
      );
      for (const hash of hashes) {
        await transaction.query(
          `INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
          [userId, hash],
        );
      }
    });
  }

  /** एक recovery code इस्तेमाल करो (हटा दो)। true = इसी call ने हटाया। */
  async consumeRecoveryCode(userId: string, hash: string): Promise<boolean> {
    const result: unknown[] = await this.dataSource.query(
      `DELETE FROM mfa_recovery_codes
        WHERE user_id = $1 AND code_hash = $2
        RETURNING code_hash`,
      [userId, hash],
    );
    return countUpdatedRows(result) === 1;
  }

  /** कितने recovery codes बचे हैं। */
  async countRecoveryCodes(userId: string): Promise<number> {
    const rows: { total: string }[] = await this.dataSource.query(
      `SELECT count(*) AS total FROM mfa_recovery_codes WHERE user_id = $1`,
      [userId],
    );
    return Number(rows[0].total);
  }

  /**
   * एक गलत कोशिश दर्ज करो, फिर पिछले windowMs में कुल गलत कोशिशें गिनो।
   * पहले दर्ज, फिर गिनती — ताकि एक साथ आए कई अंदाज़े lock से न बच सकें।
   */
  async recordMfaFailure(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    await this.dataSource.query(
      `INSERT INTO mfa_failures (user_id, at_ms) VALUES ($1, $2)`,
      [userId, now],
    );
    return this.countMfaFailures(userId, windowMs, now);
  }

  /** पिछले windowMs में कितनी गलत कोशिशें हुईं। */
  async countMfaFailures(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    const windowStart = now - windowMs;
    const rows: { total: string }[] = await this.dataSource.query(
      `SELECT count(*) AS total FROM mfa_failures
        WHERE user_id = $1 AND at_ms > $2 AND at_ms <= $3`,
      [userId, windowStart, now],
    );
    return Number(rows[0].total);
  }

  /** सही code के बाद गलत कोशिशों की गिनती साफ़। */
  async clearMfaFailures(userId: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM mfa_failures WHERE user_id = $1`, [
      userId,
    ]);
  }
}
