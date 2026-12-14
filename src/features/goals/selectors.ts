/** Pure board-shaping helpers shared by the 目标 board and detail views. */
import { milestoneProgress, sprintProgress, type Progress } from '@/domain/progress';
import type { Action, Milestone, Sprint } from '@/domain/types';

export interface SprintNode {
  sprint: Sprint;
  progress: Progress;
  actions: Action[];
}

export interface MilestoneNode {
  milestone: Milestone;
  progress: Progress;
  sprints: SprintNode[];
}

const STATUS_ORDER: Record<Action['status'], number> = { in_progress: 0, todo: 1, done: 2 };

function dueKey(dueDate: string | null): string {
  return dueDate ?? '9999-12-31';
}

/** Sort by soonest due date (null last), then by creation order. */
export function sortGoals<T extends { dueDate: string | null; createdAt: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const ak = dueKey(a.dueDate);
    const bk = dueKey(b.dueDate);
    if (ak !== bk) return ak < bk ? -1 : 1;
    return a.createdAt - b.createdAt;
  });
}

export function sortActions(actions: readonly Action[]): Action[] {
  return [...actions].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.createdAt - b.createdAt,
  );
}

/** Whole-day difference between `dueDate` (YYYY-MM-DD) and today; null when absent/invalid. */
export function daysUntil(dueDate: string | null, now = Date.now()): number | null {
  if (!dueDate) return null;
  const target = new Date(`${dueDate}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86_400_000);
}

/** Builds the milestone → sprint → action tree with computed progress, sorted for display. */
export function buildBoard(
  milestones: readonly Milestone[],
  sprints: readonly Sprint[],
  actions: readonly Action[],
): MilestoneNode[] {
  const liveMilestones = milestones.filter((m) => m.deletedAt === null);
  return sortGoals(liveMilestones).map((milestone) => {
    const ownSprints = sortGoals(sprints.filter((s) => s.deletedAt === null && s.milestoneId === milestone.id));
    return {
      milestone,
      progress: milestoneProgress(milestone.id, sprints, actions),
      sprints: ownSprints.map((sprint) => ({
        sprint,
        progress: sprintProgress(sprint.id, actions),
        actions: sortActions(actions.filter((a) => a.deletedAt === null && a.sprintId === sprint.id)),
      })),
    };
  });
}

export function percent(ratio: number): number {
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}
