/** Goal progress aggregation (Sprint <- Actions, Milestone <- Sprints). Pure. */
import type { Action, Sprint } from './types';

export interface Progress {
  done: number;
  total: number;
  /** 0..1 */
  ratio: number;
}

const EMPTY: Progress = { done: 0, total: 0, ratio: 0 };

export function sprintProgress(sprintId: string, actions: readonly Action[]): Progress {
  const own = actions.filter((a) => a.deletedAt === null && a.sprintId === sprintId);
  if (own.length === 0) return EMPTY;
  const done = own.filter((a) => a.status === 'done').length;
  return { done, total: own.length, ratio: done / own.length };
}

export function isSprintComplete(sprintId: string, actions: readonly Action[]): boolean {
  const p = sprintProgress(sprintId, actions);
  return p.total > 0 && p.done === p.total;
}

/** Milestone progress = mean of its sprints' ratios; `done/total` counts completed sprints. */
export function milestoneProgress(
  milestoneId: string,
  sprints: readonly Sprint[],
  actions: readonly Action[],
): Progress {
  const own = sprints.filter((s) => s.deletedAt === null && s.milestoneId === milestoneId);
  if (own.length === 0) return EMPTY;
  let sum = 0;
  let done = 0;
  for (const s of own) {
    const p = sprintProgress(s.id, actions);
    sum += p.ratio;
    if (p.total > 0 && p.done === p.total) done++;
  }
  return { done, total: own.length, ratio: sum / own.length };
}

export function isMilestoneComplete(
  milestoneId: string,
  sprints: readonly Sprint[],
  actions: readonly Action[],
): boolean {
  const p = milestoneProgress(milestoneId, sprints, actions);
  return p.total > 0 && p.done === p.total;
}
