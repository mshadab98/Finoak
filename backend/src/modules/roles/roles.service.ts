import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export interface UserAccess {
  roles: string[];
  permissions: string[];
}

export interface RoleView {
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

@Injectable()
export class RolesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** One query: the user's role codes and the union of their permissions. */
  async getUserAccess(userId: string): Promise<UserAccess> {
    const [row]: { roles: string[] | null; permissions: string[] | null }[] =
      await this.db.query(
        `SELECT
           array_agg(DISTINCT r.code ORDER BY r.code) AS roles,
           array_remove(array_agg(DISTINCT p.code ORDER BY p.code), NULL) AS permissions
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         LEFT JOIN permissions p ON p.id = rp.permission_id
         WHERE ur.user_id = $1`,
        [userId],
      );
    return { roles: row?.roles ?? [], permissions: row?.permissions ?? [] };
  }

  async listRoles(): Promise<RoleView[]> {
    return this.db.query(
      `SELECT r.code, r.name, r.description,
              coalesce(array_agg(p.code ORDER BY p.code)
                       FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
         FROM roles r
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         LEFT JOIN permissions p ON p.id = rp.permission_id
        GROUP BY r.id
        ORDER BY r.code`,
    );
  }

  /** Idempotent: granting a role the user already has is a no-op. */
  async assignRole(
    userId: string,
    roleCode: string,
    assignedBy: string,
  ): Promise<void> {
    const rows: unknown[] = await this.db.query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       SELECT $1, id, $3 FROM roles WHERE code = $2
       ON CONFLICT (user_id, role_id) DO NOTHING
       RETURNING role_id`,
      [userId, roleCode, assignedBy],
    );
    if (rows.length === 0 && !(await this.hasRole(userId, roleCode))) {
      throw new NotFoundException('Role not found');
    }
  }

  /** A user always keeps at least one role. */
  async removeRole(userId: string, roleCode: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Lock the user's role rows so two parallel removals can't both pass
      // the "at least one role left" check.
      const current: { code: string }[] = await tx.query(
        `SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = $1 FOR UPDATE OF ur`,
        [userId],
      );
      if (!current.some((r) => r.code === roleCode)) {
        throw new NotFoundException('User does not have this role');
      }
      if (current.length === 1) {
        throw new ConflictException('A user must keep at least one role');
      }
      await tx.query(
        `DELETE FROM user_roles
          WHERE user_id = $1
            AND role_id = (SELECT id FROM roles WHERE code = $2)`,
        [userId, roleCode],
      );
    });
  }

  private async hasRole(userId: string, roleCode: string): Promise<boolean> {
    const rows: unknown[] = await this.db.query(
      `SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.code = $2`,
      [userId, roleCode],
    );
    return rows.length > 0;
  }
}
