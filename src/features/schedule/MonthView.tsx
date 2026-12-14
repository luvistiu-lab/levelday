import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { Action } from '@/domain/types';
import { Button } from '@/components/ui/button';
import type { ScheduleViewProps } from './viewRegistry';
import { ActionCard } from './ActionCard';
import { buildMonthGrid, localDateKey, WEEKDAYS } from './scheduleDate';

export function MonthView({ actions, sprints, attributes }: ScheduleViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selected, setSelected] = useState(() => localDateKey());

  const today = localDateKey();
  const live = actions.filter((a) => a.deletedAt === null);
  const byDay = new Map<string, Action[]>();
  for (const action of live) {
    const key = action.plannedDate ?? action.dueDate;
    if (!key) continue;
    const arr = byDay.get(key) ?? [];
    arr.push(action);
    byDay.set(key, arr);
  }

  const cells = buildMonthGrid(cursor.year, cursor.month);
  const dayActions = byDay.get(selected) ?? [];

  function shift(delta: number) {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  function gotoToday() {
    const now = new Date();
    setCursor({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(localDateKey(now));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button size="icon" variant="ghost" aria-label="上个月" onClick={() => shift(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-28 text-center text-sm font-medium">
            {cursor.year} 年 {cursor.month + 1} 月
          </span>
          <Button size="icon" variant="ghost" aria-label="下个月" onClick={() => shift(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <Button size="sm" variant="outline" onClick={gotoToday}>
          回到今天
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const count = byDay.get(cell.key)?.length ?? 0;
            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelected(cell.key)}
                className={cn(
                  'flex aspect-square flex-col items-center justify-center rounded-md text-sm transition-colors',
                  cell.inMonth ? 'text-foreground' : 'text-muted-foreground/40',
                  cell.key === selected ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary',
                  cell.key === today && cell.key !== selected ? 'ring-1 ring-primary/60' : '',
                )}
              >
                <span>{cell.day}</span>
                {count > 0 ? (
                  <span
                    className={cn(
                      'mt-0.5 text-[10px]',
                      cell.key === selected ? 'text-primary-foreground/90' : 'text-primary',
                    )}
                  >
                    {count} 项
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {selected} · {dayActions.length} 项
        </h2>
        {dayActions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            这一天还没有安排。
          </p>
        ) : (
          <div className="space-y-1.5">
            {dayActions.map((action) => (
              <ActionCard key={action.id} action={action} sprints={sprints} attributes={attributes} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
