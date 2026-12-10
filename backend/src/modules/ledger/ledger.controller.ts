import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT } from '../../common/constants/throttle.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ListLedgerAccountsQueryDto, PageQueryDto } from './dto/ledger.dto.js';
import { LedgerQueryService } from './ledger-query.service.js';
import { FinancePolicy } from './ledger.policy.js';

/** /api/v1/admin/ledger — सिर्फ पढ़ना, ledger:read ज़रूरी (Rule 10)। */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin/ledger')
export class AdminLedgerController {
  constructor(private readonly ledgerQuery: LedgerQueryService) {}

  @Get('accounts')
  @Can(FinancePolicy, 'viewLedger')
  async listAccounts(@Query() query: ListLedgerAccountsQueryDto) {
    return this.ledgerQuery.listAccounts(query);
  }

  @Get('accounts/:id/entries')
  @Can(FinancePolicy, 'viewLedger')
  async entries(@Param('id', ParseUUIDPipe) id: string, @Query() query: PageQueryDto) {
    return this.ledgerQuery.listEntries(id, query);
  }

  @Get('journals/:id')
  @Can(FinancePolicy, 'viewLedger')
  async journal(@Param('id', ParseUUIDPipe) id: string) {
    return this.ledgerQuery.getJournal(id);
  }

  @Get('trial-balance')
  @Can(FinancePolicy, 'viewLedger')
  async trialBalance() {
    return this.ledgerQuery.trialBalance();
  }
}
