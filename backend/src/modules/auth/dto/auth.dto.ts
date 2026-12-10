import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { StrongPassword } from '../../../common/validators/strong-password.decorator.js';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  IsOptional,
  Matches,
  MaxLength,
} from 'class-validator';

/** Email के आगे-पीछे की space हटाओ और छोटे अक्षरों में करो। */
function normalizeEmail(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim().toLowerCase();
}

/** आगे-पीछे की space हटाओ। */
function trim(params: { value: unknown }): unknown {
  const value = params.value;
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim();
}

export class RegisterDto {
  @ApiProperty({ example: 'asha@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** Strength rules apply at sign-up only, never at sign-in. */
  @ApiProperty({ example: 'Correct-horse-42', minLength: 10, maxLength: 128 })
  @StrongPassword()
  password: string;

  @ApiProperty({ example: 'Asha Verma' })
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  fullName: string;
}

export class LoginDto {
  @ApiProperty({ example: 'asha@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;

  /** MFA चालू हो तो: authenticator app का 6 अंकों का code। */
  @ApiProperty({ required: false, example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{6}$/, { message: 'mfaCode must be 6 digits' })
  mfaCode?: string;

  /** MFA चालू हो और फ़ोन पास न हो तो: एक recovery code (एक बार ही चलेगा)। */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  recoveryCode?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  refreshToken: string;
}
