import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { MILESTONE_COLORS } from '@/domain/factories';
import type { Action, Attribute } from '@/domain/types';
import { actionRepository } from '@/db/repositories/actionRepository';
import { milestoneRepository, sprintRepository } from '@/db/repositories/goalRepository';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/form-fields';

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function MilestoneDialog({ trigger }: { trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [color, setColor] = useState<string>(MILESTONE_COLORS[0]!);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await milestoneRepository.create({
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate || null,
        color,
      });
      toast.success('里程碑已创建');
      setOpen(false);
      setTitle('');
      setDescription('');
      setDueDate('');
      setColor(MILESTONE_COLORS[0]!);
    } catch (error) {
      toast.error(errorText(error, '创建失败'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? <Button>新建里程碑</Button>}</DialogTrigger>
      <DialogContent>
        <DialogTitle>新建里程碑</DialogTitle>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="标题">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：考研上岸" autoFocus />
          </Field>
          <Field label="描述">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </Field>
          <Field label="截止日期">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="主题色">
            <div className="flex gap-2">
              {MILESTONE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`主题色 ${c}`}
                  onClick={() => setColor(c)}
                  className={cn('size-7 rounded-full border-2', color === c ? 'border-foreground' : 'border-transparent')}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose asChild>
              <Button variant="ghost">取消</Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy ? '保存中…' : '创建'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SprintDialog({ milestoneId, trigger }: { milestoneId: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await sprintRepository.create({ title: title.trim(), milestoneId, dueDate: dueDate || null });
      toast.success('冲刺已创建');
      setOpen(false);
      setTitle('');
      setDueDate('');
    } catch (error) {
      toast.error(errorText(error, '创建失败'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="outline">
            新建冲刺
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>新建冲刺</DialogTitle>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="标题">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：第一轮复习" autoFocus />
          </Field>
          <Field label="截止日期">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose asChild>
              <Button variant="ghost">取消</Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy ? '保存中…' : '创建'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ActionDialog({
  sprintId,
  attributes,
  trigger,
}: {
  sprintId: string;
  attributes: Attribute[];
  trigger?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Action['priority']>('medium');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [attributeId, setAttributeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const minutes = Number.parseInt(estimatedMinutes, 10);
      await actionRepository.create({
        title: title.trim(),
        sprintId,
        priority,
        estimatedMinutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
        attributeId: attributeId || null,
        dueDate: dueDate || null,
      });
      toast.success('行动已添加');
      setOpen(false);
      setTitle('');
      setPriority('medium');
      setEstimatedMinutes('');
      setAttributeId('');
      setDueDate('');
    } catch (error) {
      toast.error(errorText(error, '添加失败'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="ghost">
            添加行动
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>添加行动</DialogTitle>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Field label="标题">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：背诵 50 个单词" autoFocus />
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
              <Input
                type="number"
                min={1}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="可选"
              />
            </Field>
          </div>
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
          <Field label="截止日期">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose asChild>
              <Button variant="ghost">取消</Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !title.trim()}>
              {busy ? '保存中…' : '添加'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
