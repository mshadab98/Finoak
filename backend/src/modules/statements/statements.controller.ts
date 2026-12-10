import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { StatementQueryDto } from './dto/statements.dto.js';
import { StatementsService } from './statements.service.js';

/** /api/v1/users/me/accounts/:id/statement — सिर्फ अपने account का। */
@ApiTags('statements')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/accounts')
export class StatementsController {
  constructor(private readonly statementsService: StatementsService) {}

  @Get(':id/statement')
  async statement(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) accountId: string,
    @Query() query: StatementQueryDto,
  ) {
    return this.statementsService.statement(userId, accountId, query);
  }
}
