import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { PublicUser } from '../users/user.entity.js';
import type { AuthUser } from './auth.types.js';
import { CredentialsService } from './credentials.service.js';
import { LoginDto, RefreshTokenDto, RegisterDto } from './dto/auth.dto.js';

/** Stricter per-IP limits on credential endpoints (brute force). */
const STRICT = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
  ) {}

  @Public()
  @Throttle(STRICT)
  @Post('register')
  register(@Body() body: RegisterDto): Promise<PublicUser> {
    return this.credentials.register(body);
  }

  @Public()
  @Throttle(STRICT)
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Ip() ip: string) {
    const user = await this.credentials.verify(
      body.email,
      body.password,
      ip ?? null,
    );
    if (!user) throw new UnauthorizedException('Invalid email or password');
    const tokens = await this.tokens.issue(user.id, { method: 'password' });
    return { tokenType: 'Bearer', ...tokens };
  }

  /** Rotates: the old refresh token is spent; reusing it revokes the sign-in. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: RefreshTokenDto) {
    const tokens = await this.tokens.refresh(body.refreshToken);
    return { tokenType: 'Bearer', ...tokens };
  }

  /** Same answer for unknown tokens (RFC 7009). */
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Body() body: RefreshTokenDto): Promise<void> {
    await this.tokens.revoke(body.refreshToken);
  }

  @ApiBearerAuth()
  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
