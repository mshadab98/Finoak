import { registerAs } from '@nestjs/config';

/** Secrets come only from env (Rule 02); validated in env.validation.ts. */
export default registerAs('auth', () => ({
  accessTokenSecret: process.env.JWT_ACCESS_SECRET,
  accessTokenTtl: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  refreshTokenTtl: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  /** Absolute max life of a sign-in, however often it refreshes. */
  refreshTokenAbsoluteTtl: '30d',
  /** MFA (TOTP) secrets इसी key से encrypt होते हैं। */
  mfaEncryptionKey: process.env.MFA_ENCRYPTION_KEY,
}));
