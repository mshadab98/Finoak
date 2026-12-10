import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/**
 * Password rules for setting a password (sign-up, change). Never applied at
 * sign-in, so passwords set under older rules keep working.
 */
export function StrongPassword(): PropertyDecorator {
  return applyDecorators(
    IsString(),
    MinLength(10),
    MaxLength(128),
    Matches(/[a-z]/, { message: '$property must contain a lowercase letter' }),
    Matches(/[A-Z]/, { message: '$property must contain an uppercase letter' }),
    Matches(/\d/, { message: '$property must contain a digit' }),
  );
}
