import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/utils/cn';
import { todayString } from '@/utils/date';
import { ACHIEVEMENTS, effectiveStreak, levelFromExp } from '@/domain/gamification';
import { settingsRepository } from '@/db/repositories/settingsRepository';
import { attributeRepository, achievementRepository } from '@/db/repositories';
import { useGoalsData } from '@/features/goals/useGoalsData';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/form-fields';
import { RadarChart } from './RadarChart';

type PanelMode = 'radar' | 'bars';

export function GrowthPage() {
  const settings = useLiveQuery(() => settingsRepository.read(), []);
  const data = useGoalsData();
  const achievements = useLiveQuery(() => achievementRepository.list(), []);
  const [mode, setMode] = useState<PanelMode>('radar');
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');

  const today = todayString();
  const attributes = data?.attributes ?? [];
  const level = levelFromExp(settings?.profile.totalExp ?? 0);
  const streak = settings ? effectiveStreak(settings.profile.streak, today) : 0;
  const bestStreak = settings?.profile.streak.best ?? 0;
  const unlocked = new Set((achievements ?? []).map((a) => a.badgeId));

  async function addAttribute() {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await attributeRepository.create({ name: trimmed });
      setName('');
      setAddOpen(false);
      toast.success('已添加能力维度');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '添加失败');
    }
  }

  async function removeAttribute(id: string) {
    try {
      await attributeRepository.remove(id);
      toast.info('已删除维度（关联行动已解绑，经验保留）');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '删除失败');
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">成长</h1>
          <p className="text-sm text-muted-foreground">多维能力、连击与成就徽章</p>
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-0.5 text-xs">
          {(['radar', 'bars'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                'rounded-md px-2 py-1',
                mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              {m === 'radar' ? '雷达图' : '属性条'}
            </button>
          ))}
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="等级" value={`Lv.${level.level}`} hint={`${level.currentExp} / ${level.nextLevelExp} EXP`} />
        <StatCard label="总经验" value={`${level.totalExp}`} hint="累计获得" />
        <StatCard label="连击" value={`${streak} 天`} hint={`最佳 ${bestStreak} 天`} />
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">能力维度</h2>
          <Dialog open={addOpen} onOpenChange={setAddOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="size-4" /> 新增维度
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle>新增能力维度</DialogTitle>
              <DialogDescription>自定义你想要追踪的能力，例如「写作」「外语」。</DialogDescription>
              <div className="mt-4 space-y-3">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="维度名称" />
                <div className="flex justify-end gap-2">
                  <DialogClose asChild>
                    <Button variant="ghost">取消</Button>
                  </DialogClose>
                  <Button onClick={() => void addAttribute()}>添加</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {attributes.length === 0 ? (
          <p className="text-sm text-muted-foreground">还没有能力维度，先创建一个。</p>
        ) : mode === 'radar' ? (
          <RadarChart items={attributes.map((a) => ({ label: a.name, value: a.exp }))} />
        ) : (
          <div className="space-y-3">
            {attributes.map((a) => {
              const attrLevel = levelFromExp(a.exp);
              const max = Math.max(1, ...attributes.map((x) => x.exp));
              return (
                <div key={a.id} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5">
                      <span>{a.icon}</span>
                      {a.name}
                      <span className="text-xs text-muted-foreground">Lv.{attrLevel.level}</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {a.exp} EXP
                      <button type="button" onClick={() => void removeAttribute(a.id)} aria-label="删除维度">
                        <Trash2 className="size-3.5 hover:text-destructive" />
                      </button>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(a.exp / max) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-4 text-base font-semibold">成就徽章</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {ACHIEVEMENTS.map((badge) => {
            const got = unlocked.has(badge.id);
            return (
              <div
                key={badge.id}
                className={cn(
                  'flex flex-col items-center rounded-xl border p-3 text-center transition-colors',
                  got ? 'border-primary bg-primary/5' : 'border-border opacity-50',
                )}
                title={badge.description}
              >
                <span className="text-2xl">{badge.icon}</span>
                <span className="mt-1 text-xs font-medium">{badge.name}</span>
                <span className="mt-0.5 text-[10px] text-muted-foreground">{badge.description}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
