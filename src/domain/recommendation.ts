/**
 * Local "Next Action" recommendation engine (SPEC 3.3).
 * Score = deadline urgency + priority weight + quick-win bonus (+ small boosts).
 */
import type { Action, Priority } from './types';
import { daysBetween } from '../utils/date';

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgent: 40,
  high: 30,
  medium: 20,
  low: 10,
};

export interface ScoredAction {
  action: Action;
  score: number;
  reasons: string[];
}

/** Deadline urgency 0..100 based on due date (fallback planned date). */
export function urgencyScore(action: Pick<Action, 'dueDate' | 'plannedDate'>, today: string): {
  score: number;
  reason: string | null;
} {
  if (action.dueDate) {
    const diff = daysBetween(today, action.dueDate);
    if (diff < 0) return { score: 100, reason: `已过期 ${-diff} 天` };
    if (diff === 0) return { score: 85, reason: '今天截止' };
    if (diff === 1) return { score: 70, reason: '明天截止' };
    return { score: Math.max(0, 60 - diff * 6), reason: diff <= 7 ? `${diff} 天后截止` : null };
  }
  if (action.plannedDate) {
    const diff = daysBetween(today, action.plannedDate);
    if (diff < 0) return { score: 50, reason: '计划日期已过' };
    if (diff === 0) return { score: 45, reason: '计划今天' };
    return { score: Math.max(0, 30 - diff * 5), reason: null };
  }
  return { score: 0, reason: null };
}

/** Shorter tasks get a small quick-win bonus; very long tasks a slight penalty. */
export function effortScore(estimatedMinutes: number | null): { score: number; reason: string | null } {
  if (estimatedMinutes === null || estimatedMinutes <= 0) return { score: 0, reason: null };
  if (estimatedMinutes <= 30) return { score: 10, reason: '快速可完成' };
  if (estimatedMinutes <= 60) return { score: 5, reason: null };
  if (estimatedMinutes > 120) return { score: -5, reason: null };
  return { score: 0, reason: null };
}

export function scoreAction(action: Action, today: string): ScoredAction {
  const reasons: string[] = [];
  const urgency = urgencyScore(action, today);
  if (urgency.reason) reasons.push(urgency.reason);
  const priority = PRIORITY_WEIGHT[action.priority] ?? PRIORITY_WEIGHT.medium;
  if (action.priority === 'urgent' || action.priority === 'high') {
    reasons.push(action.priority === 'urgent' ? '紧急优先级' : '高优先级');
  }
  const effort = effortScore(action.estimatedMinutes);
  if (effort.reason) reasons.push(effort.reason);
  let score = urgency.score + priority + effort.score;
  if (action.status === 'in_progress') {
    score += 6;
    reasons.push('进行中');
  }
  if (action.isFocus) {
    score += 8;
    reasons.push('今日焦点');
  }
  return { action, score, reasons };
}

/** Ranks all not-done, non-deleted actions. Ties: earlier due date, then older creation. */
export function rankActions(actions: readonly Action[], today: string): ScoredAction[] {
  return actions
    .filter((a) => a.deletedAt === null && a.status !== 'done')
    .map((a) => scoreAction(a, today))
    .sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      const dx = x.action.dueDate ?? '9999-12-31';
      const dy = y.action.dueDate ?? '9999-12-31';
      if (dx !== dy) return dx < dy ? -1 : 1;
      return x.action.createdAt - y.action.createdAt;
    });
}

export function recommendNextAction(actions: readonly Action[], today: string): ScoredAction | null {
  return rankActions(actions, today)[0] ?? null;
}
