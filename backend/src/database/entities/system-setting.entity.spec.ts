import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { BaseEntity } from './base.entity.js';
import { SystemSetting } from './system-setting.entity.js';

describe('SystemSetting entity', () => {
  const storage = getMetadataArgsStorage();
  const col = (p: string) =>
    storage.columns.find(
      (c) => c.target === SystemSetting && c.propertyName === p,
    );

  it('maps to system_settings and extends BaseEntity', () => {
    const table = storage.tables.find((t) => t.target === SystemSetting);
    expect(table?.name).toBe('system_settings');
    expect(new SystemSetting()).toBeInstanceOf(BaseEntity);
  });

  it('has a unique index on key', () => {
    const idx = storage.indices.find(
      (i) => i.target === SystemSetting && i.name === 'uq_system_settings_key',
    );
    expect(idx?.unique).toBe(true);
  });

  it('enforces lower_snake_case keys with a DB check', () => {
    const check = storage.checks.find((c) => c.target === SystemSetting);
    expect(check?.name).toBe('chk_system_settings_key_format');
  });

  it('stores value as jsonb and is_secret defaults to false', () => {
    expect(col('value')?.options.type).toBe('jsonb');
    expect(col('isSecret')?.options).toMatchObject({
      name: 'is_secret',
      default: false,
    });
  });

  it('has an optimistic-lock version column', () => {
    expect(col('version')?.mode).toBe('version');
  });
});
