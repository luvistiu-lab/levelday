/**
 * Gamification pure algorithms: level curve, EXP calculation, rollback,
 * streaks and achievement evaluation. No React / DB dependencies.
 *
 * Rules (SPEC 3.5):
 * - "前快后稳" level curve: requiredExp(L) = 100 + (L-1)*50 + (L-1)^2*10
 * - Action completion & effective Flow both yield EXP; bound attribute receives the same amount.
 * - Unchecking a completed Action rolls back exactly the awarded EXP (floor 0).
 * - Flow needs >= 5 full minutes to count; abandoned / short sessions yield 0.
 * - No daily cap. No failure penalty: breaking a streak only resets the counter.
 */
import type { Action, FocusSessionStatus, Priority, StreakState } from './types';
import { addDays, daysBetween } from '../utils/date';

export const MIN_EFFECTIVE_FLOW_SECONDS = 5 * 60;
export const FLOW_EXP_PER_MINUTE = 2;
export const MAX_LEVEL = 999;

const PRIORITY_BASE_EXP: Record<Priority, number> = {
  low: 10,
  medium: 15,
  high: 20,
  urgent: 25,
};

/** EXP needed to advance from `level` to `level + 1`. */
export function requiredExp(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 100 + (l - 1) * 50 + (l - 1) ** 2 * 10;
}

/** Total EXP needed to reach `level` from Lv.1 with 0 EXP. */
export function cumulativeExpForLevel(level: number): number {
  let sum = 0;
  for (let l = 1; l < Math.max(1, Math.floor(level)); l++) sum += requiredExp(l);
  return sum;
}

export interface LevelInfo {
  level: number;
  /** EXP accumulated inside the current level */
  currentExp: number;
  /** EXP required to reach next level */
  nextLevelExp: number;
  /** 0..1 */
  progress: number;
  totalExp: number;
}

export function levelFromExp(totalExp: number): LevelInfo {
  const total = Math.max(0, Math.floor(Number.isFinite(totalExp) ? totalExp : 0));
  let level = 1;
  let remaining = total;
  while (level < MAX_LEVEL && remaining >= requiredExp(level)) {
    remaining -= requiredExp(level);
    level++;
  }
  const nextLevelExp = requiredExp(level);
  return {
    level,
    currentExp: remaining,
    nextLevelExp,
    progress: Math.min(1, remaining / nextLevelExp),
    totalExp: total,
  };
}

/** EXP granted for completing an action: priority base + estimate bonus (5 per 15 min, max 30). */
export function calculateActionExp(action: Pick<Action, 'priority' | 'estimatedMinutes'>): number {
  const base = PRIORITY_BASE_EXP[action.priority] ?? PRIORITY_BASE_EXP.medium;
  const minutes = action.estimatedMinutes ?? 0;
  const bonus = minutes > 0 ? Math.min(30, Math.floor(minutes / 15) * 5) : 0;
  return base + bonus;
}

export function isEffectiveFlow(elapsedSeconds: number, status: FocusSessionStatus): boolean {
  return status === 'completed' && elapsedSeconds >= MIN_EFFECTIVE_FLOW_SECONDS;
}

export interface FlowSettlement {
  effectiveSeconds: number;
  exp: number;
}

/** Settles a Flow session: only completed sessions with >= 5 min count. */
export function settleFlow(elapsedSeconds: number, status: FocusSessionStatus): FlowSettlement {
  const secs = Math.max(0, Math.floor(elapsedSeconds));
  if (!isEffectiveFlow(secs, status)) return { effectiveSeconds: 0, exp: 0 };
  return { effectiveSeconds: secs, exp: Math.floor(secs / 60) * FLOW_EXP_PER_MINUTE };
}

/** Apply an EXP delta keeping the result >= 0. */
export function applyExpDelta(current: number, delta: number): number {
  return Math.max(0, Math.floor(current + delta));
}

export interface ExpChange {
  totalExp: number;
  attributeExp: number | null;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
}

