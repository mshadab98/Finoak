import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { DataSource } from 'typeorm';
import AppDataSource from './../src/database/data-source.js';
import { TypeOrmMfaStore } from './../src/modules/mfa/typeorm-mfa.store.js';

/**
 * @nestjs/authentication का official contract test, हमारे PostgreSQL MFA
 * store पर — concurrency वाले cases समेत (एक code दो बार न चले)।
 */
describe('TypeOrmMfaStore contract (e2e)', () => {
  const dataSource = new DataSource({
    ...AppDataSource.options,
    entities: [],
    migrations: [],
    poolSize: 10,
  } as typeof AppDataSource.options);
  const userIds = new Set<string>();

  beforeAll(async () => {
    await dataSource.initialize();
  });

  afterAll(async () => {
    const ids = Array.from(userIds);
    await dataSource.query(`DELETE FROM mfa_totp WHERE user_id = ANY($1)`, [ids]);
    await dataSource.query(`DELETE FROM mfa_recovery_codes WHERE user_id = ANY($1)`, [ids]);
    await dataSource.query(`DELETE FROM mfa_failures WHERE user_id = ANY($1)`, [ids]);
    await dataSource.destroy();
  });

  const cases = authenticationStoreContract(
    () => {
      const store = new TypeOrmMfaStore(dataSource);
      // हर method जिस user id पर चले, उसे याद रखो ताकि बाद में साफ़ कर सकें
      const methodNames = [
        'getTotp',
        'saveTotp',
        'claimTotpStep',
        'saveRecoveryCodes',
        'consumeRecoveryCode',
        'countRecoveryCodes',
        'recordMfaFailure',
        'countMfaFailures',
        'clearMfaFailures',
      ] as const;
      for (const name of methodNames) {
        const original = store[name].bind(store) as (...args: unknown[]) => unknown;
        (store as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
          userIds.add(String(args[0]));
          return original(...args);
        };
      }
      return { mfa: store };
    },
    { contracts: ['mfa'], concurrent: true },
  );

  for (const contractCase of cases) {
    it(contractCase.name, async () => {
      await contractCase.run();
    });
  }
});
