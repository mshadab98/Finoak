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
import { countUpdatedRows } from '../../common/utils/count-updated-rows.js';
import { AdminPolicy } from '../roles/admin.policy.js';
import { isRoleCode } from '../roles/roles.constants.js';
import { RolesService } from '../roles/roles.service.js';
import { UserStatus } from '../users/user.entity.js';
import type { ListUsersQueryDto } from './dto/admin.dto.js';

/** Admin को एक user जैसा दिखता है। */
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

/** Users की एक page, और अगली page का cursor (null = आखिरी page)। */
export interface UserPage {
  items: AdminUserView[];
  nextCursor: string | null;
}

/** DB से आई एक row। */
interface UserRow {
  id: string;
  email: string;
  full_name: string;
  status: UserStatus;
  roles: string[] | null;
  failed_login_count: number;
  locked_until: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  /** created_at का पूरा DB वाला text (microseconds तक), cursor के लिए। */
  created_at_text: string;
}

/** User + उसके roles निकालने वाली query का शुरुआती हिस्सा। */
const SELECT_USER_WITH_ROLES = `
  SELECT u.id, u.email, u.full_name, u.status, u.failed_login_count,
         u.locked_until, u.last_login_at, u.created_at,
         u.created_at::text AS created_at_text,
         array_remove(array_agg(r.code ORDER BY r.code), NULL) AS roles
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.id
    LEFT JOIN roles r ON r.id = ur.role_id`;

/**
 * Admin के users पर किए गए काम।
 *
 * Permission की जांच दो जगह होती है:
 *  - controller पर @Can(): क्या admin के पास permission है?
 *  - यहाँ authorize(): किस user पर action हो रहा है, उसे देखकर
 *    (खुद पर नहीं, अपने से ऊपर वाले पर नहीं...)
 */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly authContext: AuthenticationContext,
    private readonly authorizationService: AuthorizationService,
    private readonly rolesService: RolesService,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Users की list, नए से पुराने क्रम में, pages में।
   * email और status से filter कर सकते हैं।
   */
  async list(query: ListUsersQueryDto): Promise<UserPage> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    // Filter: status
    if (query.status) {
      values.push(query.status);
      conditions.push(`u.status = $${values.length}`);
    }

    // Filter: email में ये text हो
    if (query.email) {
      const searchText = escapeLikeText(query.email.toLowerCase());
      values.push(`%${searchText}%`);
      conditions.push(`u.email LIKE $${values.length}`);
    }

    // Cursor: पिछली page के आखिरी user के बाद से शुरू करो
    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      values.push(cursor.createdAt);
      const createdAtParam = values.length;
      values.push(cursor.id);
      const idParam = values.length;
      conditions.push(
        `(u.created_at, u.id) < ($${createdAtParam}::timestamptz, $${idParam}::uuid)`,
      );
    }

    let whereClause = '';
    if (conditions.length > 0) {
      whereClause = 'WHERE ' + conditions.join(' AND ');
    }

    // एक row ज़्यादा मांगो — मिल जाए तो पता चलता है कि अगली page है
    values.push(query.limit + 1);
    const limitParam = values.length;

    const rows: UserRow[] = await this.dataSource.query(
      `${SELECT_USER_WITH_ROLES}
        ${whereClause}
        GROUP BY u.id
        ORDER BY u.created_at DESC, u.id DESC
        LIMIT $${limitParam}`,
      values,
    );

    const hasNextPage = rows.length > query.limit;
    const pageRows = rows.slice(0, query.limit);

    const items: AdminUserView[] = [];
    for (const row of pageRows) {
      items.push(toAdminView(row));
    }

    let nextCursor: string | null = null;
    if (hasNextPage) {
      const lastRow = pageRows[pageRows.length - 1];
      nextCursor = encodeCursor(lastRow.created_at_text, lastRow.id);
    }

    return { items: items, nextCursor: nextCursor };
  }

  /** एक user की details। न मिले तो 404। */
  async get(userId: string): Promise<AdminUserView> {
    const rows: UserRow[] = await this.dataSource.query(
      `${SELECT_USER_WITH_ROLES} WHERE u.id = $1 GROUP BY u.id`,
      [userId],
    );

    if (rows.length === 0) {
      throw new NotFoundException('User not found');
    }
    return toAdminView(rows[0]);
  }

  /** User को block करो, और उसके सारे devices logout करो। */
  async block(userId: string): Promise<AdminUserView> {
    const admin = this.authContext.requireUser();
    const target = await this.get(userId);

    // क्या ये admin इस user को block कर सकता है? नहीं तो 403
    await this.authorizationService.authorize(
      AdminPolicy,
      'blockUser',
      admin,
      target,
    );

    // सिर्फ ACTIVE user ही block हो सकता है
    const result: unknown[] = await this.dataSource.query(
      `UPDATE users SET status = 'BLOCKED', updated_at = now(), version = version + 1
        WHERE id = $1 AND status = 'ACTIVE' RETURNING id`,
      [userId],
    );
    if (countUpdatedRows(result) === 0) {
      throw new ConflictException('Only an active user can be blocked');
    }

    await this.tokenService.revokeAll(userId);

    this.logger.log(`user ${admin.id} blocked user ${userId}`);
    return this.get(userId);
  }

  /** User को unblock करो, और login lock भी साफ़ करो। */
  async unblock(userId: string): Promise<AdminUserView> {
    const admin = this.authContext.requireUser();
    const target = await this.get(userId);

    await this.authorizationService.authorize(
      AdminPolicy,
      'blockUser',
      admin,
      target,
    );

    // सिर्फ BLOCKED user ही unblock हो सकता है
    const result: unknown[] = await this.dataSource.query(
      `UPDATE users SET status = 'ACTIVE', failed_login_count = 0, locked_until = NULL,
              updated_at = now(), version = version + 1
        WHERE id = $1 AND status = 'BLOCKED' RETURNING id`,
      [userId],
    );
    if (countUpdatedRows(result) === 0) {
      throw new ConflictException('Only a blocked user can be unblocked');
    }

    this.logger.log(`user ${admin.id} unblocked user ${userId}`);
    return this.get(userId);
  }

  /** User को role दो। */
  async assignRole(userId: string, roleCode: string): Promise<AdminUserView> {
    const admin = this.authContext.requireUser();
    checkRoleExists(roleCode);
    const target = await this.get(userId);

    await this.authorizationService.authorize(
      AdminPolicy,
      'changeRole',
      admin,
      target,
      roleCode,
    );

    await this.rolesService.assignRole(userId, roleCode, admin.id);

    this.logger.log(`user ${admin.id} granted ${roleCode} to user ${userId}`);
    return this.get(userId);
  }

  /** User से role हटाओ। */
  async removeRole(userId: string, roleCode: string): Promise<AdminUserView> {
    const admin = this.authContext.requireUser();
    checkRoleExists(roleCode);
    const target = await this.get(userId);

    await this.authorizationService.authorize(
      AdminPolicy,
      'changeRole',
      admin,
      target,
      roleCode,
    );

    await this.rolesService.removeRole(userId, roleCode);

    this.logger.log(`user ${admin.id} removed ${roleCode} from user ${userId}`);
    return this.get(userId);
  }
}

