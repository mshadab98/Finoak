import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KycDocument, KycRequest } from './entities/kyc.entity.js';
import { KycFileStorage } from './kyc-file-storage.js';
import { AdminKycController, MyKycController } from './kyc.controller.js';
import { KycPolicy } from './kyc.policy.js';
import { KycService } from './kyc.service.js';

/** KYC: dummy documents भेजना (user) और approve/reject (admin)। */
@Module({
  imports: [TypeOrmModule.forFeature([KycRequest, KycDocument])],
  controllers: [MyKycController, AdminKycController],
  providers: [KycService, KycFileStorage, KycPolicy],
  exports: [KycService],
})
export class KycModule {}
