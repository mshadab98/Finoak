import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ADMIN_READ_LIMIT, ADMIN_WRITE_LIMIT } from '../../common/constants/throttle.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ListKycQueryDto, RejectKycDto, SubmitKycDto } from './dto/kyc.dto.js';
import { MAX_FILE_BYTES } from './kyc.constants.js';
import { KycPolicy } from './kyc.policy.js';
import { KycService, type UploadedKycFile } from './kyc.service.js';

/**
 * Upload की सीमाएँ: सिर्फ एक file, 2 MB तक, और कुछ text fields।
 * File memory में आती है (कोई disk path नहीं दिया, इसलिए multer memory में रखता है); service उसे जाँचकर private folder में रखती है।
 */
const UPLOAD_OPTIONS = {
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 10, parts: 12 },
};

/**
 * /api/v1/users/me/kyc — user सिर्फ अपनी KYC देखता/भेजता है (Rule 10)।
 */
@ApiTags('kyc')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/kyc')
export class MyKycController {
  constructor(private readonly kycService: KycService) {}

  /** GET — मेरी KYC हालत। */
  @Get()
  async status(@CurrentUser('id') userId: string) {
    return this.kycService.getMyStatus(userId);
  }

  /** POST — KYC भेजो (multipart: level, documentType, documentNumber, file)। */
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['level', 'documentType', 'documentNumber', 'file'],
      properties: {
        level: { type: 'string', enum: ['MIN', 'FULL'] },
        documentType: {
          type: 'string',
          enum: ['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE'],
        },
        documentNumber: { type: 'string', example: 'DUMMY-ABCD1234' },
        file: { type: 'string', format: 'binary', description: 'PDF, PNG or JPEG, max 2 MB' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file', UPLOAD_OPTIONS))
  async submit(
    @CurrentUser('id') userId: string,
    @Body() body: SubmitKycDto,
    @UploadedFile() file: UploadedKycFile | undefined,
  ) {
    return this.kycService.submit(userId, body, file);
  }
}

/**
 * /api/v1/admin/kyc — Super Admin portal की KYC approvals।
 * देखने के लिए kyc:read, approve/reject के लिए kyc:review।
 */
@ApiTags('admin')
@ApiBearerAuth()
@Throttle(ADMIN_READ_LIMIT)
@Controller('admin/kyc')
export class AdminKycController {
  constructor(private readonly kycService: KycService) {}

  @Get('requests')
  @Can(KycPolicy, 'viewKyc')
  async list(@Query() query: ListKycQueryDto) {
    return this.kycService.list(query.status);
  }

  @Get('requests/:id')
  @Can(KycPolicy, 'viewKyc')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return this.kycService.get(id);
  }

  /** Document की file download (browser में खोले बिना — attachment)। */
  @Get('documents/:id/file')
  @Can(KycPolicy, 'viewKyc')
  async file(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const opened = await this.kycService.openDocument(id);
    return new StreamableFile(opened.stream, {
      type: opened.mimeType,
      disposition: `attachment; filename="${opened.fileName}"`,
    });
  }

  @Throttle(ADMIN_WRITE_LIMIT)
  @Post('requests/:id/approve')
  @HttpCode(200)
  @Can(KycPolicy, 'reviewKyc')
  async approve(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.kycService.approve(admin, id);
  }

  @Throttle(ADMIN_WRITE_LIMIT)
  @Post('requests/:id/reject')
  @HttpCode(200)
  @Can(KycPolicy, 'reviewKyc')
  async reject(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectKycDto,
  ) {
    return this.kycService.reject(admin, id, body.reason);
  }
}
