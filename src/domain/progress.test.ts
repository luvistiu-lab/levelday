import { describe, expect, it } from 'vitest';
import { isMilestoneComplete, isSprintComplete, milestoneProgress, sprintProgress } from './progress';
import { newAction, newSprint } from './factories';

describe('progress aggregation', () => {
  const s1 = newSprint({ title: 's1', milestoneId: 'm1' });
  const s2 = newSprint({ title: 's2', milestoneId: 'm1' });
  const sDeleted = { ...newSprint({ title: 'sd', milestoneId: 'm1' }), deletedAt: 5 };
  const actions = [
    newAction({ title: 'a', sprintId: s1.id, status: 'done' }),
    newAction({ title: 'b', sprintId: s1.id, status: 'todo' }),
    { ...newAction({ title: 'gone', sprintId: s1.id, status: 'todo' }), deletedAt: 3 },
    newAction({ title: 'c', sprintId: s2.id, status: 'done' }),
    newAction({ title: 'free', status: 'done' }),
  ];

  it('sprint progress counts its non-deleted actions', () => {
    expect(sprintProgress(s1.id, actions)).toEqual({ done: 1, total: 2, ratio: 0.5 });
    expect(sprintProgress(s2.id, actions)).toEqual({ done: 1, total: 1, ratio: 1 });
    expect(sprintProgress('none', actions)).toEqual({ done: 0, total: 0, ratio: 0 });
  });
  it('milestone progress averages sprints and ignores deleted sprints', () => {
    expect(milestoneProgress('m1', [s1, s2, sDeleted], actions)).toEqual({ done: 1, total: 2, ratio: 0.75 });
    expect(milestoneProgress('m2', [s1], actions).total).toBe(0);
  });
  it('completion flags', () => {
    expect(isSprintComplete(s2.id, actions)).toBe(true);
    expect(isSprintComplete(s1.id, actions)).toBe(false);
    expect(isSprintComplete('empty', actions)).toBe(false);
    expect(isMilestoneComplete('m1', [s1, s2], actions)).toBe(false);
    expect(isMilestoneComplete('m1', [s2], actions)).toBe(true);
  });
});
