import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SessionIdParams } from './sessions.dto.js';
import { SessionsService, type ActiveSession } from './sessions.service.js';

/**
 * /api/v1/users/me/sessions — user सिर्फ अपने logins देखता/बंद करता है।
 * Note: बंद हुए session का access token अपनी छोटी उम्र (15 मिनट) तक चलता है।
 */
@ApiTags('sessions')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  /** GET — चालू sessions की list। */
  @Get()
  async list(@CurrentUser('id') userId: string): Promise<ActiveSession[]> {
    return this.sessionsService.listActive(userId);
  }

  /** POST revoke-all — हर जगह से logout। */
  @Post('revoke-all')
  @HttpCode(204)
  async revokeAll(@CurrentUser('id') userId: string): Promise<void> {
    await this.sessionsService.revokeAll(userId);
  }

  /** DELETE :id — एक session बंद करो। */
  @Delete(':id')
  @HttpCode(204)
  async revoke(
    @CurrentUser('id') userId: string,
    @Param() params: SessionIdParams,
  ): Promise<void> {
    await this.sessionsService.revoke(userId, params.id);
  }
}
