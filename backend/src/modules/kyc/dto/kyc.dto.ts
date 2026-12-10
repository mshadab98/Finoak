import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import {
  DUMMY_NUMBER_PATTERN,
  KycDocumentType,
  KycLevel,
  KycStatus,
} from '../kyc.constants.js';

/** आगे-पीछे की space हटाओ और बड़े अक्षर करो। */
function trimUpper(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim().toUpperCase();
}

/** आगे-पीछे की space हटाओ। */
function trim(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim();
}

/** KYC भेजने का form (multipart: ये fields + "file")। */
export class SubmitKycDto {
  @ApiProperty({ enum: KycLevel })
  @IsEnum(KycLevel)
  level: KycLevel;

  @ApiProperty({ enum: KycDocumentType })
  @IsEnum(KycDocumentType)
  documentType: KycDocumentType;

  /** Rule 16: सिर्फ dummy number, जैसे DUMMY-ABCD1234। */
  @ApiProperty({ example: 'DUMMY-ABCD1234' })
  @Transform(trimUpper)
  @IsString()
  @Matches(DUMMY_NUMBER_PATTERN, {
    message:
      'documentNumber must be a dummy number like DUMMY-ABCD1234 (real documents are not allowed)',
  })
  documentNumber: string;

  // File यहाँ नहीं — वो multer से अलग आती है (@UploadedFile)।
}

/** Admin list का filter। */
export class ListKycQueryDto {
  @ApiPropertyOptional({ enum: KycStatus })
  @IsOptional()
  @IsEnum(KycStatus)
  status?: KycStatus;
}

/** Reject करते समय कारण ज़रूरी। */
export class RejectKycDto {
  @ApiProperty({ example: 'Document image is not readable' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;
}
