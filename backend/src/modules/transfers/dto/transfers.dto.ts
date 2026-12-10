import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';

/** आगे-पीछे की space हटाओ; खाली हो तो undefined। */
function trimOrUndefined(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return undefined;
  }
  return trimmed;
}

/** Note में सिर्फ साधारण अक्षर। */
const NOTE_PATTERN = /^[\p{L}\p{N} .,'&()/#:@!?+-]+$/u;

/**
 * Amount हमेशा paise में, पूरा अंक (Rule 03): ₹12.50 = 1250।
 * Decimal (12.5) या string ("1250") नहीं चलेगा।
 */
export class DepositDto {
  @ApiProperty({ example: 500000, description: 'Paise (integer). 500000 = ₹5,000' })
  @IsInt()
  @Min(100)
  @Max(5_000_000)
  amountMinor: number;
}

export class TransferDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  fromAccountId: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Your own other account (self transfer)' })
  @IsOptional()
  @IsUUID()
  toAccountId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'A saved beneficiary' })
  @IsOptional()
  @IsUUID()
  beneficiaryId?: string;

  @ApiProperty({ example: 125000, description: 'Paise (integer). 125000 = ₹1,250' })
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  amountMinor: number;

  @ApiPropertyOptional({ example: 'Rent payment' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @Length(1, 140)
  @Matches(NOTE_PATTERN, { message: 'note has characters that are not allowed' })
  note?: string;
}

/** Admin reversal: कारण ज़रूरी (audit के लिए; यही transaction का note बनता है)। */
export class ReverseTransactionDto {
  @ApiProperty({ example: 'Customer reported a wrong recipient', minLength: 5, maxLength: 140 })
  @Transform(trimOrUndefined)
  @IsString()
  @Length(5, 140)
  @Matches(/\S/)
  reason: string;
}
