import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { PublicUser, toPublicUser, User, UserStatus } from './user.entity.js';

/** इतनी बार गलत password पर account lock होगा। */
export const MAX_FAILED_LOGINS = 5;

/** Lock कितने मिनट रहेगा। */
export const LOCKOUT_MINUTES = 15;

/** PostgreSQL का error code: unique value दोबारा डाली गई (जैसे वही email)। */
const POSTGRES_UNIQUE_VIOLATION = '23505';

export interface UserCredentials {
  user: User;
  passwordHash: string;
}

/**
 * users table से जुड़ा सारा काम।
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
  ) {}

  /**
   * नया user बनाना + उसे CUSTOMER role देना।
   * दोनों काम एक ही transaction में होते हैं, ताकि बिना role का user कभी न बने।
   * वही email पहले से हो तो 409 error।
   */
  async create(input: {
    email: string;
    passwordHash: string;
    fullName: string;
  }): Promise<PublicUser> {
    try {
      const savedUser = await this.userRepository.manager.transaction(
        async (transaction: EntityManager) => {
          const newUser = this.userRepository.create(input);
          const saved = await transaction.save(newUser);

          await transaction.query(
            `INSERT INTO user_roles (user_id, role_id)
             SELECT $1, id FROM roles WHERE code = 'CUSTOMER'`,
            [saved.id],
          );

          return saved;
        },
      );

      return toPublicUser(savedUser);
    } catch (error) {
      if (isDuplicateValueError(error)) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  /**
   * Login के लिए: user + उसका password hash।
   * पूरे app में सिर्फ यही query (और findPasswordHashById) password hash पढ़ती है।
   */
  async findCredentials(email: string): Promise<UserCredentials | null> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: email })
      .getOne();

    if (user === null) {
      return null;
    }
    return { user: user, passwordHash: user.passwordHash };
  }

  /**
   * सिर्फ ACTIVE user लौटाता है। Block हुए user पर null,
   * इसलिए उसका token तुरंत काम करना बंद कर देता है।
   */
  async findActiveById(id: string): Promise<PublicUser | null> {
    if (!isUuid(id)) {
      return null;
    }

    const user = await this.userRepository.findOne({
      where: { id: id, status: UserStatus.Active },
    });

    if (user === null) {
      return null;
    }
    return toPublicUser(user);
  }

  /**
   * गलत password पर गिनती +1। 5 होते ही 15 मिनट का lock।
   * ये एक ही UPDATE query है, ताकि एक साथ आई कई गलत कोशिशें
   * गिनती को चकमा न दे सकें।
   */
  async registerFailedLogin(userId: string): Promise<void> {
    await this.userRepository.query(
      `UPDATE users
          SET failed_login_count = failed_login_count + 1,
              locked_until = CASE
                WHEN failed_login_count + 1 >= $2
                THEN now() + make_interval(mins => $3)
                ELSE locked_until END
        WHERE id = $1`,
      [userId, MAX_FAILED_LOGINS, LOCKOUT_MINUTES],
    );
  }

  /** सही login पर गिनती और lock साफ़, last login का समय save। */
  async registerSuccessfulLogin(userId: string): Promise<void> {
    await this.userRepository.query(
      `UPDATE users
          SET failed_login_count = 0, locked_until = NULL, last_login_at = now()
        WHERE id = $1`,
      [userId],
    );
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.userRepository.update(
      { id: userId },
      { passwordHash: passwordHash },
    );
  }

  /** Password बदलते समय पुराना password मिलाने के लिए hash। */
  async findPasswordHashById(userId: string): Promise<string | null> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();

    if (user === null) {
      return null;
    }
    return user.passwordHash;
  }

  /** User का नाम बदलो (सिर्फ ACTIVE user)। */
  async updateProfile(
    userId: string,
    changes: { fullName: string },
  ): Promise<PublicUser> {
    const result = await this.userRepository.update(
      { id: userId, status: UserStatus.Active },
      { fullName: changes.fullName },
    );

    if (!result.affected) {
      throw new NotFoundException('User not found');
    }

    const updatedUser = await this.userRepository.findOneByOrFail({
      id: userId,
    });
    return toPublicUser(updatedUser);
  }
}

/** क्या ये error "unique value दोबारा डाली" वाला है? */
function isDuplicateValueError(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const driverError = error.driverError as { code?: string };
  return driverError.code === POSTGRES_UNIQUE_VIOLATION;
}

/** क्या ये string एक UUID जैसी दिखती है? */
function isUuid(value: string): boolean {
  const uuidPattern = /^[0-9a-f-]{36}$/i;
  return uuidPattern.test(value);
}
