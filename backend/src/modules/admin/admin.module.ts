import { Module } from '@nestjs/common';
import { RolesModule } from '../roles/roles.module.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminController } from './admin.controller.js';

@Module({
  imports: [RolesModule],
  controllers: [AdminController],
  providers: [AdminUsersService],
})
export class AdminModule {}
