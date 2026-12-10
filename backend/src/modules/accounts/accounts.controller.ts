import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT, ADMIN_SENSITIVE_LIMIT, ADMIN_WRITE_LIMIT } from '../../common/constants/throttle.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AccountAction } from './accounts.constants.js';
import { AccountsPolicy } from './accounts.policy.js';
import { AccountsService } from './accounts.service.js';
import { AccountReasonDto, ListAccountsQueryDto, OpenAccountDto } from './dto/accounts.dto.js';

/**
 * /api/v1/users/me/accounts — customer सिर्फ अपने accounts देखता/खोलता है (Rule 10)।
 */
@ApiTags('accounts')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/accounts')
export class MyAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  async list(@CurrentUser('id') userId: string) {
    return this.accountsService.listMine(userId);
  }

  @Get(':id')
  async get(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accountsService.getMine(userId, id);
  }

  /** नया SAVINGS या WALLET account। */
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  async open(@CurrentUser('id') userId: string, @Body() body: OpenAccountDto) {
    return this.accountsService.open(userId, body.type);
  }
}

/**
 * /api/v1/admin/accounts — देखने के लिए accounts:read, बदलने के लिए accounts:manage।
 */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin/accounts')
export class AdminAccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  @Can(AccountsPolicy, 'viewAccounts')
  async list(@Query() query: ListAccountsQueryDto) {
    return this.accountsService.list(query.status, query.userId);
  }

  @Get(':id')
  @Can(AccountsPolicy, 'viewAccounts')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.accountsService.get(id);
  }

  @Throttle(ADMIN_WRITE_LIMIT)
  @Post(':id/freeze')
  @HttpCode(200)
  @Can(AccountsPolicy, 'manageAccounts')
  async freeze(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AccountReasonDto,
  ) {
    return this.accountsService.changeStatus(admin, id, AccountAction.Freeze, body.reason);
  }

  @Throttle(ADMIN_WRITE_LIMIT)
  @Post(':id/unfreeze')
  @HttpCode(200)
  @Can(AccountsPolicy, 'manageAccounts')
  async unfreeze(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.accountsService.changeStatus(admin, id, AccountAction.Unfreeze, null);
  }

  @Throttle(ADMIN_SENSITIVE_LIMIT)
  @Post(':id/close')
  @HttpCode(200)
  @Can(AccountsPolicy, 'manageAccounts')
  async close(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AccountReasonDto,
  ) {
    return this.accountsService.changeStatus(admin, id, AccountAction.Close, body.reason);
  }
}
