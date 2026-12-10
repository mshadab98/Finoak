import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

/** आगे-पीछे की space और बीच की spaces हटाओ (account number के लिए)। */
function removeSpaces(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.replace(/\s+/g, '');
}

/** आगे-पीछे की space हटाओ। */
function trim(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim();
}

/** Beneficiary जोड़ो: Finoak account number + छोटा नाम। */
export class AddBeneficiaryDto {
  @ApiProperty({ example: '71234567890123' })
  @Transform(removeSpaces)
  @IsString()
  @Matches(/^[0-9]{14}$/, { message: 'accountNumber must be a 14-digit Finoak account number' })
  accountNumber: string;

  @ApiProperty({ example: 'Rent - Oliver' })
  @Transform(trim)
  @IsString()
  @Length(2, 40)
  @Matches(/^[\p{L}\p{N} .,'&()-]+$/u, { message: 'nickname has characters that are not allowed' })
  nickname: string;
}
