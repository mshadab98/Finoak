import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth.types.js';
import { DisableMfaDto, MfaCodeDto } from './dto/mfa.dto.js';
import { MfaAccountService, type MfaStatus } from './mfa-account.service.js';

/** Code वाले URLs पर सख्त limit: 1 मिनट में 5 बार। */
const FIVE_PER_MINUTE = { default: { limit: 5, ttl: 60000 } };

/**
 * /api/v1/users/me/mfa/... — user सिर्फ अपना MFA बदल सकता है।
 * URL में किसी user की id नहीं है, इसलिए @Can.Anyone() सुरक्षित है (Rule 10)।
 */
@ApiTags('mfa')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/mfa')
export class MfaController {
  constructor(private readonly mfaAccount: MfaAccountService) {}

  /** GET — MFA चालू है या नहीं। */
  @Get()
  async status(@CurrentUser('id') userId: string): Promise<MfaStatus> {
    return this.mfaAccount.getStatus(userId);
  }

  /** POST enroll — QR code का link लो। */
  @Throttle(FIVE_PER_MINUTE)
  @Post('enroll')
  @HttpCode(200)
  async enroll(@CurrentUser() user: AuthUser) {
    return this.mfaAccount.startEnrollment(user.id, user.email);
  }

  /** POST confirm — app का code भेजो, MFA चालू, recovery codes मिलेंगे। */
  @Throttle(FIVE_PER_MINUTE)
  @Post('confirm')
  @HttpCode(200)
  async confirm(
    @CurrentUser('id') userId: string,
    @Body() body: MfaCodeDto,
  ) {
    return this.mfaAccount.confirmEnrollment(userId, body.code);
  }

  /** POST disable — password + code देकर MFA बंद करो। */
  @Throttle(FIVE_PER_MINUTE)
  @Post('disable')
  @HttpCode(204)
  async disable(
    @CurrentUser('id') userId: string,
    @Body() body: DisableMfaDto,
  ): Promise<void> {
    await this.mfaAccount.disable(userId, body.currentPassword, body.code);
  }

  /** POST recovery-codes — नए recovery codes बनाओ। */
  @Throttle(FIVE_PER_MINUTE)
  @Post('recovery-codes')
  @HttpCode(200)
  async regenerate(
    @CurrentUser('id') userId: string,
    @Body() body: MfaCodeDto,
  ) {
    return this.mfaAccount.regenerateRecoveryCodes(userId, body.code);
  }
}
