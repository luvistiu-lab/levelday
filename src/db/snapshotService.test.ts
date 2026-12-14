import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './database';
import {
  exportSnapshot,
  importSnapshot,
  parseSnapshot,
  serializeSnapshot,
  SnapshotValidationError,
} from './snapshotService';
import { createDefaultSettings, newMilestone } from '../domain/factories';
import type { AppSettings } from '../domain/types';
import type { SnapshotData } from '../domain/schemas';

async function resetDb() {
  await Promise.all([
    db.milestones.clear(),
    db.sprints.clear(),
    db.actions.clear(),
    db.focusSessions.clear(),
    db.attributes.clear(),
    db.achievements.clear(),
    db.aiConversations.clear(),
    db.settings.clear(),
  ]);
}

const emptyData = (): SnapshotData => ({
  milestones: [],
  sprints: [],
  actions: [],
  focusSessions: [],
  attributes: [],
  achievements: [],
  aiConversations: [],
  settings: [],
});

function settingsWithSecrets(now: number): AppSettings {
  const base = createDefaultSettings(now);
  return {
    ...base,
    search: { provider: 'tavily', apiKey: 'SECRET-KEY', maxResults: 5 },
    llmPresets: [
      { id: 'p1', name: '预设', protocol: 'openai', baseUrl: 'https://x', apiKey: 'LLM-KEY', model: 'm' },
    ],
  };
}

describe('snapshotService 快照导出 / 校验 / 导入', () => {
  beforeEach(resetDb);

  it('导出结构包含 app / schemaVersion / exportedAt，并默认剔除 API Key', async () => {
    await db.settings.put(settingsWithSecrets(1000));
    await db.milestones.put(newMilestone({ title: 'M' }, 1000));

    const snap = await exportSnapshot({ now: 5000 });
    expect(snap.app).toBe('LevelDay');
    expect(snap.schemaVersion).toBe(1);
    expect(snap.exportedAt).toBe(5000);
    expect(snap.includesSecrets).toBe(false);
    expect(snap.data.milestones).toHaveLength(1);
    expect(snap.data.settings[0]?.search.apiKey).toBe('');
    expect(snap.data.settings[0]?.llmPresets[0]?.apiKey).toBe('');
  });

  it('includeSecrets=true 时保留 API Key', async () => {
    await db.settings.put(settingsWithSecrets(1000));
    const snap = await exportSnapshot({ includeSecrets: true, now: 5000 });
    expect(snap.includesSecrets).toBe(true);
    expect(snap.data.settings[0]?.search.apiKey).toBe('SECRET-KEY');
    expect(snap.data.settings[0]?.llmPresets[0]?.apiKey).toBe('LLM-KEY');
  });

  it('serializeSnapshot 产出可被 parseSnapshot 回读的 JSON', async () => {
    await db.milestones.put(newMilestone({ title: 'M' }, 1000));
    const json = await serializeSnapshot({ now: 5000 });
    const back = parseSnapshot(json);
    expect(back.data.milestones).toHaveLength(1);
  });

  it('非法 JSON 抛 SnapshotValidationError', async () => {
    await expect(importSnapshot('{ this is not json')).rejects.toBeInstanceOf(SnapshotValidationError);
  });

  it('结构非法（缺字段 / 版本不符）被 Zod 拦截', async () => {
    await expect(importSnapshot({ app: 'LevelDay', schemaVersion: 1 })).rejects.toBeInstanceOf(
      SnapshotValidationError,
    );
    await expect(
      importSnapshot({ app: 'LevelDay', schemaVersion: 999, exportedAt: 1, includesSecrets: false, data: emptyData() }),
    ).rejects.toBeInstanceOf(SnapshotValidationError);
  });

  it('overwrite 全量覆盖：清空旧数据后写入快照内容', async () => {
    await db.milestones.put(newMilestone({ title: '旧数据' }, 1000));
    const fresh = newMilestone({ title: '新快照' }, 2000);
    const snapshot = {
      app: 'LevelDay' as const,
      schemaVersion: 1 as const,
      exportedAt: 9000,
      includesSecrets: false,
      data: { ...emptyData(), milestones: [fresh] },
    };

    const result = await importSnapshot(snapshot, 'overwrite');
    const all = await db.milestones.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]?.title).toBe('新快照');
    expect(result.totals.inserted).toBe(1);
  });

  it('merge 按 ID 智能合并：更新的覆盖、陈旧跳过、新增插入', async () => {
    // 库里 m1 较新（updatedAt=2000）
    const existing = { ...newMilestone({ title: '库里较新' }, 1000), updatedAt: 2000 };
    await db.milestones.put(existing);

    // 快照里：m1 为陈旧版本（updatedAt=1000），m2 为全新
    const staleSame = { ...newMilestone({ title: '快照陈旧' }, 1000), id: existing.id, updatedAt: 1000 };
    const added = newMilestone({ title: '新增' }, 1500);
    const snapshot = {
      app: 'LevelDay' as const,
      schemaVersion: 1 as const,
      exportedAt: 9000,
      includesSecrets: false,
      data: { ...emptyData(), milestones: [staleSame, added] },
    };

    const result = await importSnapshot(snapshot, 'merge');
    const m1 = await db.milestones.get(existing.id);
    expect(m1?.title).toBe('库里较新'); // 陈旧快照未覆盖
    expect(result.tables.milestones.skipped).toBe(1);
    expect(result.tables.milestones.inserted).toBe(1);
    const all = await db.milestones.toArray();
    expect(all.some((m) => m.title === '新增')).toBe(true);
  });

  it('merge 时快照更新则覆盖', async () => {
    const existing = { ...newMilestone({ title: '旧' }, 1000), updatedAt: 1000 };
    await db.milestones.put(existing);
    const fresher = { ...newMilestone({ title: '新' }, 2000), id: existing.id, updatedAt: 2000 };
    const snapshot = {
      app: 'LevelDay' as const,
      schemaVersion: 1 as const,
      exportedAt: 9000,
      includesSecrets: false,
      data: { ...emptyData(), milestones: [fresher] },
    };
    const result = await importSnapshot(snapshot, 'merge');
    expect((await db.milestones.get(existing.id))?.title).toBe('新');
    expect(result.tables.milestones.updated).toBe(1);
  });
});
