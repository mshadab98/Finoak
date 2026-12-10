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

  @Post('users/:id/block')
  @HttpCode(200)
  @Can(AdminPolicy, 'blockUsers')
  block(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.block(id);
  }

  @Post('users/:id/unblock')
  @HttpCode(200)
  @Can(AdminPolicy, 'blockUsers')
  unblock(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.unblock(id);
  }

  /** Idempotent grant. */
  @Put('users/:id/roles/:role')
  @Can(AdminPolicy, 'manageRoles')
  assignRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('role') role: string,
  ) {
    return this.users.assignRole(id, role);
  }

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
