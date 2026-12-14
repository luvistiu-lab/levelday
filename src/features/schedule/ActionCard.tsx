import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import type { Action, Attribute, Sprint } from '@/domain/types';
import { actionRepository } from '@/db/repositories/actionRepository';
import { ConfirmButton, DueLabel, PriorityBadge } from '@/features/goals/parts';
import { ActionFormDialog } from './ActionFormDialog';

export function ActionCard({
  action,
  sprints,
  attributes,
}: {
  action: Action;
  sprints: Sprint[];
  attributes: Attribute[];
}) {
  const [busy, setBusy] = useState(false);
  const done = action.status === 'done';
  const sprint = sprints.find((s) => s.id === action.sprintId);
  const attribute = attributes.find((a) => a.id === action.attributeId);

  async function toggle() {
    setBusy(true);
    try {
      await actionRepository.setStatus(action.id, done ? 'todo' : 'done');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    await actionRepository.remove(action.id);
    toast.success('行动已删除');
  }

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-label={done ? '标记为未完成' : '标记为完成'}
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
          done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 hover:border-primary',
        )}
      >
        {done ? <Check className="size-3.5" /> : null}
      </button>

      <div className="min-w-0 flex-1">
        <div className={cn('truncate text-sm', done && 'text-muted-foreground line-through')}>{action.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {sprint ? <span>· {sprint.title}</span> : null}
          {attribute ? (
            <span>
              · {attribute.icon} {attribute.name}
            </span>
          ) : null}
          {action.plannedDate ? <span>· 计划 {action.plannedDate}</span> : null}
          <DueLabel dueDate={action.dueDate} />
        </div>
      </div>

      <PriorityBadge priority={action.priority} />
      {action.estimatedMinutes ? <span className="text-xs text-muted-foreground">{action.estimatedMinutes}min</span> : null}
      <ActionFormDialog action={action} sprints={sprints} attributes={attributes} />
      <ConfirmButton
        title="删除行动？"
        description="行动会被软删除；已获得的经验值保留（无惩罚）。"
        onConfirm={remove}
      >
        <Trash2 className="size-4" />
      </ConfirmButton>
    </div>
  );
}
