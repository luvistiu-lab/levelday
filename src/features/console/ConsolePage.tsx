import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { todayString } from '@/utils/date';
import { effectiveStreak, levelFromExp } from '@/domain/gamification';
import { recommendNextAction } from '@/domain/recommendation';
import { settingsRepository } from '@/db/repositories/settingsRepository';
import { actionRepository } from '@/db/repositories/actionRepository';
import { useGoalsData } from '@/features/goals/useGoalsData';
import { Button } from '@/components/ui/button';
import { PriorityBadge } from '@/features/goals/parts';

export function ConsolePage() {
  const settings = useLiveQuery(() => settingsRepository.read(), []);
  const data = useGoalsData();
  const navigate = useNavigate();

  const today = todayString();
  const actions = data?.actions ?? [];
  const level = levelFromExp(settings?.profile.totalExp ?? 0);
  const streak = settings ? effectiveStreak(settings.profile.streak, today) : 0;
  const focusActions = actions.filter((a) => a.isFocus && a.status !== 'done');
  const recommended = recommendNextAction(actions, today);
  const focusCandidates = actions.filter((a) => !a.isFocus && a.status !== 'done');

  async function setFocus(id: string, isFocus: boolean) {
    try {
      await actionRepository.update(id, { isFocus });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    }
  }

  async function complete(id: string) {
    try {
      const result = await actionRepository.setStatus(id, 'done');
      toast.success(`已完成，+${result.action.awardedExp} EXP`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    }
  }

  if (!data || !settings) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">控制台</h1>
        <p className="text-sm text-muted-foreground">今天，只专注在最重要的那一件事上。</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">等级</p>
          <p className="mt-1 text-2xl font-semibold">Lv.{level.level}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${level.progress * 100}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">总经验</p>
          <p className="mt-1 text-2xl font-semibold">{level.totalExp}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">连击</p>
          <p className="mt-1 text-2xl font-semibold">{streak} 天</p>
        </div>
      </div>

      <section className="rounded-2xl border border-primary/40 bg-primary/5 p-5">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-primary">
          <Sparkles className="size-4" /> Next Action 推荐
        </div>
        {recommended ? (
          <>
            <p className="text-lg font-semibold">{recommended.action.title}</p>
            {recommended.reasons.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {recommended.reasons.map((reason) => (
                  <span key={reason} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                    {reason}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => navigate('/flow')}>
                <Target className="size-4" /> 一键进入心流
              </Button>
              <Button size="sm" variant="outline" onClick={() => void complete(recommended.action.id)}>
                标记完成
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">暂时没有待办行动，先去「日程」创建一个吧。</p>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">今日焦点</h2>
          {focusCandidates.length > 0 ? (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) void setFocus(e.target.value, true);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">+ 加入焦点</option>
              {focusCandidates.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {focusActions.length === 0 ? (
          <p className="text-sm text-muted-foreground">还没有设定今日焦点。选 1–3 件最重要的事。</p>
        ) : (
          <ul className="space-y-2">
            {focusActions.map((a) => (
              <li key={a.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                <input
                  type="checkbox"
                  checked={a.status === 'done'}
                  onChange={() => void complete(a.id)}
                  className="size-4 accent-primary"
                  aria-label="完成"
                />
                <span className="flex-1 text-sm">{a.title}</span>
                <PriorityBadge priority={a.priority} />
                <button type="button" onClick={() => void setFocus(a.id, false)} aria-label="移出焦点">
                  <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex items-center justify-between rounded-2xl border border-border bg-card p-5">
        <div>
          <p className="text-base font-semibold">需要拆解或复盘？</p>
          <p className="text-sm text-muted-foreground">让导师帮你把大目标拆成可执行的小行动。</p>
        </div>
        <Button variant="outline" onClick={() => navigate('/coach')}>
          召唤导师 <ArrowRight className="size-4" />
        </Button>
      </section>
    </div>
  );
}
