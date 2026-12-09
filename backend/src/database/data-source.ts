import 'reflect-metadata';
import 'dotenv/config';

import { DataSource } from 'typeorm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const currentDir = dirname(fileURLToPath(import.meta.url));

/**
 * DataSource used by the TypeORM CLI for migrations (Rule 11).
 * Credentials come only from .env (Rule 02).
 */
const AppDataSource = new DataSource({
  type: 'postgres',

  host: process.env.DB_HOST || 'localhost',

  port: Number(process.env.DB_PORT || 5432),

  username: process.env.DB_USERNAME,

  password: process.env.DB_PASSWORD,

  database: process.env.DB_DATABASE,

  entities: [join(currentDir, '../**/*.entity{.ts,.js}')],

  migrations: [join(currentDir, 'migrations/*{.ts,.js}')],

  migrationsTableName: 'database_migrations',

  synchronize: false,

  // gen_random_uuid() is built into PostgreSQL 13+, no extension needed.
  uuidExtension: 'pgcrypto',

  logging: ['error', 'warn'],
});

export default AppDataSource;
