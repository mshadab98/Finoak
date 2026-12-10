import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';

interface Row {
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
 * PostgreSQL store for refresh tokens, so sign-ins survive restarts and
 * work across instances. Follows the RefreshTokenStore contract:
 * `markRefreshTokenUsed` is ONE conditional UPDATE (no read-then-write),
 * which is what makes stolen-token reuse detectable under concurrency.
 */
@Injectable()
export class TypeOrmRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    storage?: AuthenticationStorage,
  ) {
    // Registered once by the app; tests construct it without storage.
    storage?.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const rows: Row[] = await this.db.query(
      `SELECT * FROM refresh_tokens WHERE id = $1`,
      [id],
    );
    const r = rows[0];
    if (!r) return undefined;
    const record: RefreshTokenRecord = {
      id: r.id,
      familyId: r.family_id,
      userId: r.user_id,
      createdAt: new Date(r.created_at),
      expiresAt: new Date(r.expires_at),
      familyExpiresAt: new Date(r.family_expires_at),
    };
    if (r.used_at) record.usedAt = new Date(r.used_at);
    if (r.claims) record.claims = r.claims;
    return record;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.db.query(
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
        record.usedAt ?? null,
        record.claims ? JSON.stringify(record.claims) : null,
      ],
    );
    // Keep the tables bounded: families past their absolute expiry are dead.
    await this.db.query(
      `DELETE FROM refresh_tokens WHERE family_expires_at < $1`,
      [record.createdAt],
    );
    await this.db.query(
      `DELETE FROM refresh_token_revocations WHERE family_expires_at < $1`,
      [record.createdAt],
    );
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const rows: unknown[] = await this.db.query(
      `UPDATE refresh_tokens SET used_at = $2
        WHERE id = $1 AND used_at IS NULL
        RETURNING id`,
      [id, at],
    );
    return rowsAffected(rows) === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_token_revocations (family_id, user_id, family_expires_at)
       SELECT $1::varchar, max(user_id), max(family_expires_at)
         FROM refresh_tokens WHERE family_id = $1::varchar
       ON CONFLICT (family_id) DO NOTHING`,
      [familyId],
    );
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const rows: unknown[] = await this.db.query(
      `SELECT 1 FROM refresh_token_revocations WHERE family_id = $1`,
      [familyId],
    );
    return rows.length > 0;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_token_revocations (family_id, user_id, family_expires_at)
       SELECT family_id, $1::varchar, max(family_expires_at)
         FROM refresh_tokens WHERE user_id = $1::varchar
        GROUP BY family_id
       ON CONFLICT (family_id) DO NOTHING`,
      [userId],
    );
  }
}

/** pg returns [rows, count] for UPDATE ... RETURNING through TypeORM. */
function rowsAffected(result: unknown[]): number {
  if (
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number'
  ) {
    return result[1];
  }
  return result.length;
}
