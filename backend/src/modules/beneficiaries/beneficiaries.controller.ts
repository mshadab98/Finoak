import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { BeneficiariesService } from './beneficiaries.service.js';
import { AddBeneficiaryDto } from './dto/beneficiaries.dto.js';

/** /api/v1/users/me/beneficiaries — सिर्फ अपने (Rule 10)। */
@ApiTags('beneficiaries')
@ApiBearerAuth()
@Can.Anyone()
@Controller('users/me/beneficiaries')
export class BeneficiariesController {
  constructor(private readonly beneficiariesService: BeneficiariesService) {}

  @Get()
  async list(@CurrentUser('id') userId: string) {
    return this.beneficiariesService.list(userId);
  }

  /** Account numbers का अंदाज़ा लगाने से रोकने के लिए कड़ी सीमा। */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post()
  async add(@CurrentUser('id') userId: string, @Body() body: AddBeneficiaryDto) {
    return this.beneficiariesService.add(userId, body.accountNumber, body.nickname);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.beneficiariesService.remove(userId, id);
  }
}
