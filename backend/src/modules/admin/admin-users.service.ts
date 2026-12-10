import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext, TokenService } from '@nestjs/authentication';
import { AuthorizationService } from '@nestjs/authorization';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AdminPolicy } from '../roles/admin.policy.js';
import { isRoleCode } from '../roles/roles.constants.js';
import { RolesService } from '../roles/roles.service.js';
import { UserStatus } from '../users/user.entity.js';
import type { ListUsersQueryDto } from './dto/admin.dto.js';

export interface AdminUserView {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  roles: string[];
  failedLoginCount: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

interface Row {
  id: string;
  email: string;
  full_name: string;
  status: UserStatus;
  roles: string[] | null;
  failed_login_count: number;
  locked_until: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  /** Exact DB timestamp (microseconds) for stable cursors. */
  cursor_ts: string;
}

const SELECT_USER = `
  SELECT u.id, u.email, u.full_name, u.status, u.failed_login_count,
         u.locked_until, u.last_login_at, u.created_at,
         u.created_at::text AS cursor_ts,
         array_remove(array_agg(r.code ORDER BY r.code), NULL) AS roles
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
    LEFT JOIN roles r ON r.id = ur.role_id`;

/**
 * Admin actions on users. Route-level permissions are checked by @Can()
 * on the controller; the record-level rules (not yourself, nobody above
 * you, privileged roles only by SUPER_ADMIN) are checked here against the
 * actual target user.
 */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly context: AuthenticationContext,
    private readonly authorization: AuthorizationService,
    private readonly roles: RolesService,
    private readonly tokens: TokenService,
  ) {}

  async list(
    query: ListUsersQueryDto,
  ): Promise<{ items: AdminUserView[]; nextCursor: string | null }> {
    const params: unknown[] = [];
    const where: string[] = [];
    if (query.status) {
      params.push(query.status);
      where.push(`u.status = $${params.length}`);
    }
    if (query.email) {
      params.push(`%${escapeLike(query.email.toLowerCase())}%`);
      where.push(`u.email LIKE $${params.length}`);
    }
    if (query.cursor) {
      const c = decodeCursor(query.cursor);
      params.push(c.createdAt, c.id);
      where.push(
        `(u.created_at, u.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`,
      );
    }
    params.push(query.limit + 1);
    const rows: Row[] = await this.db.query(
      `${SELECT_USER}
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        GROUP BY u.id
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT $${params.length}`,
      params,
    );
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toView),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor(last.cursor_ts, last.id)
          : null,
    };
  }

  async get(id: string): Promise<AdminUserView> {
    const rows: Row[] = await this.db.query(
      `${SELECT_USER} WHERE u.id = $1 GROUP BY u.id`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('User not found');
    return toView(rows[0]);
  }

  /** Blocks the user and signs them out everywhere. */
  async block(id: string): Promise<AdminUserView> {
    const actor = this.context.requireUser();
    const target = await this.get(id);
    await this.authorization.authorize(AdminPolicy, 'blockUser', actor, target);

    // Conditional write: only an ACTIVE user can be blocked.
    const rows: unknown[] = await this.db.query(
      `UPDATE users SET status = 'BLOCKED', updated_at = now(), version = version + 1
        WHERE id = $1 AND status = 'ACTIVE' RETURNING id`,
      [id],
    );
    if (affected(rows) === 0) {
      throw new ConflictException('Only an active user can be blocked');
    }
    await this.tokens.revokeAll(id);
    this.logger.log(`user ${actor.id} blocked user ${id}`);
    return this.get(id);
  }

  /** Unblocks and clears any login lockout. */
  async unblock(id: string): Promise<AdminUserView> {
    const actor = this.context.requireUser();
    const target = await this.get(id);
    await this.authorization.authorize(AdminPolicy, 'blockUser', actor, target);

    const rows: unknown[] = await this.db.query(
      `UPDATE users SET status = 'ACTIVE', failed_login_count = 0, locked_until = NULL,
              updated_at = now(), version = version + 1
        WHERE id = $1 AND status = 'BLOCKED' RETURNING id`,
      [id],
    );
    if (affected(rows) === 0) {
      throw new ConflictException('Only a blocked user can be unblocked');
    }
    this.logger.log(`user ${actor.id} unblocked user ${id}`);
    return this.get(id);
  }

  async assignRole(id: string, roleCode: string): Promise<AdminUserView> {
    const actor = this.context.requireUser();
    const code = parseRole(roleCode);
    const target = await this.get(id);
    await this.authorization.authorize(
      AdminPolicy,
      'changeRole',
      actor,
      target,
      code,
    );
    await this.roles.assignRole(id, code, actor.id);
    this.logger.log(`user ${actor.id} granted ${code} to user ${id}`);
    return this.get(id);
  }

  async removeRole(id: string, roleCode: string): Promise<AdminUserView> {
    const actor = this.context.requireUser();
    const code = parseRole(roleCode);
    const target = await this.get(id);
    await this.authorization.authorize(
      AdminPolicy,
      'changeRole',
      actor,
      target,
      code,
    );
    await this.roles.removeRole(id, code);
    this.logger.log(`user ${actor.id} removed ${code} from user ${id}`);
    return this.get(id);
  }
}

function parseRole(value: string): string {
  if (!isRoleCode(value)) throw new BadRequestException('Unknown role');
  return value;
}

function toView(r: Row): AdminUserView {
  return {
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    status: r.status,
    roles: r.roles ?? [],
    failedLoginCount: r.failed_login_count,
    lockedUntil: r.locked_until,
    lastLoginAt: r.last_login_at,
    createdAt: r.created_at,
  };
}

function encodeCursor(createdAt: string, id: string): string {
  return Buffer.from(`${createdAt}|${id}`).toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: string; id: string } {
  const [createdAt, id] = Buffer.from(cursor, 'base64url')
    .toString('utf8')
    .split('|');
  if (
    !createdAt ||
    !id ||
    Number.isNaN(Date.parse(createdAt)) ||
    !/^[0-9a-f-]{36}$/i.test(id)
  ) {
    throw new BadRequestException('Invalid cursor');
  }
  return { createdAt, id };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** pg returns [rows, count] for UPDATE ... RETURNING through TypeORM. */
function affected(result: unknown[]): number {
  if (
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number'
  ) {
    return result[1];
  }
  return result.length;
}
