import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

/** e.g. 15m, 7d, 3600s */
const DURATION = /^\d+[smhd]$/;

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/** Every env var the app reads. Missing/invalid values stop the app at boot. */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 4000;

  @IsOptional()
  @IsString()
  APP_NAME?: string;

  @IsOptional()
  @IsString()
  API_PREFIX?: string;

  @IsString()
  @IsNotEmpty()
  DB_HOST: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT = 5432;

  @IsString()
  @IsNotEmpty()
  DB_USERNAME: string;

  @IsString()
  @IsNotEmpty()
  DB_PASSWORD: string;

  @IsString()
  @IsNotEmpty()
  DB_DATABASE: string;

  @IsUrl({ require_tld: false })
  FRONTEND_URL = 'http://localhost:3000';

  /** सिर्फ भरोसेमंद proxy: 'loopback' या खाली (बंद)। कुछ और नहीं — वरना कोई भी IP नकली बना सके। */
  @IsOptional()
  @IsIn(['', 'loopback'])
  TRUST_PROXY?: string;

  /** HS256 needs >= 32 bytes; 43 base64 chars = 32 bytes. */
  @IsString()
  @MinLength(43)
  JWT_ACCESS_SECRET: string;

  @IsString()
  @Matches(DURATION)
  JWT_ACCESS_EXPIRES_IN = '15m';

  @IsString()
  @Matches(DURATION)
  JWT_REFRESH_EXPIRES_IN = '7d';

  /** MFA secrets को encrypt करने की key (कम से कम 32 अक्षर)। */
  @IsString()
  @MinLength(32)
  MFA_ENCRYPTION_KEY: string;

  /** KYC document numbers को encrypt करने की key (कम से कम 32 अक्षर)। */
  @IsString()
  @MinLength(32)
  KYC_ENCRYPTION_KEY: string;

  /** Upload हुई KYC files का private folder। */
  @IsOptional()
  @IsString()
  KYC_STORAGE_DIR?: string;
}

const PLACEHOLDER_SECRETS = new Set(['change_me', 'password', 'postgres', '']);

/**
 * App शुरू होते ही .env की हर value जांचो।
 * कुछ गलत या गायब हो तो app शुरू ही नहीं होगा।
 */
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  // .env की values (सब text होती हैं) को सही types में बदलो
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(env, { skipMissingProperties: false });

  // Error में सिर्फ variable का नाम और नियम — कभी उसकी value नहीं (Rule 12)
  const problems: string[] = [];
  for (const error of errors) {
    let ruleNames: string[] = [];
    if (error.constraints) {
      ruleNames = Object.keys(error.constraints);
    }
    problems.push(error.property + ': ' + ruleNames.join(', '));
  }

  // Production में नकली DB password नहीं चलेगा
  if (env.NODE_ENV === NodeEnv.Production) {
    const dbPassword = env.DB_PASSWORD || '';
    if (PLACEHOLDER_SECRETS.has(dbPassword)) {
      problems.push('DB_PASSWORD: placeholder value not allowed in production');
    }
  }

  // JWT secret अभी भी .env.example वाला placeholder है?
  if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET.startsWith('change_me')) {
    problems.push(
      'JWT_ACCESS_SECRET: placeholder value, generate a real secret',
    );
  }

  // KYC key अभी भी placeholder है?
  if (env.KYC_ENCRYPTION_KEY && env.KYC_ENCRYPTION_KEY.startsWith('change_me')) {
    problems.push(
      'KYC_ENCRYPTION_KEY: placeholder value, generate a real secret',
    );
  }

  // MFA key अभी भी placeholder है?
  if (env.MFA_ENCRYPTION_KEY && env.MFA_ENCRYPTION_KEY.startsWith('change_me')) {
    problems.push(
      'MFA_ENCRYPTION_KEY: placeholder value, generate a real secret',
    );
  }

  if (problems.length > 0) {
    throw new Error(
      'Invalid environment configuration:\n- ' + problems.join('\n- '),
    );
  }

  return env;
}
