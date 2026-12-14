import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../database';
import { actionRepository } from './actionRepository';
import { attributeRepository } from './index';
import { calculateActionExp } from '../../domain/gamification';
import { SETTINGS_ID } from '../../domain/types';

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

describe('ActionRepository 完成与回退 EXP', () => {
  beforeEach(resetDb);

  it('complete 向 profile 与绑定维度发放精确 EXP', async () => {
    const attr = await attributeRepository.create({ name: '项目开发' }, 1000);
    const a = await actionRepository.create(
      { title: '写文档', priority: 'high', estimatedMinutes: 45, attributeId: attr.id },
      1000,
    );
    const expected = calculateActionExp({ priority: 'high', estimatedMinutes: 45 });
    const r = await actionRepository.complete(a.id, 2000);
    expect(r.action.status).toBe('done');
    expect(r.action.awardedExp).toBe(expected);
    expect(r.action.awardedAttributeId).toBe(attr.id);
    expect((await db.settings.get(SETTINGS_ID))?.profile.totalExp).toBe(expected);
    expect((await db.attributes.get(attr.id))?.exp).toBe(expected);
  });

  it('重复 complete 幂等，不重复发分', async () => {
    const a = await actionRepository.create({ title: 'A', priority: 'medium' }, 1000);
    await actionRepository.complete(a.id, 2000);
    const totalAfterFirst = (await db.settings.get(SETTINGS_ID))?.profile.totalExp;
    const second = await actionRepository.complete(a.id, 3000);
    expect(second.delta).toBe(0);
    expect((await db.settings.get(SETTINGS_ID))?.profile.totalExp).toBe(totalAfterFirst);
  });

  it('uncomplete 精确扣回，且 EXP 下限为 0', async () => {
    const attr = await attributeRepository.create({ name: '体能生活' }, 1000);
    const a = await actionRepository.create(
      { title: '跑步', priority: 'urgent', estimatedMinutes: 60, attributeId: attr.id },
      1000,
    );
    await actionRepository.complete(a.id, 2000);
    // 人为把总经验降低，制造"扣回后不足 0"的边界
    const s = await db.settings.get(SETTINGS_ID);
    if (s) await db.settings.put({ ...s, profile: { ...s.profile, totalExp: 10 } });

    const r = await actionRepository.uncomplete(a.id, 'todo', 3000);
    expect(r.action.status).toBe('todo');
    expect(r.action.awardedExp).toBe(0);
    expect((await db.settings.get(SETTINGS_ID))?.profile.totalExp).toBe(0);
    expect((await db.attributes.get(attr.id))?.exp).toBe(0);
  });

  it('创建行动引用不存在的维度时抛 NotFoundError', async () => {
    await expect(
      actionRepository.create({ title: '坏引用', attributeId: 'no-such-attr' }, 1000),
    ).rejects.toThrow(/不存在或已删除/);
  });

  it('toggleFocus 切换今日焦点标记', async () => {
    const a = await actionRepository.create({ title: '焦点', isFocus: false }, 1000);
    const flipped = await actionRepository.toggleFocus(a.id, 2000);
    expect(flipped.isFocus).toBe(true);
  });
});
