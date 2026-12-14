import { describe, expect, it } from 'vitest';
import { effortScore, rankActions, recommendNextAction, scoreAction, urgencyScore } from './recommendation';
import { newAction } from './factories';
import type { Priority } from './types';

const TODAY = '2026-03-10';

describe('urgencyScore', () => {
  it('scores by due date proximity', () => {
    expect(urgencyScore({ dueDate: '2026-03-08', plannedDate: null }, TODAY)).toEqual({ score: 100, reason: '已过期 2 天' });
    expect(urgencyScore({ dueDate: TODAY, plannedDate: null }, TODAY).score).toBe(85);
    expect(urgencyScore({ dueDate: '2026-03-11', plannedDate: null }, TODAY).score).toBe(70);
    expect(urgencyScore({ dueDate: '2026-03-13', plannedDate: null }, TODAY)).toEqual({ score: 42, reason: '3 天后截止' });
    expect(urgencyScore({ dueDate: '2026-04-30', plannedDate: null }, TODAY)).toEqual({ score: 0, reason: null });
  });
  it('falls back to planned date', () => {
    expect(urgencyScore({ dueDate: null, plannedDate: '2026-03-01' }, TODAY).score).toBe(50);
    expect(urgencyScore({ dueDate: null, plannedDate: TODAY }, TODAY).score).toBe(45);
    expect(urgencyScore({ dueDate: null, plannedDate: '2026-03-12' }, TODAY).score).toBe(20);
    expect(urgencyScore({ dueDate: null, plannedDate: '2026-05-12' }, TODAY).score).toBe(0);
  });
  it('no dates => 0', () => {
    expect(urgencyScore({ dueDate: null, plannedDate: null }, TODAY)).toEqual({ score: 0, reason: null });
  });
});

describe('effortScore', () => {
  it('rewards quick wins and slightly penalises long tasks', () => {
    expect(effortScore(null).score).toBe(0);
    expect(effortScore(0).score).toBe(0);
    expect(effortScore(20)).toEqual({ score: 10, reason: '快速可完成' });
    expect(effortScore(45).score).toBe(5);
    expect(effortScore(90).score).toBe(0);
    expect(effortScore(240).score).toBe(-5);
  });
});

describe('scoreAction', () => {
  it('combines components and boosts in-progress & focus', () => {
    const a = newAction({ title: 'x', priority: 'urgent', dueDate: TODAY, estimatedMinutes: 20, status: 'in_progress', isFocus: true });
    const s = scoreAction(a, TODAY);
    expect(s.score).toBe(85 + 40 + 10 + 6 + 8);
    expect(s.reasons).toEqual(['今天截止', '紧急优先级', '快速可完成', '进行中', '今日焦点']);
  });
  it('labels high priority', () => {
    expect(scoreAction(newAction({ title: 'x', priority: 'high' }), TODAY).reasons).toContain('高优先级');
  });
});

describe('rankActions / recommendNextAction', () => {
  it('excludes done and deleted actions', () => {
    const done = newAction({ title: 'done', status: 'done', priority: 'urgent' });
    const deleted = { ...newAction({ title: 'del', priority: 'urgent' }), deletedAt: 1 };
    const open = newAction({ title: 'open', priority: 'low' });
    expect(rankActions([done, deleted, open], TODAY).map((r) => r.action.title)).toEqual(['open']);
  });
  it('overdue beats high priority without deadline', () => {
    const overdue = newAction({ title: 'overdue', priority: 'low', dueDate: '2026-03-01' });
    const important = newAction({ title: 'important', priority: 'urgent' });
    expect(recommendNextAction([important, overdue], TODAY)?.action.title).toBe('overdue');
  });
  it('tie-breaks by earlier due date then creation time', () => {
    const a = newAction({ title: 'a', priority: 'medium' }, 2000);
    const b = newAction({ title: 'b', priority: 'medium' }, 1000);
    expect(rankActions([a, b], TODAY).map((r) => r.action.title)).toEqual(['b', 'a']);
    const c = newAction({ title: 'c', priority: 'medium', dueDate: '2026-06-01' }, 3000);
    const d = newAction({ title: 'd', priority: 'medium', dueDate: '2026-05-01' }, 4000);
    // both far away => urgency 0, same score; earlier due date first, then no-date ones
    expect(rankActions([a, c, d], TODAY).map((r) => r.action.title)).toEqual(['d', 'c', 'a']);
  });
  it('sorts later due dates after earlier ones regardless of input order', () => {
    const late = newAction({ title: 'late', priority: 'medium', dueDate: '2026-09-01' }, 1);
    const early = newAction({ title: 'early', priority: 'medium', dueDate: '2026-08-01' }, 2);
    expect(rankActions([early, late], TODAY).map((r) => r.action.title)).toEqual(['early', 'late']);
  });
  it('corrupted priority falls back to medium weight', () => {
    const a = { ...newAction({ title: 'x' }), priority: 'bogus' as Priority };
    expect(scoreAction(a, TODAY).score).toBe(20);
  });
  it('returns null when nothing to do', () => {
    expect(recommendNextAction([], TODAY)).toBeNull();
  });
});
