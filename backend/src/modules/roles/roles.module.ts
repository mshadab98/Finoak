import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminPolicy } from './admin.policy.js';
import { Permission } from './entities/permission.entity.js';
import { Role } from './entities/role.entity.js';
import { UserRole } from './entities/user-role.entity.js';
import { RolesService } from './roles.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Role, Permission, UserRole])],
  providers: [RolesService, AdminPolicy],
  exports: [RolesService, AdminPolicy],
})
export class RolesModule {}
