import { Link } from 'react-router-dom';
import { ChevronRight, Target } from 'lucide-react';
import { buildBoard, percent } from './selectors';
import { useGoalsData } from './useGoalsData';
import { MilestoneDialog } from './GoalDialogs';
import { DueLabel, ProgressBar } from './parts';

export function GoalsPage() {
  const data = useGoalsData();

  if (!data) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  const board = buildBoard(data.milestones, data.sprints, data.actions);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">目标</h1>
          <p className="text-sm text-muted-foreground">里程碑 → 冲刺 → 行动，逐层拆解，稳步推进。</p>
        </div>
        <MilestoneDialog />
      </header>

      {board.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
          <Target className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">还没有里程碑。先设定一个你想达成的目标吧。</p>
          <MilestoneDialog />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {board.map(({ milestone, progress, sprints }) => (
            <Link
              key={milestone.id}
              to={`/goals/${milestone.id}`}
              className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: milestone.color }} />
                  <div>
                    <h2 className="font-medium leading-snug">{milestone.title}</h2>
                    {milestone.description ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{milestone.description}</p>
                    ) : null}
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {progress.done}/{progress.total} 个冲刺完成
                  </span>
                  <span className="font-medium text-foreground">{percent(progress.ratio)}%</span>
                </div>
                <ProgressBar value={progress.ratio} />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <DueLabel dueDate={milestone.dueDate} />
                <span>{sprints.length} 个冲刺</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
