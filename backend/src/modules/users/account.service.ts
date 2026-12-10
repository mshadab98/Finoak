import { BadRequestException, Injectable } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { UsersService } from './users.service.js';

/**
 * Login किया हुआ user अपने account पर जो काम करता है।
 */
@Injectable()
export class AccountService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Password बदलना।
   *  - पुराना password ज़रूरी है (सिर्फ चोरी हुए token से कोई account नहीं ले सकता)
   *  - नया password पुराने जैसा नहीं हो सकता
   *  - बदलने के बाद बाकी सारे devices logout हो जाते हैं
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    // 1. पुराना password सही है?
    const savedHash = await this.usersService.findPasswordHashById(userId);
    const currentIsCorrect = await this.passwordHasher.verify(
      currentPassword,
      savedHash,
    );
    if (!currentIsCorrect) {
      throw new BadRequestException('Current password is incorrect');
    }

    // 2. नया password पुराने से अलग हो
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'New password must be different from the current one',
      );
    }

    // 3. नया hash save करो
    const newHash = await this.passwordHasher.hash(newPassword);
    await this.usersService.updatePasswordHash(userId, newHash);

    // 4. सारे devices से logout
    await this.tokenService.revokeAll(userId);
  }
}