/** Computes new totals when granting (`delta > 0`) or rolling back (`delta < 0`) EXP. */
export function computeExpChange(
  totalExp: number,
  attributeExp: number | null,
  delta: number,
): ExpChange {
  const levelBefore = levelFromExp(totalExp).level;
  const nextTotal = applyExpDelta(totalExp, delta);
  const levelAfter = levelFromExp(nextTotal).level;
  return {
    totalExp: nextTotal,
    attributeExp: attributeExp === null ? null : applyExpDelta(attributeExp, delta),
    levelBefore,
    levelAfter,
    leveledUp: levelAfter > levelBefore,
  };
}

/* ---------------- Streak ---------------- */

export function emptyStreak(): StreakState {
  return { current: 0, best: 0, lastActiveDate: null };
}

/** Records activity on `today`. Consecutive day => +1, same day => unchanged, gap => restart at 1. */
export function recordActivity(streak: StreakState, today: string): StreakState {
  if (streak.lastActiveDate === today) return streak;
  let current = 1;
  if (streak.lastActiveDate && addDays(streak.lastActiveDate, 1) === today) {
    current = streak.current + 1;
  } else if (streak.lastActiveDate && daysBetween(streak.lastActiveDate, today) < 0) {
    // Clock moved backwards: never penalise, keep state.
    return streak;
  }
  return { current, best: Math.max(streak.best, current), lastActiveDate: today };
}

/** Streak to display: resets to 0 (count only, no EXP penalty) if yesterday was missed. */
export function effectiveStreak(streak: StreakState, today: string): number {
  if (!streak.lastActiveDate) return 0;
  const gap = daysBetween(streak.lastActiveDate, today);
  return gap <= 1 ? streak.current : 0;
}

/* ---------------- Achievements ---------------- */

export interface GrowthStats {
  completedActions: number;
  completedFlows: number;
  totalFocusSeconds: number;
  bestStreak: number;
  completedSprints: number;
  completedMilestones: number;
  level: number;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  check: (stats: GrowthStats) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'first_action',
    name: '迈出第一步',
    description: '完成第一个行动',
    icon: '🚀',
    check: (s) => s.completedActions >= 1,
  },
  {
    id: 'actions_10',
    name: '行动派',
    description: '累计完成 10 个行动',
    icon: '⚡',
    check: (s) => s.completedActions >= 10,
  },
  {
    id: 'actions_50',
    name: '执行机器',
    description: '累计完成 50 个行动',
    icon: '🏭',
    check: (s) => s.completedActions >= 50,
  },
  {
    id: 'first_flow',
    name: '初入心流',
    description: '首次完成有效心流',
    icon: '🌊',
    check: (s) => s.completedFlows >= 1,
  },
  {
    id: 'focus_10h',
    name: '十小时专注',
    description: '累计有效专注 10 小时',
    icon: '⏳',
    check: (s) => s.totalFocusSeconds >= 10 * 3600,
  },
  {
    id: 'streak_3',
    name: '三日连击',
    description: '连续活跃 3 天',
    icon: '🔥',
    check: (s) => s.bestStreak >= 3,
  },
  {
    id: 'streak_7',
    name: '一周不断',
    description: '连续活跃 7 天',
    icon: '📅',
    check: (s) => s.bestStreak >= 7,
  },
  {
    id: 'first_sprint',
    name: '冲刺完成',
    description: '完成首个冲刺',
    icon: '🏁',
    check: (s) => s.completedSprints >= 1,
  },
  {
    id: 'first_milestone',
    name: '里程碑达成',
    description: '完成首个里程碑',
    icon: '🏆',
    check: (s) => s.completedMilestones >= 1,
  },
  {
    id: 'level_5',
    name: '渐入佳境',
    description: '达到 Lv.5',
    icon: '⭐',
    check: (s) => s.level >= 5,
  },
  {
    id: 'level_10',
    name: '十级玩家',
    description: '达到 Lv.10',
    icon: '🌟',
    check: (s) => s.level >= 10,
  },
];

export function getAchievementDefinition(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/** Returns ids of achievements newly satisfied (badges are never revoked). */
export function evaluateAchievements(
  stats: GrowthStats,
  unlocked: ReadonlySet<string> | readonly string[],
): string[] {
  const set = unlocked instanceof Set ? unlocked : new Set(unlocked as readonly string[]);
  return ACHIEVEMENTS.filter((a) => !set.has(a.id) && a.check(stats)).map((a) => a.id);
}