// ---------- छोटे helper functions ----------

/** Role का नाम गलत हो तो 400। */
function checkRoleExists(roleCode: string): void {
  if (!isRoleCode(roleCode)) {
    throw new BadRequestException('Unknown role');
  }
}

/** DB row → admin को दिखने वाला object। */
function toAdminView(row: UserRow): AdminUserView {
  let roles: string[] = [];
  if (row.roles) {
    roles = row.roles;
  }

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    status: row.status,
    roles: roles,
    failedLoginCount: row.failed_login_count,
    lockedUntil: row.locked_until,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  };
}

/** Cursor बनाओ: "समय|id" को base64 में। */
function encodeCursor(createdAt: string, userId: string): string {
  const plainText = createdAt + '|' + userId;
  return Buffer.from(plainText).toString('base64url');
}

/** Cursor पढ़ो। गड़बड़ हो तो 400। */
function decodeCursor(cursor: string): { createdAt: string; id: string } {
  const plainText = Buffer.from(cursor, 'base64url').toString('utf8');
  const parts = plainText.split('|');
  const createdAt = parts[0];
  const userId = parts[1];

  if (!createdAt || !userId) {
    throw new BadRequestException('Invalid cursor');
  }
  if (Number.isNaN(Date.parse(createdAt))) {
    throw new BadRequestException('Invalid cursor');
  }
  const uuidPattern = /^[0-9a-f-]{36}$/i;
  if (!uuidPattern.test(userId)) {
    throw new BadRequestException('Invalid cursor');
  }

  return { createdAt: createdAt, id: userId };
}

/**
 * LIKE search में %, _ और \ के खास मतलब होते हैं।
 * User के text में ये हों तो उन्हें साधारण अक्षर बना दो।
 */
function escapeLikeText(text: string): string {
  let result = '';
  for (const character of text) {
    if (character === '\\' || character === '%' || character === '_') {
      result = result + '\\';
    }
    result = result + character;
  }
  return result;
}
