import { describe, expect, it } from 'vitest';
import { buildBoard, daysUntil, percent, sortActions, sortGoals } from './selectors';
import { newAction, newMilestone, newSprint } from '@/domain/factories';

describe('目标 selectors', () => {
  const m1 = newMilestone({ title: 'A', dueDate: '2026-03-01' }, 1);
  const m2 = newMilestone({ title: 'B', dueDate: '2026-01-01' }, 2);
  const m3 = newMilestone({ title: 'C', dueDate: null }, 3);
  const gone = newMilestone({ title: 'gone', dueDate: '2020-01-01' }, 4);
  gone.deletedAt = 100;
  const s1 = newSprint({ title: 'S1', milestoneId: m1.id }, 5);
  const a1 = newAction({ title: 'a1', sprintId: s1.id }, 6);
  const a2 = newAction({ title: 'a2', sprintId: s1.id, status: 'done' }, 7);

  it('sorts goals by due date, null last, ignoring deleted', () => {
    const order = sortGoals([m1, m2, m3, gone].filter((m) => m.deletedAt === null)).map((m) => m.title);
    expect(order).toEqual(['B', 'A', 'C']);
  });

  it('builds milestone → sprint → action tree with progress', () => {
    const board = buildBoard([m1, m2, m3, gone], [s1], [a1, a2]);
    expect(board.map((n) => n.milestone.id)).toEqual([m2.id, m1.id, m3.id]);
    const node = board.find((n) => n.milestone.id === m1.id)!;
    expect(node.sprints).toHaveLength(1);
    expect(node.sprints[0]!.progress).toEqual({ done: 1, total: 2, ratio: 0.5 });
    expect(node.sprints[0]!.actions.map((a) => a.id)).toEqual([a1.id, a2.id]);
    expect(node.progress.ratio).toBeCloseTo(0.5);
  });

  it('orders actions in_progress → todo → done', () => {
    const ip = newAction({ title: 'ip', status: 'in_progress' }, 10);
    const todo = newAction({ title: 'todo' }, 11);
    const done = newAction({ title: 'done', status: 'done' }, 12);
    expect(sortActions([done, todo, ip]).map((a) => a.title)).toEqual(['ip', 'todo', 'done']);
  });

  it('computes whole-day deltas and percentages', () => {
    const now = new Date('2026-01-01T12:00:00').getTime();
    expect(daysUntil('2026-01-11', now)).toBe(10);
    expect(daysUntil('2025-12-31', now)).toBe(-1);
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil('not-a-date', now)).toBeNull();
    expect(percent(0.5)).toBe(50);
    expect(percent(2)).toBe(100);
    expect(percent(-1)).toBe(0);
  });
});
