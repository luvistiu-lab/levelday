import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useGoalsData } from '@/features/goals/useGoalsData';
import { registerBuiltinViews } from './registerViews';
import { scheduleViewRegistry } from './viewRegistry';

registerBuiltinViews();

export function SchedulePage() {
  const data = useGoalsData();
  const views = scheduleViewRegistry.list();
  const [activeId, setActiveId] = useState<string>(() => views[0]?.id ?? '');

  if (!data) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  const current = views.find((v) => v.id === activeId) ?? views[0];
  const ActiveView = current?.component;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">日程</h1>
        <p className="text-sm text-muted-foreground">插件化视图：今日专注当下，月历纵览全局，行动实时同步。</p>
      </header>

      <div role="tablist" aria-label="日程视图" className="flex gap-2">
        {views.map((view) => (
          <Button
            key={view.id}
            role="tab"
            aria-selected={view.id === activeId}
            variant={view.id === activeId ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveId(view.id)}
          >
            {view.title}
          </Button>
        ))}
      </div>

      {ActiveView ? (
        <ActiveView
          actions={data.actions}
          sprints={data.sprints}
          milestones={data.milestones}
          attributes={data.attributes}
        />
      ) : (
        <p className="text-sm text-muted-foreground">没有可用的日程视图。</p>
      )}
    </div>
  );
}
