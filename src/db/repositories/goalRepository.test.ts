import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../database';
import { milestoneRepository, sprintRepository } from './goalRepository';
import { actionRepository } from './actionRepository';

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

describe('GoalRepository 层级约束与级联删除', () => {
  beforeEach(resetDb);

  it('冲刺必须归属存在的里程碑，否则抛 NotFoundError', async () => {
    await expect(
      sprintRepository.create({ title: '孤儿冲刺', milestoneId: 'nope' }, 1000),
    ).rejects.toThrow(/不存在或已删除/);
  });

  it('删除里程碑：级联软删除其冲刺，并解绑这些冲刺下的行动', async () => {
    const m = await milestoneRepository.create({ title: 'M' }, 1000);
    const s = await sprintRepository.create({ title: 'S', milestoneId: m.id }, 1000);
    const a = await actionRepository.create({ title: 'A', sprintId: s.id }, 1000);

    await milestoneRepository.remove(m.id, 2000);

    expect(await milestoneRepository.get(m.id)).toBeUndefined();
    expect(await sprintRepository.get(s.id)).toBeUndefined();
    const rawSprint = await db.sprints.get(s.id);
    expect(rawSprint?.deletedAt).toBe(2000);
    // 行动保留，但解除冲刺关联
    const liveAction = await db.actions.get(a.id);
    expect(liveAction?.deletedAt).toBeNull();
    expect(liveAction?.sprintId).toBeNull();
  });

  it('删除冲刺：其行动作为独立行动存活并解绑', async () => {
    const m = await milestoneRepository.create({ title: 'M' }, 1000);
    const s = await sprintRepository.create({ title: 'S', milestoneId: m.id }, 1000);
    const a = await actionRepository.create({ title: 'A', sprintId: s.id }, 1000);

    await sprintRepository.remove(s.id, 2000);

    expect(await sprintRepository.get(s.id)).toBeUndefined();
    const liveAction = await db.actions.get(a.id);
    expect(liveAction?.sprintId).toBeNull();
    expect(liveAction?.deletedAt).toBeNull();
  });
});
