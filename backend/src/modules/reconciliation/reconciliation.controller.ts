import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT, ADMIN_WRITE_LIMIT } from '../../common/constants/throttle.js';
import { FinancePolicy } from '../ledger/ledger.policy.js';
import { ListRunsQueryDto, ResolveRecordDto } from './dto/reconciliation.dto.js';
import { ReconciliationService } from './reconciliation.service.js';

/** /api/v1/admin/reconciliation — देखना ledger:read, चलाना/resolve reconciliation:manage। */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin/reconciliation')
export class AdminReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  /** अभी एक run चलाओ (on demand)। */
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('runs')
  @Can(FinancePolicy, 'manageReconciliation')
  async run(@CurrentUser('id') adminId: string) {
    return this.reconciliation.run('MANUAL', adminId);
  }

  @Get('runs')
  @Can(FinancePolicy, 'viewLedger')
  async list(@Query() query: ListRunsQueryDto) {
    return this.reconciliation.listRuns(query);
  }

  @Get('runs/:id')
  @Can(FinancePolicy, 'viewLedger')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.reconciliation.getRun(id);
  }

  @Throttle(ADMIN_WRITE_LIMIT)
  @Post('records/:id/resolve')
  @HttpCode(200)
  @Can(FinancePolicy, 'manageReconciliation')
  async resolve(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResolveRecordDto,
  ) {
    return this.reconciliation.resolve(adminId, id, body.note);
  }
}
