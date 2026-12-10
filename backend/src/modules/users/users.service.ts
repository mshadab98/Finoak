import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { PublicUser, toPublicUser, User, UserStatus } from './user.entity.js';

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

export interface UserCredentials {
  user: User;
  passwordHash: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** Insert; a duplicate email becomes 409 (no lookup first: that races). */
  async create(input: {
    email: string;
    passwordHash: string;
    fullName: string;
  }): Promise<PublicUser> {
    try {
      // User + default CUSTOMER role in one transaction: never a user without a role.
      const user = await this.users.manager.transaction(async (tx) => {
        const saved = await tx.save(this.users.create(input));
        await tx.query(
          `INSERT INTO user_roles (user_id, role_id)
           SELECT $1, id FROM roles WHERE code = 'CUSTOMER'`,
          [saved.id],
        );
        return saved;
      });
      return toPublicUser(user);
    } catch (e) {
      if (
        e instanceof QueryFailedError &&
        (e.driverError as { code?: string }).code === '23505'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw e;
    }
  }

  /** The only query that loads the password hash. */
  async findCredentials(email: string): Promise<UserCredentials | null> {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email })
      .getOne();
    return user ? { user, passwordHash: user.passwordHash } : null;
  }

  /** Active users only: a blocked/closed user's tokens stop working at once. */
  async findActiveById(id: string): Promise<PublicUser | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const user = await this.users.findOne({
      where: { id, status: UserStatus.Active },
    });
    return user ? toPublicUser(user) : null;
  }

  /**
   * One atomic UPDATE (no read-then-write), so parallel wrong passwords
   * can't skip past the lockout threshold.
   */
  async registerFailedLogin(id: string): Promise<void> {
    await this.users.query(
      `UPDATE users
          SET failed_login_count = failed_login_count + 1,
              locked_until = CASE
                WHEN failed_login_count + 1 >= $2
                THEN now() + make_interval(mins => $3)
                ELSE locked_until END
        WHERE id = $1`,
      [id, MAX_FAILED_LOGINS, LOCKOUT_MINUTES],
    );
  }

  async registerSuccessfulLogin(id: string): Promise<void> {
    await this.users.query(
      `UPDATE users
          SET failed_login_count = 0, locked_until = NULL, last_login_at = now()
        WHERE id = $1`,
      [id],
    );
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.users.update({ id }, { passwordHash });
  }

  /** Password hash for an already signed-in user (password change). */
  async findPasswordHashById(id: string): Promise<string | null> {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id })
      .getOne();
    return user?.passwordHash ?? null;
  }

  async updateProfile(
    id: string,
    changes: { fullName: string },
  ): Promise<PublicUser> {
    const result = await this.users.update(
      { id, status: UserStatus.Active },
      { fullName: changes.fullName },
    );
    if (!result.affected) throw new NotFoundException('User not found');
    const user = await this.users.findOneByOrFail({ id });
    return toPublicUser(user);
  }
}
