import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { DepositDto, TransferDto } from './dto/transfers.dto.js';
import { TransfersService } from './transfers.service.js';

const IDEMPOTENCY_HEADER = {
  name: 'Idempotency-Key',
  required: true,
  description: 'Unique per payment attempt (8-100 chars). Retrying with the same key never moves money twice.',
};

/**
 * पैसे वाले endpoints — सिर्फ अपने accounts (Rule 10), Idempotency-Key ज़रूरी (Rule 06)।
 */
@ApiTags('transfers')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me')
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  /** Add Money: sandbox का virtual पैसा। */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('accounts/:id/deposits')
  @ApiHeader(IDEMPOTENCY_HEADER)
  async deposit(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) accountId: string,
    @Body() body: DepositDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.transfersService.deposit(userId, accountId, body, idempotencyKey);
    response.status(result.code);
    return result.body;
  }

  /** Transfer: अपने दूसरे account या beneficiary को। */
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('transfers')
  @ApiHeader(IDEMPOTENCY_HEADER)
  async transfer(
    @CurrentUser('id') userId: string,
    @Body() body: TransferDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.transfersService.transfer(userId, body, idempotencyKey);
    response.status(result.code);
    return result.body;
  }

  /** Receipt। */
  @Get('transactions/:id')
  async receipt(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) transactionId: string,
  ) {
    return this.transfersService.receipt(userId, transactionId);
  }
}
