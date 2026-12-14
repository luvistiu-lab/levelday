import type { Action, Attribute, Sprint } from '@/domain/types';
import type { ScheduleViewProps } from './viewRegistry';
import { ActionCard } from './ActionCard';
import { ActionFormDialog } from './ActionFormDialog';
import { localDateKey } from './scheduleDate';

function Group({
  title,
  actions,
  sprints,
  attributes,
}: {
  title: string;
  actions: Action[];
  sprints: Sprint[];
  attributes: Attribute[];
}) {
  if (actions.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {title} · {actions.length}
      </h2>
      <div className="space-y-1.5">
        {actions.map((action) => (
          <ActionCard key={action.id} action={action} sprints={sprints} attributes={attributes} />
        ))}
      </div>
    </section>
  );
}

export function TodayView({ actions, sprints, attributes }: ScheduleViewProps) {
  const today = localDateKey();
  const live = actions.filter((a) => a.deletedAt === null);
  const active = live.filter((a) => a.status !== 'done');

  const overdue = active.filter((a) => a.dueDate !== null && a.dueDate < today);
  const overdueIds = new Set(overdue.map((a) => a.id));
  const todayList = active.filter(
    (a) => !overdueIds.has(a.id) && (a.plannedDate === today || a.dueDate === today),
  );
  const todayIds = new Set(todayList.map((a) => a.id));
  const inProgress = active.filter(
    (a) => a.status === 'in_progress' && !overdueIds.has(a.id) && !todayIds.has(a.id),
  );
  const doneToday = live.filter(
    (a) => a.status === 'done' && a.completedAt !== null && localDateKey(new Date(a.completedAt)) === today,
  );

  const isEmpty = live.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">今天 · {today}</p>
        <ActionFormDialog sprints={sprints} attributes={attributes} defaultDate={today} />
      </div>

      {isEmpty ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          今天还没有安排。新建一个行动，或从目标看板拆解下一步。
        </p>
      ) : (
        <div className="space-y-5">
          <Group title="已逾期" actions={overdue} sprints={sprints} attributes={attributes} />
          <Group title="今日待办" actions={todayList} sprints={sprints} attributes={attributes} />
          <Group title="进行中" actions={inProgress} sprints={sprints} attributes={attributes} />
          <Group title="今日已完成" actions={doneToday} sprints={sprints} attributes={attributes} />
          {overdue.length + todayList.length + inProgress.length + doneToday.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              今天没有到期或计划中的行动，享受空白的一天。
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
