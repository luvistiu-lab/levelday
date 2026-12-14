import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { ArrowLeft, Check, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { milestoneProgress, sprintProgress } from '@/domain/progress';
import type { Action, Attribute, LinkItem, ReviewEntry, Sprint } from '@/domain/types';
import { actionRepository } from '@/db/repositories/actionRepository';
import {
  addGoalLink,
  addGoalReview,
  milestoneRepository,
  removeGoalLink,
  removeGoalReview,
  sprintRepository,
  updateGoalNotes,
} from '@/db/repositories/goalRepository';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/form-fields';
import { ConfirmButton, DueLabel, PriorityBadge, ProgressBar } from './parts';
import { ActionDialog, SprintDialog } from './GoalDialogs';
import { daysUntil, percent } from './selectors';
import { useGoalsData } from './useGoalsData';

export function GoalDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const data = useGoalsData();

  if (!data) return <p className="text-sm text-muted-foreground">加载中…</p>;

  const milestone = data.milestones.find((m) => m.id === id);
  if (!milestone) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">未找到该里程碑，可能已被删除。</p>
        <Link to="/goals" className="text-sm text-primary underline">
          返回目标列表
        </Link>
      </div>
    );
  }

  const liveMilestone = milestone;
  const sprints = data.sprints.filter((s) => s.milestoneId === liveMilestone.id);
  const progress = milestoneProgress(liveMilestone.id, data.sprints, data.actions);
  const days = daysUntil(liveMilestone.dueDate);

  async function handleDelete() {
    await milestoneRepository.remove(liveMilestone.id);
    toast.success('里程碑已删除（含其下冲刺）');
    navigate('/goals');
  }

  return (
    <div className="space-y-5">
      <Link to="/goals" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 返回目标
      </Link>

      <header className="space-y-3 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-1.5 size-3 rounded-full" style={{ backgroundColor: liveMilestone.color }} />
            <div>
              <h1 className="text-2xl font-semibold">{liveMilestone.title}</h1>
              {liveMilestone.description ? (
                <p className="mt-1 text-sm text-muted-foreground">{liveMilestone.description}</p>
              ) : null}
            </div>
          </div>
          <ConfirmButton
            label="删除里程碑"
            title="删除里程碑？"
            description="将同时软删除其下所有冲刺（行动会保留为独立行动）。此操作不可撤销。"
            onConfirm={handleDelete}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              整体进度 · {progress.done}/{progress.total} 个冲刺完成
            </span>
            <span className="font-medium">{percent(progress.ratio)}%</span>
          </div>
          <ProgressBar value={progress.ratio} />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <DueLabel dueDate={liveMilestone.dueDate} />
          {days !== null ? <span>· 截止 {liveMilestone.dueDate}</span> : null}
          <span>· {sprints.length} 个冲刺</span>
        </div>
      </header>

      <NotesEditor milestoneId={liveMilestone.id} initial={liveMilestone.notes} />
      <LinksSection milestoneId={liveMilestone.id} links={liveMilestone.links} />
      <ReviewsSection milestoneId={liveMilestone.id} reviews={liveMilestone.reviews} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">冲刺</h2>
          <SprintDialog milestoneId={liveMilestone.id} />
        </div>
        {sprints.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            还没有冲刺，先把里程碑拆成几个冲刺吧。
          </p>
        ) : (
          <div className="space-y-3">
            {sprints.map((sprint) => (
              <SprintBlock
                key={sprint.id}
                sprint={sprint}
                actions={data.actions.filter((a) => a.sprintId === sprint.id)}
                attributes={data.attributes}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function NotesEditor({ milestoneId, initial }: { milestoneId: string; initial: string }) {
  const [value, setValue] = useState(initial);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setValue(initial);
  }, [initial, editing]);

  async function save() {
    await updateGoalNotes('milestone', milestoneId, value);
    toast.success('备注已保存');
    setEditing(false);
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">备注（支持 Markdown）</h2>
        {editing ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setValue(initial);
                setEditing(false);
              }}
            >
              取消
            </Button>
            <Button size="sm" onClick={save}>
              保存
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            编辑
          </Button>
        )}
      </div>
      {editing ? (
        <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={6} placeholder="# 支持 Markdown 标题、列表、链接…" />
      ) : value.trim() ? (
        <div className="max-w-none space-y-2 text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal">
          <ReactMarkdown>{value}</ReactMarkdown>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">暂无备注。</p>
      )}
    </section>
  );
}

