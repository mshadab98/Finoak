import 'reflect-metadata';
import { Entity, getMetadataArgsStorage } from 'typeorm';
import { BaseEntity } from './base.entity.js';

@Entity('test_things')
class TestThing extends BaseEntity {}

describe('BaseEntity', () => {
  const storage = getMetadataArgsStorage();
  const columns = storage.columns.filter((c) => c.target === BaseEntity);
  const byProp = (p: string) => columns.find((c) => c.propertyName === p);

  it('uses a UUID primary key', () => {
    const id = byProp('id');
    expect(id?.options.primary).toBe(true);
    expect(
      storage.generations.find(
        (g) => g.target === BaseEntity && g.propertyName === 'id',
      )?.strategy,
    ).toBe('uuid');
  });

  it('stores timestamps as timestamptz with snake_case names', () => {
    expect(byProp('createdAt')?.mode).toBe('createDate');
    expect(byProp('createdAt')?.options).toMatchObject({
      name: 'created_at',
      type: 'timestamptz',
    });
    expect(byProp('updatedAt')?.mode).toBe('updateDate');
    expect(byProp('updatedAt')?.options).toMatchObject({
      name: 'updated_at',
      type: 'timestamptz',
    });
  });

  it('is inherited by subclasses', () => {
    expect(new TestThing()).toBeInstanceOf(BaseEntity);
  });
});
