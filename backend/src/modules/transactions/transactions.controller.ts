import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT } from '../../common/constants/throttle.js';
import type { Response } from 'express';
import { FinancePolicy } from '../ledger/ledger.policy.js';
import { ReverseTransactionDto } from '../transfers/dto/transfers.dto.js';
import { TransfersService } from '../transfers/transfers.service.js';
import { AdminTransactionsQueryDto, MyTransactionsQueryDto } from './dto/transactions.dto.js';
import { TransactionsService } from './transactions.service.js';

/** /api/v1/users/me/transactions — सिर्फ मेरे (Rule 10)। Receipt TransfersController में है। */
@ApiTags('transactions')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/transactions')
export class MyTransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  async list(@CurrentUser('id') userId: string, @Query() query: MyTransactionsQueryDto) {
    return this.transactions.listMine(userId, query);
  }
}

/** /api/v1/admin/transactions — देखना transactions:read, उल्टा करना transactions:reverse। */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin/transactions')
export class AdminTransactionsController {
  constructor(
    private readonly transactions: TransactionsService,
    private readonly transfers: TransfersService,
  ) {}

  @Get()
  @Can(FinancePolicy, 'viewTransactions')
  async list(@Query() query: AdminTransactionsQueryDto) {
    return this.transactions.listAll(query);
  }

  @Get(':id')
  @Can(FinancePolicy, 'viewTransactions')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.transactions.getForAdmin(id);
  }

  /** Transfer उल्टा करो — Idempotency-Key ज़रूरी (Rule 06)। */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post(':id/reversals')
  @Can(FinancePolicy, 'reverseTransactions')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  async reverse(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReverseTransactionDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.transfers.reverse(adminId, id, body, idempotencyKey);
    response.status(result.code);
    return result.body;
  }
}
