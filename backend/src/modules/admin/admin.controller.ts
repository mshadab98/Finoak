import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT, ADMIN_SENSITIVE_LIMIT } from '../../common/constants/throttle.js';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminPolicy } from '../roles/admin.policy.js';
import { RolesService } from '../roles/roles.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { ListUsersQueryDto } from './dto/admin.dto.js';

/**
 * Super Admin portal API. Every route declares its permission with @Can();
 * a signed-in user without it gets 403 (Rule 10).
 */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly roles: RolesService,
  ) {}

  @Get('users')
  @Can(AdminPolicy, 'viewUsers')
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Get('users/:id')
  @Can(AdminPolicy, 'viewUsers')
  getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Throttle(ADMIN_SENSITIVE_LIMIT)
  @Post('users/:id/block')
  @HttpCode(200)
  @Can(AdminPolicy, 'blockUsers')
  block(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.block(id);
  }

  @Throttle(ADMIN_SENSITIVE_LIMIT)
  @Post('users/:id/unblock')
  @HttpCode(200)
  @Can(AdminPolicy, 'blockUsers')
  unblock(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.unblock(id);
  }

  /** Idempotent grant. */
  @Throttle(ADMIN_SENSITIVE_LIMIT)
  @Put('users/:id/roles/:role')
  @Can(AdminPolicy, 'manageRoles')
  assignRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('role') role: string,
  ) {
    return this.users.assignRole(id, role);
  }

  @Throttle(ADMIN_SENSITIVE_LIMIT)
  @Delete('users/:id/roles/:role')
  @Can(AdminPolicy, 'manageRoles')
  removeRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('role') role: string,
  ) {
    return this.users.removeRole(id, role);
  }

  @Get('roles')
  @Can(AdminPolicy, 'viewRoles')
  listRoles() {
    return this.roles.listRoles();
  }
}
