import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { TokenService } from '@nestjs/authentication';
import { DataSource } from 'typeorm';

/** एक चालू login (एक device/browser)। */
export interface ActiveSession {
  id: string;
  signedInAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

/** Query से आई एक row। */
interface SessionRow {
  family_id: string;
  signed_in_at: Date;
  last_active_at: Date;
  expires_at: Date;
}

/**
 * User के चालू logins (sessions)।
 * एक session = refresh tokens की एक "family" (एक login से शुरू हुई)।
 *
 * Security (Rule 10): हर query में user_id की शर्त है —
 * कोई user दूसरे का session न देख सकता है, न बंद कर सकता है।
 */
@Injectable()
export class SessionsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly tokenService: TokenService,
  ) {}

  /** चालू sessions की list: बंद नहीं हुई और समय खत्म नहीं हुआ। */
  async listActive(userId: string): Promise<ActiveSession[]> {
    const rows: SessionRow[] = await this.dataSource.query(
      `SELECT t.family_id,
              min(t.created_at) AS signed_in_at,
              max(t.created_at) AS last_active_at,
              max(t.family_expires_at) AS expires_at
         FROM refresh_tokens t
        WHERE t.user_id = $1::varchar
          AND t.family_expires_at > now()
          AND NOT EXISTS (
                SELECT 1 FROM refresh_token_revocations r
                 WHERE r.family_id = t.family_id)
        GROUP BY t.family_id
       HAVING max(t.expires_at) > now()
        ORDER BY last_active_at DESC`,
      [userId],
    );

    const sessions: ActiveSession[] = [];
    for (const row of rows) {
      sessions.push({
        id: row.family_id,
        signedInAt: new Date(row.signed_in_at).toISOString(),
        lastActiveAt: new Date(row.last_active_at).toISOString(),
        expiresAt: new Date(row.expires_at).toISOString(),
      });
    }
    return sessions;
  }

  /**
   * एक session बंद करो। Session इसी user का न हो (या न मिले) तो 404 —
   * ताकि दूसरों के session ids का पता न लगे।
   */
  async revoke(userId: string, sessionId: string): Promise<void> {
    const rows: unknown[] = await this.dataSource.query(
      `INSERT INTO refresh_token_revocations (family_id, user_id, family_expires_at)
       SELECT family_id, $1::varchar, max(family_expires_at)
         FROM refresh_tokens
        WHERE family_id = $2::varchar AND user_id = $1::varchar
        GROUP BY family_id
       ON CONFLICT (family_id) DO NOTHING
       RETURNING family_id`,
      [userId, sessionId],
    );

    if (rows.length === 0) {
      throw new NotFoundException('Session not found');
    }
  }

  /** सारे sessions बंद करो (हर device से logout)। */
  async revokeAll(userId: string): Promise<void> {
    await this.tokenService.revokeAll(userId);
  }
}
