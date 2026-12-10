import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PasswordHasher } from '@nestjs/authentication';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { PublicUser, toPublicUser, UserStatus } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { LoginAttempt } from './entities/login-attempt.entity.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
    @InjectRepository(LoginAttempt)
    private readonly attempts: Repository<LoginAttempt>,
  ) {}

  async register(input: {
    email: string;
    password: string;
    fullName: string;
  }): Promise<PublicUser> {
    return this.users.create({
      email: input.email,
      fullName: input.fullName,
      passwordHash: await this.passwordHasher.hash(input.password),
    });
  }

  /**
   * The user, or null when the email, password, lock or status is wrong.
   * Every failure looks the same to the caller, and the password hash is
   * always checked (dummy hash for unknown emails) so timing doesn't reveal
   * which emails are registered.
   */
  async verify(
    email: string,
    password: string,
    ip: string | null,
  ): Promise<PublicUser | null> {
    const found = await this.users.findCredentials(email);
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash,
    );

    const user = found?.user;
    const locked = !!user?.lockedUntil && user.lockedUntil > new Date();
    const active = user?.status === UserStatus.Active;

    if (!user || !valid || locked || !active) {
      if (user && !valid) await this.users.registerFailedLogin(user.id);
      await this.recordAttempt(email, ip, false);
      return null;
    }

    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(
        user.id,
        await this.passwordHasher.hash(password),
      );
    }
    await this.users.registerSuccessfulLogin(user.id);
    await this.recordAttempt(email, ip, true);
    return toPublicUser(user);
  }

  private async recordAttempt(
    email: string,
    ip: string | null,
    success: boolean,
  ): Promise<void> {
    const emailHash = createHash('sha256').update(email).digest('hex');
    await this.attempts.insert({ emailHash, ip, success });
  }
}
