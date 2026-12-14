/**
 * Snapshot (快照) service: export the full business dataset to a versioned JSON
 * payload, validate it with Zod on import, and restore either by full overwrite
 * or by ID-based smart merge.
 */
import type { Table } from 'dexie';
import { db } from './database';
import {
  SNAPSHOT_APP_ID,
  SNAPSHOT_SCHEMA_VERSION,
  SnapshotSchema,
  formatZodError,
  type Snapshot,
  type SnapshotData,
} from '../domain/schemas';
import type { BaseEntity } from '../domain/types';

export type ImportMode = 'overwrite' | 'merge';

export interface ExportOptions {
  /** Include LLM / Search API keys in the payload. Defaults to false. */
  includeSecrets?: boolean;
  /** Override the export timestamp (for deterministic tests). */
  now?: number;
}

export interface SnapshotTableCount {
  inserted: number;
  updated: number;
  skipped: number;
}

export interface ImportResult {
  mode: ImportMode;
  tables: Record<string, SnapshotTableCount>;
  totals: SnapshotTableCount;
}

/** Thrown when the imported payload is not valid JSON or fails schema validation. */
export class SnapshotValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotValidationError';
  }
}

const TABLE_KEYS = [
  'milestones',
  'sprints',
  'actions',
  'focusSessions',
  'attributes',
  'achievements',
  'aiConversations',
  'settings',
] as const;

type SnapshotTableKey = (typeof TABLE_KEYS)[number];

const emptyCount = (): SnapshotTableCount => ({ inserted: 0, updated: 0, skipped: 0 });

/** Removes secrets (API keys) from a settings payload. */
function stripSecrets(data: SnapshotData): SnapshotData {
  return {
    ...data,
    settings: data.settings.map((s) => ({
      ...s,
      search: { ...s.search, apiKey: '' },
      llmPresets: s.llmPresets.map((p) => ({ ...p, apiKey: '' })),
    })),
  };
}

/** Reads every table into a versioned, optionally de-secreted snapshot object. */
export async function exportSnapshot(options: ExportOptions = {}): Promise<Snapshot> {
  const now = options.now ?? Date.now();
  const includeSecrets = options.includeSecrets ?? false;
  const raw: SnapshotData = {
    milestones: await db.milestones.toArray(),
    sprints: await db.sprints.toArray(),
    actions: await db.actions.toArray(),
    focusSessions: await db.focusSessions.toArray(),
    attributes: await db.attributes.toArray(),
    achievements: await db.achievements.toArray(),
    aiConversations: await db.aiConversations.toArray(),
    settings: await db.settings.toArray(),
  };
  const data = includeSecrets ? raw : stripSecrets(raw);
  return {
    app: SNAPSHOT_APP_ID,
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    exportedAt: now,
    includesSecrets: includeSecrets,
    data,
  };
}

/** Convenience: export as a pretty-printed JSON string (ready to download). */
export async function serializeSnapshot(options: ExportOptions = {}): Promise<string> {
  return JSON.stringify(await exportSnapshot(options), null, 2);
}

/** Parses and strictly validates a snapshot (string or object). Throws on any problem. */
export function parseSnapshot(input: string | unknown): Snapshot {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input);
    } catch {
      throw new SnapshotValidationError('快照文件不是合法的 JSON');
    }
  }
  const parsed = SnapshotSchema.safeParse(raw);
  if (!parsed.success) {
    throw new SnapshotValidationError(`快照校验失败：${formatZodError(parsed.error)}`);
  }
  return parsed.data;
}

/**
 * Applies one table's rows.
 * - overwrite: clear then bulk insert.
 * - merge: per-id last-write-wins on `updatedAt`; newer snapshots win, older are skipped.
 */
async function applyTable<T extends BaseEntity>(
  table: Table<T, string>,
  rows: readonly T[],
  mode: ImportMode,
  count: SnapshotTableCount,
): Promise<void> {
  if (mode === 'overwrite') {
    await table.clear();
    if (rows.length > 0) await table.bulkPut([...rows]);
    count.inserted += rows.length;
    return;
  }
  for (const row of rows) {
    const existing = await table.get(row.id);
    if (!existing) {
      await table.put(row);
      count.inserted += 1;
    } else if (row.updatedAt > existing.updatedAt) {
      await table.put(row);
      count.updated += 1;
    } else {
      count.skipped += 1;
    }
  }
}

/**
 * Validates and imports a snapshot into the database in one transaction.
 * @param input JSON string or snapshot object.
 * @param mode 'overwrite' (full restore) or 'merge' (smart merge by ID).
 */
export async function importSnapshot(
  input: string | unknown,
  mode: ImportMode = 'overwrite',
): Promise<ImportResult> {
  const snapshot = parseSnapshot(input);
  const data = snapshot.data;
  const tables = Object.fromEntries(TABLE_KEYS.map((k) => [k, emptyCount()])) as Record<
    SnapshotTableKey,
    SnapshotTableCount
  >;

  await db.transaction(
    'rw',
    [
      db.milestones,
      db.sprints,
      db.actions,
      db.focusSessions,
      db.attributes,
      db.achievements,
      db.aiConversations,
      db.settings,
    ],
    async () => {
      await applyTable(db.milestones, data.milestones, mode, tables.milestones);
      await applyTable(db.sprints, data.sprints, mode, tables.sprints);
      await applyTable(db.actions, data.actions, mode, tables.actions);
      await applyTable(db.focusSessions, data.focusSessions, mode, tables.focusSessions);
      await applyTable(db.attributes, data.attributes, mode, tables.attributes);
      await applyTable(db.achievements, data.achievements, mode, tables.achievements);
      await applyTable(db.aiConversations, data.aiConversations, mode, tables.aiConversations);
      await applyTable(db.settings, data.settings, mode, tables.settings);
    },
  );

  const totals = emptyCount();
  for (const k of TABLE_KEYS) {
    totals.inserted += tables[k].inserted;
    totals.updated += tables[k].updated;
    totals.skipped += tables[k].skipped;
  }
  return { mode, tables, totals };
}

export const snapshotService = {
  export: exportSnapshot,
  serialize: serializeSnapshot,
  parse: parseSnapshot,
  import: importSnapshot,
};
