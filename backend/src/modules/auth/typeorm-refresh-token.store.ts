import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { countUpdatedRows } from '../../common/utils/count-updated-rows.js';

/** refresh_tokens table की एक row, जैसी DB से आती है। */
interface RefreshTokenRow {
  id: string;
  family_id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  family_expires_at: Date;
  used_at: Date | null;
  claims: Record<string, unknown> | null;
}

/**
 * Refresh tokens को PostgreSQL में रखता है (memory में नहीं), ताकि server
 * restart होने पर भी लोग logged in रहें।
 *
 * शब्द:
 *  - token id = token का SHA-256 hash (असली token कभी save नहीं होता)
 *  - family   = एक login से बने सारे tokens (हर refresh पर नया token, family वही)
 *  - revoke   = family बंद करना, उसके सारे tokens बेकार
 */
@Injectable()
export class TypeOrmRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    storage?: AuthenticationStorage,
  ) {
    // App में ये store register होता है; tests इसे बिना storage के बनाते हैं।
    if (storage) {
      storage.registerSource({ refreshTokens: this });
    }
  }

  /** Token id से token निकालो। न मिले तो undefined। */
  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const rows: RefreshTokenRow[] = await this.dataSource.query(
      `SELECT * FROM refresh_tokens WHERE id = $1`,
      [id],
    );

    if (rows.length === 0) {
      return undefined;
    }
    const row = rows[0];

    const record: RefreshTokenRecord = {
      id: row.id,
      familyId: row.family_id,
      userId: row.user_id,
      createdAt: new Date(row.created_at),
      expiresAt: new Date(row.expires_at),
      familyExpiresAt: new Date(row.family_expires_at),
    };
    if (row.used_at !== null) {
      record.usedAt = new Date(row.used_at);
    }
    if (row.claims !== null) {
      record.claims = row.claims;
    }
    return record;
  }

  /** नया token save करो, और पुराने expire हो चुके tokens साफ़ करो। */
  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    let usedAt: Date | null = null;
    if (record.usedAt) {
      usedAt = record.usedAt;
    }

    let claimsJson: string | null = null;
    if (record.claims) {
      claimsJson = JSON.stringify(record.claims);
    }

    await this.dataSource.query(
      `INSERT INTO refresh_tokens
         (id, family_id, user_id, created_at, expires_at, family_expires_at, used_at, claims)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        record.id,
        record.familyId,
        record.userId,
        record.createdAt,
        record.expiresAt,
        record.familyExpiresAt,
        usedAt,
        claimsJson,
      ],
    );

    // सफ़ाई: जिन families की पूरी उम्र खत्म हो गई, उन्हें हटाओ
    const now = record.createdAt;
    await this.dataSource.query(
      `DELETE FROM refresh_tokens WHERE family_expires_at < $1`,
      [now],
    );
    await this.dataSource.query(
      `DELETE FROM refresh_token_revocations WHERE family_expires_at < $1`,
      [now],
    );
  }

  /**
   * Token को "इस्तेमाल हो गया" mark करो।
   * true  = अभी हमने mark किया (पहली बार इस्तेमाल)।
   * false = पहले से इस्तेमाल हो चुका था → चोरी का शक।
   *
   * ये एक ही UPDATE query है (पहले पढ़ो फिर लिखो नहीं), ताकि दो requests
   * एक साथ आएं तो भी सिर्फ एक ही जीते।
   */
  async markRefreshTokenUsed(id: string, usedAt: Date): Promise<boolean> {
    const result: unknown[] = await this.dataSource.query(
      `UPDATE refresh_tokens SET used_at = $2
        WHERE id = $1 AND used_at IS NULL
        RETURNING id`,
      [id, usedAt],
    );
    const updatedCount = countUpdatedRows(result);
    return updatedCount === 1;
  }

  /** एक family (एक login) बंद करो। बाद में बने tokens भी बंद रहेंगे। */
  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO refresh_token_revocations (family_id, user_id, family_expires_at)
       SELECT $1::varchar, max(user_id), max(family_expires_at)
         FROM refresh_tokens WHERE family_id = $1::varchar
       ON CONFLICT (family_id) DO NOTHING`,
      [familyId],
    );
  }

  /** क्या ये family बंद हो चुकी है? */
  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM refresh_token_revocations WHERE family_id = $1`,
      [familyId],
    );
    return rows.length > 0;
  }

  /** User के सारे logins बंद करो (जैसे password बदलने या block होने पर)। */
  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO refresh_token_revocations (family_id, user_id, family_expires_at)
       SELECT family_id, $1::varchar, max(family_expires_at)
         FROM refresh_tokens WHERE user_id = $1::varchar
        GROUP BY family_id
       ON CONFLICT (family_id) DO NOTHING`,
      [userId],
    );
  }
}
