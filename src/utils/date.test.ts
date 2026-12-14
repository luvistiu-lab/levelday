import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  describeCountdown,
  formatDuration,
  formatMinutes,
  isValidDateString,
  monthGrid,
  todayString,
  toDateString,
} from './date';
import { uuid } from './id';

describe('date utils', () => {
  it('formats and validates', () => {
    expect(toDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(todayString(new Date(2026, 11, 31, 23, 59).getTime())).toBe('2026-12-31');
    expect(isValidDateString('2026-02-28')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026/02/01')).toBe(false);
  });
  it('adds days across months/years and diffs', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-01-01', '2026-03-01')).toBe(59);
    expect(daysBetween('2026-03-01', '2026-01-01')).toBe(-59);
  });
  it('month grid is Monday-first full weeks', () => {
    const grid = monthGrid(2026, 1); // Feb 2026 starts Sunday
    expect(grid[0]![0]!.date).toBe('2026-01-26');
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid.flat().filter((c) => c.inMonth)).toHaveLength(28);
  });
  it('countdown labels', () => {
    expect(describeCountdown(null, '2026-01-01')).toBe('无截止日期');
    expect(describeCountdown('2026-01-01', '2026-01-01')).toBe('今天截止');
    expect(describeCountdown('2026-01-04', '2026-01-01')).toBe('剩余 3 天');
    expect(describeCountdown('2025-12-30', '2026-01-01')).toBe('已过期 2 天');
  });
  it('durations', () => {
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-3)).toBe('00:00');
    expect(formatMinutes(59 * 60)).toBe('59 分钟');
    expect(formatMinutes(120 * 60)).toBe('2 小时');
    expect(formatMinutes(135 * 60)).toBe('2 小时 15 分钟');
  });
});

describe('uuid', () => {
  it('produces v4 format and unique values', () => {
    const a = uuid();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuid()).not.toBe(a);
  });
});
