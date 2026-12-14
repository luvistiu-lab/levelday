import { describe, expect, it } from 'vitest';
import { buildMonthGrid, localDateKey, WEEKDAYS } from './scheduleDate';

describe('日程日期工具', () => {
  it('formats a local date key with zero padding', () => {
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('builds a 42-cell grid starting on Sunday', () => {
    // 2026-02-01 is a Sunday → first cell is Feb 1 itself.
    const grid = buildMonthGrid(2026, 1);
    expect(grid).toHaveLength(42);
    expect(WEEKDAYS).toHaveLength(7);
    expect(grid[0]!.key).toBe('2026-02-01');
    expect(grid[0]!.inMonth).toBe(true);
    expect(grid.filter((c) => c.inMonth)).toHaveLength(28);
  });

  it('pads leading filler days for a month not starting on Sunday', () => {
    // 2026-01-01 is a Thursday → 4 leading filler days (Sun–Wed).
    const grid = buildMonthGrid(2026, 0);
    expect(grid[0]!.inMonth).toBe(false);
    expect(grid.find((c) => c.key === '2026-01-01')!.inMonth).toBe(true);
    expect(grid.filter((c) => c.inMonth)).toHaveLength(31);
  });
});
