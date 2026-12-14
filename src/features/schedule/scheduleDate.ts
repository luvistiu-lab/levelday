/** Local-date helpers for the 日程 module. */
export function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface MonthCell {
  key: string;
  day: number;
  /** Belongs to the displayed month (vs. leading/trailing filler days). */
  inMonth: boolean;
}

/** 6×7 = 42 cells, weeks starting Sunday. `month` is 0-based. */
export function buildMonthGrid(year: number, month: number): MonthCell[] {
  const first = new Date(year, month, 1);
  const startOffset = first.getDay();
  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - startOffset + i);
    cells.push({ key: localDateKey(d), day: d.getDate(), inMonth: d.getMonth() === month });
  }
  return cells;
}

export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;
