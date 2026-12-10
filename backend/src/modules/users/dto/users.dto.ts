import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';
import { StrongPassword } from '../../../common/validators/strong-password.decorator.js';

/** आगे-पीछे की space हटाओ। */
function trim(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim();
}

/**
 * Only fields a user may change about themselves. Email, status, lockout
 * fields etc. are rejected by the global ValidationPipe (unknown fields).
 * Email change needs a verification flow and comes with Sessions & MFA.
 */
export class UpdateProfileDto {
  @ApiProperty({ example: 'Asha Verma' })
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  fullName: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @StrongPassword()
  newPassword: string;
}
