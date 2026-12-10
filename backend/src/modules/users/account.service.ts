import { BadRequestException, Injectable } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { UsersService } from './users.service.js';

/** Self-service account actions for the signed-in user. */
@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  /**
   * Requires the current password (a stolen access token alone can't
   * take over the account). Afterwards every sign-in of the user is
   * revoked, so other devices must log in again with the new password.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const hash = await this.users.findPasswordHashById(userId);
    const valid = await this.passwordHasher.verify(currentPassword, hash);
    if (!valid) throw new BadRequestException('Current password is incorrect');
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'New password must be different from the current one',
      );
    }

    await this.users.updatePasswordHash(
      userId,
      await this.passwordHasher.hash(newPassword),
    );
    await this.tokens.revokeAll(userId);
  }
}
