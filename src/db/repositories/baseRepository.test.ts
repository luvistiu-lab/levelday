import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../database';
import { milestoneRepository } from './goalRepository';
import { NotFoundError } from './baseRepository';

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

describe('EntityRepository 通用软删除语义', () => {
  beforeEach(resetDb);

  it('insert 后可 get / list 读回', async () => {
    const m = await milestoneRepository.create({ title: '里程碑一' }, 1000);
    expect((await milestoneRepository.get(m.id))?.title).toBe('里程碑一');
    expect(await milestoneRepository.list()).toHaveLength(1);
  });

  it('softDelete 后 get 返回 undefined，list 过滤，getIncludingDeleted 仍可见', async () => {
    const m = await milestoneRepository.create({ title: '待删' }, 1000);
    await milestoneRepository.softDelete(m.id, 2000);
    expect(await milestoneRepository.get(m.id)).toBeUndefined();
    expect(await milestoneRepository.list()).toHaveLength(0);
    const raw = await milestoneRepository.getIncludingDeleted(m.id);
    expect(raw?.deletedAt).toBe(2000);
    expect(await milestoneRepository.listIncludingDeleted()).toHaveLength(1);
  });

  it('softDelete 后 getOrThrow 抛 NotFoundError', async () => {
    const m = await milestoneRepository.create({ title: 'x' }, 1000);
    await milestoneRepository.softDelete(m.id, 2000);
    await expect(milestoneRepository.getOrThrow(m.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('restore 恢复为可见状态', async () => {
    const m = await milestoneRepository.create({ title: '复活' }, 1000);
    await milestoneRepository.softDelete(m.id, 2000);
    const restored = await milestoneRepository.restore(m.id, 3000);
    expect(restored.deletedAt).toBeNull();
    expect(await milestoneRepository.get(m.id)).toBeDefined();
  });

  it('update 更新字段且 updatedAt 不回退', async () => {
    const m = await milestoneRepository.create({ title: 'v1' }, 5000);
    const next = await milestoneRepository.update(m.id, { title: 'v2' }, 4000);
    expect(next.title).toBe('v2');
    // Math.max(now, current.updatedAt) 保护：传入更早的 now 不会回退时间戳
    expect(next.updatedAt).toBe(5000);
  });
});
