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

/** Login/register पर सख्त limit: 1 मिनट में 5 बार (brute force से बचाव)। */
const FIVE_PER_MINUTE = { default: { limit: 5, ttl: 60000 } };

/** Refresh पर थोड़ी ढीली limit: 1 मिनट में 20 बार। */
const TWENTY_PER_MINUTE = { default: { limit: 20, ttl: 60000 } };

/**
 * /api/v1/auth/... वाले सारे URLs यहाँ हैं।
 * Controller सिर्फ request लेता है और service को काम सौंपता है।
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentialsService: CredentialsService,
    private readonly tokenService: TokenService,
  ) {}

  /** POST /auth/register — नया account बनाओ। */
  @Public()
  @Throttle(FIVE_PER_MINUTE)
  @Post('register')
  async register(@Body() body: RegisterDto): Promise<PublicUser> {
    const newUser = await this.credentialsService.register(body);
    return newUser;
  }

  /** POST /auth/login — सही email/password पर tokens दो। */
  @Public()
  @Throttle(FIVE_PER_MINUTE)
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Ip() ipAddress: string) {
    const user = await this.credentialsService.verify(
      body.email,
      body.password,
      ipAddress,
    );

    if (user === null) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // MFA चालू हो तो code (या recovery code) भी चाहिए।
    // न भेजा तो library 401 + error 'mfa_required' देती है।
    const secondFactor: { code?: string; recoveryCode?: string } = {};
    if (body.mfaCode !== undefined) {
      secondFactor.code = body.mfaCode;
    }
    if (body.recoveryCode !== undefined) {
      secondFactor.recoveryCode = body.recoveryCode;
    }

    const tokens = await this.tokenService.issue(user.id, {
      method: 'password',
      secondFactor: secondFactor,
    });

    return {
      tokenType: 'Bearer',
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      refreshToken: tokens.refreshToken,
    };
  }

  /**
   * POST /auth/refresh — पुराना refresh token देकर नए tokens लो।
   * पुराना token इसके बाद बेकार हो जाता है। कोई उसे दोबारा भेजे,
   * तो माना जाता है कि token चोरी हुआ, और पूरा login बंद हो जाता है।
   */
  @Public()
  @Throttle(TWENTY_PER_MINUTE)
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: RefreshTokenDto) {
    const tokens = await this.tokenService.refresh(body.refreshToken);

    return {
      tokenType: 'Bearer',
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      refreshToken: tokens.refreshToken,
    };
  }

  /** POST /auth/logout — refresh token बंद करो। अनजान token पर भी वही जवाब। */
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Body() body: RefreshTokenDto): Promise<void> {
    await this.tokenService.revoke(body.refreshToken);
  }

  /** GET /auth/me — login किया हुआ user कौन है। */
  @ApiBearerAuth()
  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
