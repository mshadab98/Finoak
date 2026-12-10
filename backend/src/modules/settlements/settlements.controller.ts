import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { FinancePolicy } from '../ledger/ledger.policy.js';
import { CreateMerchantDto, ListSettlementsQueryDto, RunSettlementDto } from './dto/settlements.dto.js';
import { SettlementsService } from './settlements.service.js';

/**
 * /api/v1/admin/merchants और /api/v1/admin/settlements
 * देखना ledger:read; merchant बनाना और settle करना settlements:manage (Rule 10)।
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminSettlementsController {
  constructor(private readonly settlements: SettlementsService) {}

  @Post('merchants')
  @Can(FinancePolicy, 'manageSettlements')
  async createMerchant(@CurrentUser('id') adminId: string, @Body() body: CreateMerchantDto) {
    return this.settlements.createMerchant(adminId, body);
  }

  @Get('merchants')
  @Can(FinancePolicy, 'viewLedger')
  async listMerchants() {
    return this.settlements.listMerchants();
  }

  @Get('merchants/:id')
  @Can(FinancePolicy, 'viewLedger')
  async getMerchant(@Param('id', ParseUUIDPipe) id: string) {
    return this.settlements.getMerchant(id);
  }

  /** अभी settle करो — Idempotency-Key ज़रूरी (Rule 06)। */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('merchants/:id/settlements')
  @Can(FinancePolicy, 'manageSettlements')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  async run(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) merchantId: string,
    @Body() body: RunSettlementDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.settlements.runManual(adminId, merchantId, body, idempotencyKey);
    response.status(result.code);
    return result.body;
  }

  @Get('settlements')
  @Can(FinancePolicy, 'viewLedger')
  async list(@Query() query: ListSettlementsQueryDto) {
    return this.settlements.listSettlements(query);
  }

  @Get('settlements/:id')
  @Can(FinancePolicy, 'viewLedger')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.settlements.getSettlement(id);
  }
}
