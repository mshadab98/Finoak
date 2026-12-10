import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';

/** User के roles और उन roles से मिली सारी permissions। */
export interface UserAccess {
  roles: string[];
  permissions: string[];
}

/** एक role, उसकी permissions के साथ (admin को दिखाने के लिए)। */
export interface RoleView {
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

/**
 * Roles और permissions से जुड़ा सारा DB का काम।
 */
@Injectable()
export class RolesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * User के roles और permissions — एक ही query में।
   * ये हर request पर चलता है (JwtAuth से)।
   */
  async getUserAccess(userId: string): Promise<UserAccess> {
    const rows: { roles: string[] | null; permissions: string[] | null }[] =
      await this.dataSource.query(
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

    const access: UserAccess = { roles: [], permissions: [] };
    if (rows.length > 0) {
      const row = rows[0];
      if (row.roles) {
        access.roles = row.roles;
      }
      if (row.permissions) {
        access.permissions = row.permissions;
      }
    }
    return access;
  }

  /** सारे roles, हर एक की permissions के साथ। */
  async listRoles(): Promise<RoleView[]> {
    const roles: RoleView[] = await this.dataSource.query(
      `SELECT r.code, r.name, r.description,
              coalesce(array_agg(p.code ORDER BY p.code)
                       FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
         FROM roles r
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         LEFT JOIN permissions p ON p.id = rp.permission_id
        GROUP BY r.id
        ORDER BY r.code`,
    );
    return roles;
  }

  /**
   * User को role दो।
   * पहले से हो तो कुछ नहीं होता (दोबारा देना safe है)।
   * Role का नाम गलत हो तो 404।
   */
  async assignRole(
    userId: string,
    roleCode: string,
    assignedBy: string,
  ): Promise<void> {
    const insertedRows: unknown[] = await this.dataSource.query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       SELECT $1, id, $3 FROM roles WHERE code = $2
       ON CONFLICT (user_id, role_id) DO NOTHING
       RETURNING role_id`,
      [userId, roleCode, assignedBy],
    );

    if (insertedRows.length > 0) {
      return; // नया role दे दिया
    }

    // कुछ insert नहीं हुआ: या तो पहले से था (ठीक है), या role ही नहीं मिला
    const alreadyHasRole = await this.hasRole(userId, roleCode);
    if (!alreadyHasRole) {
      throw new NotFoundException('Role not found');
    }
  }

  /**
   * User से role हटाओ।
   * हर user के पास कम से कम एक role रहना चाहिए।
   */
  async removeRole(userId: string, roleCode: string): Promise<void> {
    await this.dataSource.transaction(async (transaction: EntityManager) => {
      // User की role rows lock करो, ताकि एक साथ आई दो requests मिलकर
      // सारे roles न हटा दें।
      const currentRoles: { code: string }[] = await transaction.query(
        `SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = $1 FOR UPDATE OF ur`,
        [userId],
      );

      let userHasThisRole = false;
      for (const role of currentRoles) {
        if (role.code === roleCode) {
          userHasThisRole = true;
        }
      }
      if (!userHasThisRole) {
        throw new NotFoundException('User does not have this role');
      }

      if (currentRoles.length === 1) {
        throw new ConflictException('A user must keep at least one role');
      }

      await transaction.query(
        `DELETE FROM user_roles
          WHERE user_id = $1
            AND role_id = (SELECT id FROM roles WHERE code = $2)`,
        [userId, roleCode],
      );
    });
  }

  /** क्या user के पास ये role है? */
  private async hasRole(userId: string, roleCode: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1 AND r.code = $2`,
      [userId, roleCode],
    );
    return rows.length > 0;
  }
}
