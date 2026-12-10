import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccountService } from './account.service.js';
import { ChangePasswordDto, UpdateProfileDto } from './dto/users.dto.js';
import type { AuthUser } from '../auth/auth.types.js';
import type { PublicUser } from './user.entity.js';
import { UsersService } from './users.service.js';

/**
 * The signed-in user's own profile. Every route acts on the user from the
 * access token only — there is no user id in the URL, so one user can
 * never read or change another's profile (Rule 10). Hence @Can.Anyone():
 * any signed-in user, acting only on their own row.
 */
@ApiTags('users')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly account: AccountService,
  ) {}

  @Get()
  profile(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Patch()
  update(
    @CurrentUser('id') userId: string,
    @Body() body: UpdateProfileDto,
  ): Promise<PublicUser> {
    return this.users.updateProfile(userId, body);
  }

  /** 204; all sessions are signed out, so the client must log in again. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body() body: ChangePasswordDto,
  ): Promise<void> {
    await this.account.changePassword(
      userId,
      body.currentPassword,
      body.newPassword,
    );
  }
}
