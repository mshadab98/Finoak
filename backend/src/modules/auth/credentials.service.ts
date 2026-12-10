import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PasswordHasher } from '@nestjs/authentication';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { PublicUser, toPublicUser, UserStatus } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { LoginAttempt } from './entities/login-attempt.entity.js';

/**
 * Register और login की जांच यहाँ होती है।
 */
@Injectable()
export class CredentialsService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    @InjectRepository(LoginAttempt)
    private readonly loginAttemptRepository: Repository<LoginAttempt>,
  ) {}

  /**
   * नया user बनाना।
   * Password कभी save नहीं होता — सिर्फ उसका hash save होता है।
   */
  async register(input: {
    email: string;
    password: string;
    fullName: string;
  }): Promise<PublicUser> {
    const passwordHash = await this.passwordHasher.hash(input.password);

    const newUser = await this.usersService.create({
      email: input.email,
      fullName: input.fullName,
      passwordHash: passwordHash,
    });

    return newUser;
  }

  /**
   * Login की जांच।
   * सही होने पर user लौटाता है, गलत होने पर null।
   *
   * ध्यान दें: email गलत हो या password, दोनों का जवाब एक जैसा (null) है,
   * और password का hash हमेशा check होता है — ताकि कोई समय नापकर भी
   * ये पता न लगा सके कि कौन-सा email registered है।
   */
  async verify(
    email: string,
    password: string,
    ipAddress: string | null,
  ): Promise<PublicUser | null> {
    // 1. DB से user और उसका password hash निकालो
    const credentials = await this.usersService.findCredentials(email);

    // 2. Password मिलाओ (user न मिले तब भी — dummy hash से)
    let storedHash: string | undefined = undefined;
    if (credentials) {
      storedHash = credentials.passwordHash;
    }
    const passwordIsCorrect = await this.passwordHasher.verify(
      password,
      storedHash,
    );

    // 3. User न मिला → fail
    if (!credentials) {
      await this.recordAttempt(email, ipAddress, false);
      return null;
    }

    const user = credentials.user;

    // 4. Password गलत → गिनती बढ़ाओ (5 बार पर account lock) → fail
    if (!passwordIsCorrect) {
      await this.usersService.registerFailedLogin(user.id);
      await this.recordAttempt(email, ipAddress, false);
      return null;
    }

    // 5. Account lock है → fail (सही password होने पर भी)
    if (this.isLocked(user.lockedUntil)) {
      await this.recordAttempt(email, ipAddress, false);
      return null;
    }

    // 6. Account block या बंद है → fail
    if (user.status !== UserStatus.Active) {
      await this.recordAttempt(email, ipAddress, false);
      return null;
    }

    // 7. सब ठीक है
    await this.upgradeHashIfNeeded(user.id, password, credentials.passwordHash);
    await this.usersService.registerSuccessfulLogin(user.id);
    await this.recordAttempt(email, ipAddress, true);
    return toPublicUser(user);
  }

  /** lockedUntil का समय अभी बाकी है तो account locked है। */
  private isLocked(lockedUntil: Date | null): boolean {
    if (lockedUntil === null) {
      return false;
    }
    const now = new Date();
    return lockedUntil > now;
  }

  /** पुराने (कमज़ोर) settings वाला hash हो तो नए settings से दोबारा hash करो। */
  private async upgradeHashIfNeeded(
    userId: string,
    password: string,
    currentHash: string,
  ): Promise<void> {
    if (!this.passwordHasher.needsRehash(currentHash)) {
      return;
    }
    const newHash = await this.passwordHasher.hash(password);
    await this.usersService.updatePasswordHash(userId, newHash);
  }

  /**
   * हर login कोशिश का रिकॉर्ड।
   * Email की जगह उसका SHA-256 hash save होता है (Rule 12)।
   */
  private async recordAttempt(
    email: string,
    ipAddress: string | null,
    success: boolean,
  ): Promise<void> {
    const emailHash = createHash('sha256').update(email).digest('hex');

    await this.loginAttemptRepository.insert({
      emailHash: emailHash,
      ip: ipAddress,
      success: success,
    });
  }
}
