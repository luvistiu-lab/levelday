import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { DEFAULT_INTERRUPTION_TAGS } from '@/domain/factories';
import type { FlowMode, FocusSessionStatus } from '@/domain/types';
import { settingsRepository } from '@/db/repositories/settingsRepository';
import { focusSessionRepository } from '@/db/repositories';
import { useGoalsData } from '@/features/goals/useGoalsData';
import { createPlatformService, detectPlatform } from '@/platform/platformService';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/form-fields';
import { formatClock } from './format';
import { useFlowTimer } from './useFlowTimer';
import { playCompletionChime, WhiteNoise } from './whiteNoise';

const platform = createPlatformService(detectPlatform());

const NOISE_LABEL: Record<string, string> = { white: '白噪音', rain: '雨声', brown: '棕噪音' };

export function FlowPage() {
  const settings = useLiveQuery(() => settingsRepository.read(), []);
  const data = useGoalsData();

  const focusMinutes = settings?.flow.focusMinutes ?? 25;
  const breakMinutes = settings?.flow.breakMinutes ?? 5;
  const noiseType = settings?.flow.noiseType ?? 'rain';
  const noiseVolume = settings?.flow.noiseVolume ?? 0.4;
  const soundEnabled = settings?.flow.soundEnabled ?? true;
  const notificationsEnabled = settings?.flow.notificationsEnabled ?? true;

  const [mode, setMode] = useState<FlowMode>('countdown');
  const [actionId, setActionId] = useState('');
  const [noiseOn, setNoiseOn] = useState(false);
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const timer = useFlowTimer(mode, focusMinutes, breakMinutes, actionId || null);
  const noiseRef = useRef<WhiteNoise | null>(null);
  const autoDone = useRef(false);

  const running = timer.state.status === 'running';
  const paused = timer.state.status === 'paused';
  const active = running || paused;
  const boundAction = data?.actions.find((a) => a.id === actionId);
  const displayMs = timer.remaining !== null ? timer.remaining : timer.elapsed;

  useEffect(() => {
    return () => noiseRef.current?.dispose();
  }, []);

  function stopNoise() {
    noiseRef.current?.stop();
    setNoiseOn(false);
  }

  function toggleNoise() {
    if (!noiseRef.current) noiseRef.current = new WhiteNoise();
    if (noiseOn) {
      noiseRef.current.stop();
      setNoiseOn(false);
    } else {
      noiseRef.current.start(noiseType, noiseVolume);
      setNoiseOn(true);
    }
  }

  async function finishSession(status: FocusSessionStatus, interruptionTags: string[] = [], interruptionNote = '') {
    const endedAt = Date.now();
    const startedAt = timer.state.phaseStartedAt ?? endedAt;
    const elapsedSeconds = timer.focusSeconds;
    const plannedSeconds = mode === 'countdown' ? Math.round(focusMinutes * 60) : null;
    try {
      const result = await focusSessionRepository.finish({
        mode,
        actionId: actionId || null,
        startedAt,
        endedAt,
        plannedSeconds,
        elapsedSeconds,
        status,
        interruptionTags,
        interruptionNote,
      });
      timer.reset();
      autoDone.current = false;
      stopNoise();
      setAbandonOpen(false);
      setTags([]);
      setNote('');

      if (status === 'completed') {
        if (soundEnabled) playCompletionChime();
        if (notificationsEnabled) {
          void platform
            .notify({ title: '心流完成', body: `本次专注 ${Math.round(elapsedSeconds / 60)} 分钟` })
            .catch(() => undefined);
        }
        if (result.delta > 0) {
          toast.success(`专注完成，+${result.delta} EXP`);
        } else {
          toast.info('已记录本次专注（不足 5 分钟，不计经验）');
        }
      } else {
        toast.info(`已记录中断${interruptionTags.length ? `：${interruptionTags.join('、')}` : ''}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '保存失败');
    }
  }

  // Auto-complete a countdown / stopwatch only when it has a target (countdown) reaches zero.
  useEffect(() => {
    if (timer.finished && timer.state.status === 'running' && !autoDone.current) {
      autoDone.current = true;
      void finishSession('completed');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.finished, timer.state.status]);

  function handleStart() {
    autoDone.current = false;
    timer.start();
  }

  function handleReset() {
    autoDone.current = false;
    timer.reset();
    stopNoise();
  }

  const presetTags = Array.from(
    new Set([...DEFAULT_INTERRUPTION_TAGS, ...(settings?.interruptionPhrases ?? [])]),
  );

  if (!settings) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <header>
        <h1 className="text-2xl font-semibold">心流</h1>
        <p className="text-sm text-muted-foreground">沉入当下。满 5 分钟才结算经验，中途放弃也会记录原因。</p>
      </header>

      <div className="space-y-5 rounded-2xl border border-border bg-card p-6 text-center">
        <div className="flex justify-center gap-2">
          {(['countdown', 'stopwatch'] as const).map((m) => (
            <Button
              key={m}
              size="sm"
              variant={mode === m ? 'default' : 'outline'}
              disabled={active}
              onClick={() => setMode(m)}
            >
              {m === 'countdown' ? '倒计时' : '正计时'}
            </Button>
          ))}
        </div>

        <div className="text-6xl font-semibold tabular-nums tracking-tight">{formatClock(displayMs)}</div>
        <p className="text-sm text-muted-foreground">
          {boundAction ? `专注：${boundAction.title}` : '未绑定行动（可直接专注）'}
        </p>

        <div className="flex items-center justify-center gap-2">
          {!running ? (
            <Button onClick={handleStart} disabled={timer.finished}>
              <Play className="size-4" /> {paused ? '继续' : '开始'}
            </Button>
          ) : (
            <Button variant="secondary" onClick={timer.pause}>
              <Pause className="size-4" /> 暂停
            </Button>
          )}
          <Button variant="ghost" onClick={handleReset} disabled={timer.state.status === 'idle'}>
            <RotateCcw className="size-4" /> 重置
          </Button>
          {active ? (
            <Button variant="outline" onClick={() => setAbandonOpen(true)}>
              放弃
            </Button>
          ) : null}
          {mode === 'stopwatch' && active ? (
            <Button variant="outline" onClick={() => void finishSession('completed')}>
              结束并结算
            </Button>
          ) : null}
        </div>

        <div className="flex items-center justify-center gap-3 border-t border-border pt-4">
          <Button size="sm" variant={noiseOn ? 'default' : 'outline'} onClick={toggleNoise}>
            {noiseOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            {noiseOn ? `关闭${NOISE_LABEL[noiseType] ?? '白噪音'}` : `开启${NOISE_LABEL[noiseType] ?? '白噪音'}`}
          </Button>
          <span className="text-xs text-muted-foreground">满 5 分钟有效</span>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <label className="text-sm font-medium">绑定行动</label>
        <select
          value={actionId}
          onChange={(e) => setActionId(e.target.value)}
          disabled={active}
          className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        >
          <option value="">不绑定</option>
          {(data?.actions ?? [])
            .filter((a) => a.status !== 'done')
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
        </select>
      </div>

      <Dialog open={abandonOpen} onOpenChange={setAbandonOpen}>
        <DialogContent>
          <DialogTitle>放弃这次专注？</DialogTitle>
          <DialogDescription>选择中断原因，帮助你以后识别干扰源。记录不计经验，但会保留。</DialogDescription>
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {presetTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs transition-colors',
                    tags.includes(tag)
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:border-primary',
                  )}
                >
                  {tag}
                </button>
              ))}
            </div>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="补充说明（可选，会沉淀为下次的预设短语）"
            />
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="ghost">继续专注</Button>
              </DialogClose>
              <Button
                variant="destructive"
                onClick={() => void finishSession('abandoned', tags, note.trim())}
              >
                确认放弃
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