function LinksSection({ milestoneId, links }: { milestoneId: string; links: LinkItem[] }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');

  async function add() {
    if (!title.trim() || !url.trim()) return;
    await addGoalLink('milestone', milestoneId, { title: title.trim(), url: url.trim() });
    setTitle('');
    setUrl('');
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold">相关链接</h2>
      <ul className="space-y-1.5">
        {links.map((link) => (
          <li key={link.id} className="flex items-center gap-2 text-sm">
            <a href={link.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-primary underline">
              {link.title}
            </a>
            <button
              type="button"
              aria-label="删除链接"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => void removeGoalLink('milestone', milestoneId, link.id)}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
        {links.length === 0 ? <li className="text-sm text-muted-foreground">暂无链接。</li> : null}
      </ul>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="名称" className="sm:flex-1" />
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="sm:flex-[2]" />
        <Button size="sm" variant="outline" onClick={add} disabled={!title.trim() || !url.trim()}>
          添加
        </Button>
      </div>
    </section>
  );
}

function ReviewsSection({ milestoneId, reviews }: { milestoneId: string; reviews: ReviewEntry[] }) {
  const [content, setContent] = useState('');

  async function add() {
    if (!content.trim()) return;
    await addGoalReview('milestone', milestoneId, content.trim());
    setContent('');
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold">回顾记录</h2>
      <div className="space-y-2">
        {reviews.map((review) => (
          <div key={review.id} className="flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-sm">
            <p className="flex-1 whitespace-pre-wrap">{review.content}</p>
            <button
              type="button"
              aria-label="删除回顾"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => void removeGoalReview('milestone', milestoneId, review.id)}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {reviews.length === 0 ? <p className="text-sm text-muted-foreground">暂无回顾记录。</p> : null}
      </div>
      <div className="mt-3 space-y-2">
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={2} placeholder="记录一次进展或反思…" />
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={add} disabled={!content.trim()}>
            添加回顾
          </Button>
        </div>
      </div>
    </section>
  );
}

function SprintBlock({ sprint, actions, attributes }: { sprint: Sprint; actions: Action[]; attributes: Attribute[] }) {
  const progress = sprintProgress(sprint.id, actions);
  const sorted = [...actions].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));

  async function handleDelete() {
    await sprintRepository.remove(sprint.id);
    toast.success('冲刺已删除，行动已保留');
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-medium">{sprint.title}</h3>
          <div className="mt-0.5 flex items-center gap-2">
            <DueLabel dueDate={sprint.dueDate} />
            <span className="text-xs text-muted-foreground">
              · {progress.done}/{progress.total} 完成
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ActionDialog sprintId={sprint.id} attributes={attributes} />
          <ConfirmButton
            label="删除"
            title="删除冲刺？"
            description="冲刺会被软删除，其下行动将保留为独立行动。"
            onConfirm={handleDelete}
          />
        </div>
      </div>

      <ProgressBar value={progress.ratio} />

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无行动。</p>
      ) : (
        <div className="space-y-1.5">
          {sorted.map((action) => (
            <ActionRow key={action.id} action={action} />
          ))}
        </div>
      )}
    </div>
  );
}

function ActionRow({ action }: { action: Action }) {
  const [busy, setBusy] = useState(false);
  const done = action.status === 'done';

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

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-2">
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
      <span className={cn('flex-1 text-sm', done && 'text-muted-foreground line-through')}>{action.title}</span>
      <PriorityBadge priority={action.priority} />
      {action.estimatedMinutes ? <span className="text-xs text-muted-foreground">{action.estimatedMinutes}min</span> : null}
      <button
        type="button"
        aria-label="删除行动"
        className="text-muted-foreground hover:text-destructive"
        onClick={() => void actionRepository.remove(action.id).then(() => toast.success('行动已删除'))}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
