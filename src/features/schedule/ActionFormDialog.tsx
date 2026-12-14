import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { Action, Attribute, Sprint } from '@/domain/types';
import { actionRepository } from '@/db/repositories/actionRepository';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/form-fields';

/** Create/edit an 行动 from the 日程 module; 冲刺 & 能力维度 are optional (free association). */
export function ActionFormDialog({
  action,
  sprints,
  attributes,
  defaultDate,
  trigger,
}: {
  action?: Action;
  sprints: Sprint[];
  attributes: Attribute[];
  defaultDate?: string;
  trigger?: ReactNode;
}) {
  const editing = Boolean(action);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(action?.title ?? '');
  const [description, setDescription] = useState(action?.description ?? '');
  const [priority, setPriority] = useState<Action['priority']>(action?.priority ?? 'medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    action?.estimatedMinutes != null ? String(action.estimatedMinutes) : '',
  );
  const [sprintId, setSprintId] = useState(action?.sprintId ?? '');
  const [attributeId, setAttributeId] = useState(action?.attributeId ?? '');
  const [plannedDate, setPlannedDate] = useState(action?.plannedDate ?? defaultDate ?? '');
  const [dueDate, setDueDate] = useState(action?.dueDate ?? '');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const minutes = Number.parseInt(estimatedMinutes, 10);
      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        estimatedMinutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
        sprintId: sprintId || null,
        attributeId: attributeId || null,
        plannedDate: plannedDate || null,
        dueDate: dueDate || null,
      };
      if (action) {
        await actionRepository.update(action.id, payload);
        toast.success('行动已更新');
      } else {
        await actionRepository.create(payload);
        toast.success('行动已创建');
        setTitle('');
        setDescription('');
        setEstimatedMinutes('');
        setDueDate('');
      }
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant={editing ? 'ghost' : 'default'}>
            {editing ? '编辑' : '新建行动'}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{editing ? '编辑行动' : '新建行动'}</DialogTitle>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="标题">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：做一套真题" autoFocus />
          </Field>
          <Field label="描述">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="优先级">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Action['priority'])}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="low">低</option>
                <option value="medium">中</option>
                <option value="high">高</option>
                <option value="urgent">紧急</option>
              </select>
            </Field>
            <Field label="预计耗时(分钟)">
              <Input type="number" min={1} value={estimatedMinutes} onChange={(e) => setEstimatedMinutes(e.target.value)} placeholder="可选" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="关联冲刺">
              <select
                value={sprintId}
                onChange={(e) => setSprintId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">不关联</option>
                {sprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="能力维度">
              <select
                value={attributeId}
                onChange={(e) => setAttributeId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">不绑定</option>
                {attributes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="计划日期">
              <Input type="date" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} />
            </Field>
            <Field label="截止日期">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose asChild>
              <Button variant="ghost">取消</Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy ? '保存中…' : editing ? '保存' : '创建'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
