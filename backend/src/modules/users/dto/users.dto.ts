import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';
import { StrongPassword } from '../../../common/validators/strong-password.decorator.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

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
