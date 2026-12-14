import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  applyExpDelta,
  calculateActionExp,
  computeExpChange,
  cumulativeExpForLevel,
  effectiveStreak,
  emptyStreak,
  evaluateAchievements,
  getAchievementDefinition,
  isEffectiveFlow,
  levelFromExp,
  MIN_EFFECTIVE_FLOW_SECONDS,
  recordActivity,
  requiredExp,
  settleFlow,
  type GrowthStats,
} from './gamification';
import type { Priority, StreakState } from './types';

describe('requiredExp (前快后稳 curve)', () => {
  it('matches the integer quadratic formula', () => {
    expect(requiredExp(1)).toBe(100);
    expect(requiredExp(2)).toBe(160);
    expect(requiredExp(3)).toBe(240);
    expect(requiredExp(10)).toBe(100 + 9 * 50 + 81 * 10);
  });
  it('is strictly increasing and increments grow (fast early, steady later)', () => {
    for (let l = 1; l < 50; l++) {
      expect(requiredExp(l + 1)).toBeGreaterThan(requiredExp(l));
      expect(requiredExp(l + 2) - requiredExp(l + 1)).toBeGreaterThan(requiredExp(l + 1) - requiredExp(l));
    }
  });
  it('clamps invalid levels to Lv.1', () => {
    expect(requiredExp(0)).toBe(100);
    expect(requiredExp(-5)).toBe(100);
    expect(requiredExp(1.7)).toBe(100);
  });
  it('cumulativeExpForLevel sums previous levels', () => {
    expect(cumulativeExpForLevel(1)).toBe(0);
    expect(cumulativeExpForLevel(2)).toBe(100);
    expect(cumulativeExpForLevel(3)).toBe(260);
    expect(cumulativeExpForLevel(0)).toBe(0);
  });
});

describe('levelFromExp', () => {
  it('starts at Lv.1 with 0 exp', () => {
    expect(levelFromExp(0)).toEqual({ level: 1, currentExp: 0, nextLevelExp: 100, progress: 0, totalExp: 0 });
  });
  it('handles exact boundaries', () => {
    expect(levelFromExp(99).level).toBe(1);
    expect(levelFromExp(100).level).toBe(2);
    expect(levelFromExp(100).currentExp).toBe(0);
    expect(levelFromExp(259).level).toBe(2);
    expect(levelFromExp(260).level).toBe(3);
  });
  it('computes progress within level', () => {
    const info = levelFromExp(180);
    expect(info.level).toBe(2);
    expect(info.currentExp).toBe(80);
    expect(info.progress).toBeCloseTo(0.5);
  });
  it('treats negative / NaN / fractional exp safely', () => {
    expect(levelFromExp(-50).totalExp).toBe(0);
    expect(levelFromExp(Number.NaN).level).toBe(1);
    expect(levelFromExp(Number.POSITIVE_INFINITY).level).toBe(1);
    expect(levelFromExp(150.9).totalExp).toBe(150);
  });
  it('round-trips with cumulativeExpForLevel', () => {
    for (const l of [1, 2, 5, 12, 30]) {
      expect(levelFromExp(cumulativeExpForLevel(l)).level).toBe(l);
      expect(levelFromExp(cumulativeExpForLevel(l) - 1).level).toBe(Math.max(1, l - 1));
    }
  });
  it('stops at MAX_LEVEL', () => {
    expect(levelFromExp(Number.MAX_SAFE_INTEGER).level).toBe(999);
  });
});

describe('calculateActionExp', () => {
  it('uses priority base exp', () => {
    expect(calculateActionExp({ priority: 'low', estimatedMinutes: null })).toBe(10);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: null })).toBe(15);
    expect(calculateActionExp({ priority: 'high', estimatedMinutes: null })).toBe(20);
    expect(calculateActionExp({ priority: 'urgent', estimatedMinutes: null })).toBe(25);
  });
  it('adds estimate bonus 5 per 15 minutes capped at 30', () => {
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: 14 })).toBe(15);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: 15 })).toBe(20);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: 60 })).toBe(35);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: 600 })).toBe(45);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: 0 })).toBe(15);
    expect(calculateActionExp({ priority: 'medium', estimatedMinutes: -30 })).toBe(15);
    // corrupted priority falls back to medium
    expect(calculateActionExp({ priority: 'bogus' as Priority, estimatedMinutes: null })).toBe(15);
  });
});

describe('Flow 5-minute threshold', () => {
  it('requires at least 5 minutes and completed status', () => {
    expect(MIN_EFFECTIVE_FLOW_SECONDS).toBe(300);
    expect(isEffectiveFlow(299, 'completed')).toBe(false);
    expect(isEffectiveFlow(300, 'completed')).toBe(true);
    expect(isEffectiveFlow(3000, 'abandoned')).toBe(false);
  });
  it('settles exp at 2 per full minute', () => {
    expect(settleFlow(299, 'completed')).toEqual({ effectiveSeconds: 0, exp: 0 });
    expect(settleFlow(300, 'completed')).toEqual({ effectiveSeconds: 300, exp: 10 });
    expect(settleFlow(25 * 60 + 59, 'completed')).toEqual({ effectiveSeconds: 1559, exp: 50 });
    expect(settleFlow(30 * 60, 'abandoned')).toEqual({ effectiveSeconds: 0, exp: 0 });
    expect(settleFlow(-10, 'completed')).toEqual({ effectiveSeconds: 0, exp: 0 });
  });
  it('has no daily cap: many sessions accumulate linearly', () => {
    let total = 0;
    for (let i = 0; i < 40; i++) total += settleFlow(60 * 60, 'completed').exp;
    expect(total).toBe(40 * 120);
  });
});

