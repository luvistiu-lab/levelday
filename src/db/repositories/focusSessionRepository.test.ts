import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../database';
import { focusSessionRepository } from './index';
import { createDefaultSettings } from '../../domain/factories';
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

describe('FocusSessionRepository 心流结算与中断记录', () => {
  beforeEach(resetDb);

  it('不足 5 分钟的完成场次只记录、不发 EXP', async () => {
    const r = await focusSessionRepository.finish({
      mode: 'countdown',
      actionId: null,
      startedAt: 1000,
      endedAt: 1000 + 240_000,
      plannedSeconds: 1500,
      elapsedSeconds: 240,
      status: 'completed',
    });
    expect(r.session.effectiveSeconds).toBe(0);
    expect(r.session.awardedExp).toBe(0);
    expect((await db.settings.get(SETTINGS_ID))?.profile.totalExp ?? 0).toBe(0);
  });

  it('满 5 分钟的完成场次计入有效时长与 EXP（2 EXP/分钟）', async () => {
    const r = await focusSessionRepository.finish({
      mode: 'countdown',
      actionId: null,
      startedAt: 1000,
      endedAt: 1000 + 600_000,
      plannedSeconds: 600,
      elapsedSeconds: 600,
      status: 'completed',
    });
    expect(r.session.effectiveSeconds).toBe(600);
    expect(r.session.awardedExp).toBe(20); // 600s / 60 * 2
    expect((await db.settings.get(SETTINGS_ID))?.profile.totalExp).toBe(20);
  });

  it('中途放弃：记录中断标签与短语，并把自定义短语沉淀到设置', async () => {
    await db.settings.put(createDefaultSettings(1000));
    const r = await focusSessionRepository.finish({
      mode: 'stopwatch',
      actionId: null,
      startedAt: 1000,
      endedAt: 2000,
      plannedSeconds: null,
      elapsedSeconds: 300,
      status: 'abandoned',
      interruptionTags: ['手机消息'],
      interruptionNote: '忍不住刷手机',
    });
    expect(r.session.status).toBe('abandoned');
    expect(r.session.interruptionTags).toContain('手机消息');
    expect(r.session.awardedExp).toBe(0);
    const settings = await db.settings.get(SETTINGS_ID);
    expect(settings?.interruptionPhrases).toContain('忍不住刷手机');
  });
});
