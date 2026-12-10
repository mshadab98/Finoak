import { plainToInstance, Type } from 'class-transformer';
import {
  IsEnum,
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
}

const PLACEHOLDER_SECRETS = new Set(['change_me', 'password', 'postgres', '']);

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(env, { skipMissingProperties: false });

  // Error text lists only variable names and rule names — never values (Rule 12).
  const problems = errors.map(
    (e) => `${e.property}: ${Object.keys(e.constraints ?? {}).join(', ')}`,
  );

  if (
    env.NODE_ENV === NodeEnv.Production &&
    PLACEHOLDER_SECRETS.has(env.DB_PASSWORD ?? '')
  ) {
    problems.push('DB_PASSWORD: placeholder value not allowed in production');
  }

  if (env.JWT_ACCESS_SECRET?.startsWith('change_me')) {
    problems.push(
      'JWT_ACCESS_SECRET: placeholder value, generate a real secret',
    );
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n- ${problems.join('\n- ')}`,
    );
  }

  return env;
}
