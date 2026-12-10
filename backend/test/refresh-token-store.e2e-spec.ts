/// <reference types="vite/client" />
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { DataSource } from 'typeorm';
import AppDataSource from './../src/database/data-source.js';
import { TypeOrmRefreshTokenStore } from './../src/modules/auth/typeorm-refresh-token.store.js';

/**
 * The official @nestjs/authentication contract suite, run against our
 * PostgreSQL store, including the concurrency cases (parallel use of one
 * token: exactly one may win, the rest count as reuse).
 */
describe('TypeOrmRefreshTokenStore contract (e2e)', () => {
  const db: DataSource = new DataSource({
    ...AppDataSource.options,
    entities: [],
    migrations: [],
    poolSize: 10,
  } as typeof AppDataSource.options);
  const userIds = new Set<string>();

  beforeAll(async () => {
    await db.initialize();
  });

  afterAll(async () => {
    // Contract cases use their own random ids; remove what they wrote.
    const ids = [...userIds];
    await db.query(
      `DELETE FROM refresh_token_revocations WHERE user_id = ANY($1)`,
      [ids],
    );
    await db.query(`DELETE FROM refresh_tokens WHERE user_id = ANY($1)`, [ids]);
    await db.destroy();
  });

  const cases = authenticationStoreContract(
    () => {
      const store = new TypeOrmRefreshTokenStore(db);
      const save = store.saveRefreshToken.bind(store);
      store.saveRefreshToken = async (r) => {
        userIds.add(r.userId);
        return save(r);
      };
      return { refreshTokens: store };
    },
    { contracts: ['refreshTokens'], concurrent: true },
  );

  it.each(cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    await c.run();
  });
});
