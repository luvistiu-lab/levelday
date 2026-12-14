/** Generic repository with soft-delete semantics shared by all entity tables. */
import type { Table } from 'dexie';
import type { BaseEntity } from '../../domain/types';

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} 不存在或已删除（id=${id}）`);
    this.name = 'NotFoundError';
  }
}

export type EntityPatch<T extends BaseEntity> = Partial<Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>;

export const isAlive = <T extends BaseEntity>(e: T | undefined): e is T => !!e && e.deletedAt === null;

export class EntityRepository<T extends BaseEntity> {
  constructor(
    protected readonly table: () => Table<T, string>,
    protected readonly entityName: string,
  ) {}

  /** Returns the entity only if it exists and is not soft-deleted. */
  async get(id: string): Promise<T | undefined> {
    const e = await this.table().get(id);
    return isAlive(e) ? e : undefined;
  }

  async getOrThrow(id: string): Promise<T> {
    const e = await this.get(id);
    if (!e) throw new NotFoundError(this.entityName, id);
    return e;
  }

  /** Raw access including soft-deleted rows (snapshots / sync). */
  async getIncludingDeleted(id: string): Promise<T | undefined> {
    return this.table().get(id);
  }

  /** All non-deleted rows. */
  async list(): Promise<T[]> {
    return this.table()
      .filter((e) => e.deletedAt === null)
      .toArray();
  }

  /** Non-deleted rows matching an indexed field. */
  async listBy(index: keyof T & string, value: string | number): Promise<T[]> {
    const rows = await this.table().where(index).equals(value).toArray();
    return rows.filter((e) => e.deletedAt === null);
  }

  async listIncludingDeleted(): Promise<T[]> {
    return this.table().toArray();
  }

  async insert(entity: T): Promise<T> {
    await this.table().add(entity);
    return entity;
  }

  async update(id: string, patch: EntityPatch<T>, now = Date.now()): Promise<T> {
    const current = await this.getOrThrow(id);
    const next = { ...current, ...patch, updatedAt: Math.max(now, current.updatedAt) } as T;
    await this.table().put(next);
    return next;
  }

  async softDelete(id: string, now = Date.now()): Promise<void> {
    const current = await this.getOrThrow(id);
    await this.table().put({ ...current, deletedAt: now, updatedAt: Math.max(now, current.updatedAt) });
  }

  async restore(id: string, now = Date.now()): Promise<T> {
    const current = await this.table().get(id);
    if (!current) throw new NotFoundError(this.entityName, id);
    const next = { ...current, deletedAt: null, updatedAt: Math.max(now, current.updatedAt) };
    await this.table().put(next);
    return next;
  }
}
