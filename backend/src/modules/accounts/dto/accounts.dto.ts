import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { AccountStatus, OpenableAccountType } from '../accounts.constants.js';

/** आगे-पीछे की space हटाओ। */
function trim(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim();
}

/** नया account खोलो: सिर्फ SAVINGS या WALLET (MERCHANT नहीं)। */
export class OpenAccountDto {
  @ApiProperty({ enum: OpenableAccountType })
  @IsEnum(OpenableAccountType)
  type: OpenableAccountType;
}

/** Admin list के filter। */
export class ListAccountsQueryDto {
  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}

/** Freeze या close करते समय कारण ज़रूरी। */
export class AccountReasonDto {
  @ApiProperty({ example: 'Suspicious activity reported' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;
}