describe('EXP rollback (防刷分)', () => {
  it('applyExpDelta never goes below zero', () => {
    expect(applyExpDelta(50, -80)).toBe(0);
    expect(applyExpDelta(50, 30)).toBe(80);
  });
  it('grant then rollback restores exact totals', () => {
    const grant = computeExpChange(90, 10, 25);
    expect(grant).toEqual({ totalExp: 115, attributeExp: 35, levelBefore: 1, levelAfter: 2, leveledUp: true });
    const back = computeExpChange(grant.totalExp, grant.attributeExp, -25);
    expect(back.totalExp).toBe(90);
    expect(back.attributeExp).toBe(10);
    expect(back.levelAfter).toBe(1);
    expect(back.leveledUp).toBe(false);
  });
  it('rollback clamps total and attribute exp at 0 and recomputes level', () => {
    const r = computeExpChange(10, 5, -40);
    expect(r.totalExp).toBe(0);
    expect(r.attributeExp).toBe(0);
    expect(r.levelAfter).toBe(1);
  });
  it('null attribute stays null', () => {
    expect(computeExpChange(0, null, 10).attributeExp).toBeNull();
  });
  it('repeated check/uncheck cycles cannot farm exp', () => {
    let total = 0;
    const exp = calculateActionExp({ priority: 'urgent', estimatedMinutes: 120 });
    for (let i = 0; i < 100; i++) {
      total = computeExpChange(total, null, exp).totalExp;
      total = computeExpChange(total, null, -exp).totalExp;
    }
    expect(total).toBe(0);
  });
});

describe('streak', () => {
  it('starts at 1 on first activity', () => {
    expect(recordActivity(emptyStreak(), '2026-01-01')).toEqual({ current: 1, best: 1, lastActiveDate: '2026-01-01' });
  });
  it('same-day activity does not increase', () => {
    const s = recordActivity(emptyStreak(), '2026-01-01');
    expect(recordActivity(s, '2026-01-01')).toBe(s);
  });
  it('consecutive days increase including month boundaries', () => {
    let s = recordActivity(emptyStreak(), '2026-01-31');
    s = recordActivity(s, '2026-02-01');
    s = recordActivity(s, '2026-02-02');
    expect(s.current).toBe(3);
    expect(s.best).toBe(3);
  });
  it('gap resets counter only (best kept, no penalty)', () => {
    let s: StreakState = { current: 5, best: 5, lastActiveDate: '2026-01-05' };
    s = recordActivity(s, '2026-01-08');
    expect(s).toEqual({ current: 1, best: 5, lastActiveDate: '2026-01-08' });
  });
  it('ignores clock moving backwards', () => {
    const s = { current: 3, best: 4, lastActiveDate: '2026-01-05' };
    expect(recordActivity(s, '2026-01-01')).toBe(s);
  });
  it('effectiveStreak shows 0 after a missed day', () => {
    const s = { current: 4, best: 4, lastActiveDate: '2026-01-05' };
    expect(effectiveStreak(s, '2026-01-05')).toBe(4);
    expect(effectiveStreak(s, '2026-01-06')).toBe(4);
    expect(effectiveStreak(s, '2026-01-07')).toBe(0);
    expect(effectiveStreak(emptyStreak(), '2026-01-07')).toBe(0);
  });
});

describe('achievements', () => {
  const zero: GrowthStats = {
    completedActions: 0,
    completedFlows: 0,
    totalFocusSeconds: 0,
    bestStreak: 0,
    completedSprints: 0,
    completedMilestones: 0,
    level: 1,
  };
  it('nothing unlocked at zero', () => {
    expect(evaluateAchievements(zero, [])).toEqual([]);
  });
  it('unlocks matching badges and skips already unlocked', () => {
    const stats = { ...zero, completedActions: 1, completedFlows: 1 };
    expect(evaluateAchievements(stats, [])).toEqual(['first_action', 'first_flow']);
    expect(evaluateAchievements(stats, new Set(['first_action']))).toEqual(['first_flow']);
  });
  it('every definition can be satisfied', () => {
    const maxed: GrowthStats = {
      completedActions: 1000,
      completedFlows: 1000,
      totalFocusSeconds: 1e9,
      bestStreak: 1000,
      completedSprints: 10,
      completedMilestones: 10,
      level: 100,
    };
    expect(evaluateAchievements(maxed, [])).toHaveLength(ACHIEVEMENTS.length);
  });
  it('threshold boundaries', () => {
    expect(evaluateAchievements({ ...zero, bestStreak: 2 }, [])).not.toContain('streak_3');
    expect(evaluateAchievements({ ...zero, bestStreak: 3 }, [])).toContain('streak_3');
    expect(evaluateAchievements({ ...zero, totalFocusSeconds: 36000 }, [])).toContain('focus_10h');
    expect(evaluateAchievements({ ...zero, level: 5 }, [])).toContain('level_5');
    expect(evaluateAchievements({ ...zero, completedSprints: 1, completedMilestones: 1 }, [])).toEqual([
      'first_sprint',
      'first_milestone',
    ]);
  });
  it('lookup definitions by id', () => {
    expect(getAchievementDefinition('first_flow')?.name).toBe('初入心流');
    expect(getAchievementDefinition('nope')).toBeUndefined();
  });
});
