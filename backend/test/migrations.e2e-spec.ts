/// <reference types="vite/client" />
import { QueryFailedError, QueryRunner } from 'typeorm';
import AppDataSource from './../src/database/data-source.js';

/**
 * Runs against the real local database (Rule 11): checks that migrations are
 * fully applied and that DB constraints hold. Every write happens inside a
 * transaction that is rolled back, so no test data is left behind.
 */
describe('Database migrations (e2e)', () => {
  let runner: QueryRunner;

  beforeAll(async () => {
    // Vitest can't use TypeORM's file-glob loader, so load the same files via
    // Vite's glob (same patterns as data-source.ts).
    const classes = (mods: Record<string, Record<string, unknown>>) =>
      Object.values(mods).flatMap((m) =>
        Object.values(m).filter(
          (v): v is new (...args: never[]) => unknown =>
            typeof v === 'function',
        ),
      );
    AppDataSource.setOptions({
      entities: classes(
        import.meta.glob<Record<string, unknown>>('../src/**/*.entity.ts', {
          eager: true,
        }),
      ).filter((c) => c.name !== 'BaseEntity'),
      migrations: classes(
        import.meta.glob<Record<string, unknown>>(
          '../src/database/migrations/*.ts',
          { eager: true },
        ),
      ),
    });
    if (!AppDataSource.isInitialized) await AppDataSource.initialize();
  });

  afterAll(async () => {
    await AppDataSource.destroy();
  });

  beforeEach(async () => {
    runner = AppDataSource.createQueryRunner();
    await runner.startTransaction();
  });

  afterEach(async () => {
    await runner.rollbackTransaction();
    await runner.release();
  });

  it('has no pending migrations', async () => {
    expect(await AppDataSource.showMigrations()).toBe(false);
  });

  it('entities match the schema (no un-migrated changes)', async () => {
    const sql = await AppDataSource.driver.createSchemaBuilder().log();
    expect(sql.upQueries.map((q) => q.query)).toEqual([]);
  });

  it('system_settings: inserts with generated uuid and version 1', async () => {
    const [row] = await runner.query(
      `INSERT INTO system_settings (key, value) VALUES ($1, $2)
       RETURNING id, version, is_secret`,
      ['test_setting', JSON.stringify({ enabled: true })],
    );
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(row.version).toBe(1);
    expect(row.is_secret).toBe(false);
  });

  it('system_settings: rejects duplicate keys', async () => {
    await runner.query(
      `INSERT INTO system_settings (key, value) VALUES ('dup_key', '1')`,
    );
    await runner.query('SAVEPOINT s');
    await expect(
      runner.query(
        `INSERT INTO system_settings (key, value) VALUES ('dup_key', '2')`,
      ),
    ).rejects.toThrow(QueryFailedError);
    await runner.query('ROLLBACK TO SAVEPOINT s');
  });

  it('system_settings: rejects badly formatted keys', async () => {
    await expect(
      runner.query(
        `INSERT INTO system_settings (key, value) VALUES ('Bad-Key', '1')`,
      ),
    ).rejects.toThrow(/chk_system_settings_key_format/);
  });
});
