import 'reflect-metadata';
import { NodeEnv, validateEnv } from './env.validation.js';

const valid = {
  NODE_ENV: 'development',
  PORT: '4000',
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USERNAME: 'ledgoryx',
  DB_PASSWORD: 'super-secret-value',
  DB_DATABASE: 'ledgoryx_db',
  FRONTEND_URL: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'a'.repeat(64),
  MFA_ENCRYPTION_KEY: 'b'.repeat(64),
  KYC_ENCRYPTION_KEY: 'c'.repeat(64),
};

describe('validateEnv', () => {
  it('accepts a valid config and converts numbers', () => {
    const env = validateEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.DB_PORT).toBe(5432);
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
  });

  it('rejects missing DB credentials', () => {
    const { DB_PASSWORD: _p, DB_USERNAME: _u, ...rest } = valid;
    expect(() => validateEnv(rest)).toThrow(/DB_PASSWORD/);
  });

  it('rejects an invalid port', () => {
    expect(() => validateEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => validateEnv({ ...valid, PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging-x' })).toThrow(
      /NODE_ENV/,
    );
  });

  it('rejects placeholder DB password in production', () => {
    expect(() =>
      validateEnv({
        ...valid,
        NODE_ENV: 'production',
        DB_PASSWORD: 'change_me',
      }),
    ).toThrow(/placeholder/);
  });

  it('never puts secret values in the error message (Rule 12)', () => {
    try {
      validateEnv({ ...valid, PORT: 'abc' });
    } catch (e) {
      expect((e as Error).message).not.toContain('super-secret-value');
    }
  });

  it('requires a JWT secret of at least 32 bytes', () => {
    expect(() => validateEnv({ ...valid, JWT_ACCESS_SECRET: 'short' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
    const { JWT_ACCESS_SECRET: _s, ...rest } = valid;
    expect(() => validateEnv(rest)).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects the placeholder JWT secret', () => {
    expect(() =>
      validateEnv({
        ...valid,
        JWT_ACCESS_SECRET: 'change_me_generate_with_openssl_rand_base64_48',
      }),
    ).toThrow(/placeholder/);
  });

  it('rejects a bad token lifetime', () => {
    expect(() =>
      validateEnv({ ...valid, JWT_ACCESS_EXPIRES_IN: '15 minutes' }),
    ).toThrow(/JWT_ACCESS_EXPIRES_IN/);
  });

  it('requires an MFA encryption key of at least 32 characters', () => {
    expect(() => validateEnv({ ...valid, MFA_ENCRYPTION_KEY: 'short' })).toThrow(
      /MFA_ENCRYPTION_KEY/,
    );
    expect(() =>
      validateEnv({
        ...valid,
        MFA_ENCRYPTION_KEY: 'change_me_generate_with_openssl_rand_base64_48',
      }),
    ).toThrow(/placeholder/);
  });

  it('requires a real KYC encryption key', () => {
    expect(() => validateEnv({ ...valid, KYC_ENCRYPTION_KEY: 'short' })).toThrow(
      /KYC_ENCRYPTION_KEY/,
    );
    expect(() =>
      validateEnv({
        ...valid,
        KYC_ENCRYPTION_KEY: 'change_me_generate_with_openssl_rand_base64_48',
      }),
    ).toThrow(/placeholder/);
  });
});
