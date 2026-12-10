import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { StrongPassword } from '../../../common/validators/strong-password.decorator.js';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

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
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  refreshToken: string;
}
