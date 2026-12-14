import { useState, type ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { Action } from '@/domain/types';
import { daysUntil, percent } from './selectors';

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = percent(value);
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-secondary', className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

const PRIORITY_META: Record<Action['priority'], { label: string; className: string }> = {
  low: { label: '低', className: 'bg-secondary text-muted-foreground' },
  medium: { label: '中', className: 'bg-primary/10 text-primary' },
  high: { label: '高', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  urgent: { label: '紧急', className: 'bg-destructive/15 text-destructive' },
};

export function PriorityBadge({ priority }: { priority: Action['priority'] }) {
  const meta = PRIORITY_META[priority];
  return <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', meta.className)}>{meta.label}</span>;
}

export function DueLabel({ dueDate, className }: { dueDate: string | null; className?: string }) {
  const days = daysUntil(dueDate);
  if (days === null) return <span className={cn('text-xs text-muted-foreground', className)}>无截止</span>;
  const text = days === 0 ? '今天到期' : days < 0 ? `已逾期 ${-days} 天` : `还剩 ${days} 天`;
  return (
    <span className={cn('text-xs', days < 0 ? 'text-destructive' : 'text-muted-foreground', className)}>{text}</span>
  );
}

export function ConfirmButton({
  label,
  children,
  title,
  description,
  confirmLabel = '确认删除',
  onConfirm,
}: {
  label?: string;
  children?: ReactNode;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10">
          {children ?? label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="mt-5 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost">取消</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              Promise.resolve(onConfirm())
                .then(() => setOpen(false))
                .finally(() => setBusy(false));
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
