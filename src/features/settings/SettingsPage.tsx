import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toast } from 'sonner';
import type { LLMPreset, LLMProtocol, ThemePreference } from '@/domain/types';
import { uuid } from '@/utils/id';
import { settingsRepository } from '@/db/repositories/settingsRepository';
import { snapshotService } from '@/db/snapshotService';
import { applyThemeClass, resolveTheme } from '@/components/theme/theme';
import { useTheme } from '@/components/theme/themeContext';
import { createPlatformService } from '@/platform/platformService';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/form-fields';

const PROTOCOLS: LLMProtocol[] = ['openai', 'gemini', 'anthropic'];

const EMPTY_PRESET: LLMPreset = { id: '', name: '', protocol: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'gpt-4o-mini' };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border p-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {description ? <p className="text-muted-foreground mt-1 text-xs">{description}</p> : null}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function SettingsPage() {
  const settings = useLiveQuery(() => settingsRepository.read(), []);
  const { setPreference } = useTheme();
  const platform = useMemo(() => createPlatformService(), []);

  const [draft, setDraft] = useState<LLMPreset | null>(null);
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!settings) return <div className="p-6 text-sm">加载设置…</div>;

  async function savePreset(preset: LLMPreset) {
    const normalized: LLMPreset = {
      ...preset,
      id: preset.id || uuid(),
      name: preset.name.trim() || '未命名模型',
    };
    await settingsRepository.update((current) => {
      const exists = current.llmPresets.some((p) => p.id === normalized.id);
      const llmPresets = exists
        ? current.llmPresets.map((p) => (p.id === normalized.id ? normalized : p))
        : [...current.llmPresets, normalized];
      const activePresetId = current.activePresetId ?? normalized.id;
      return { llmPresets, activePresetId };
    });
    setDraft(null);
    toast.success('模型预设已保存');
  }

  async function removePreset(id: string) {
    await settingsRepository.update((current) => {
      const llmPresets = current.llmPresets.filter((p) => p.id !== id);
      const activePresetId = current.activePresetId === id ? (llmPresets[0]?.id ?? null) : current.activePresetId;
      return { llmPresets, activePresetId };
    });
    toast.success('已删除预设');
  }

  async function handleExport() {
    try {
      setBusy(true);
      const json = await snapshotService.serialize({ includeSecrets });
      const stamp = new Date().toISOString().slice(0, 10);
      await platform.exportFile(`levelday-snapshot-${stamp}.json`, json, 'application/json');
      toast.success('快照已导出');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '导出失败');
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(mode: 'overwrite' | 'merge') {
    try {
      setBusy(true);
      const text = await platform.importFile('application/json');
      if (!text) return;
      const snapshot = snapshotService.parse(text);
      const result = await snapshotService.import(snapshot, mode);
      const total = Object.values(result.tables).reduce((sum, c) => sum + c.inserted + c.updated, 0);
      toast.success(`导入完成（${mode === 'overwrite' ? '全量覆盖' : '智能合并'}），写入 ${total} 条`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '导入失败');
    } finally {
      setBusy(false);
    }
  }

  const theme = settings.theme;
  const flow = settings.flow;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">设置</h1>

      <Section title="模型预设" description="配置 OpenAI / Gemini / Anthropic 兼容接口，导师功能使用当前激活的预设。">
        <div className="space-y-2">
          {settings.llmPresets.length === 0 ? (
            <p className="text-muted-foreground text-sm">还没有预设，先添加一个。</p>
          ) : null}
          {settings.llmPresets.map((preset) => (
            <label key={preset.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
              <input
                type="radio"
                name="activePreset"
                checked={settings.activePresetId === preset.id}
                onChange={() => void settingsRepository.update({ activePresetId: preset.id })}
              />
              <span className="flex-1">
                <span className="font-medium">{preset.name}</span>
                <span className="text-muted-foreground block text-xs">
                  {preset.protocol} · {preset.model} · {preset.apiKey ? '已配置 Key' : '缺少 Key'}
                </span>
              </span>
              <Button variant="outline" size="sm" onClick={() => setDraft({ ...preset })}>
                编辑
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void removePreset(preset.id)}>
                删除
              </Button>
            </label>
          ))}
          <Button variant="outline" size="sm" onClick={() => setDraft({ ...EMPTY_PRESET, id: '' })}>
            添加预设
          </Button>
        </div>

        {draft ? (
          <div className="space-y-2 rounded-md border p-3">
            <Field label="名称">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Field>
            <Field label="协议">
              <select
                className="border-input bg-background rounded-md border px-2 py-1 text-sm"
                value={draft.protocol}
                onChange={(e) => setDraft({ ...draft, protocol: e.target.value as LLMProtocol })}
              >
                {PROTOCOLS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Base URL">
              <Input value={draft.baseUrl} onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })} />
            </Field>
            <Field label="模型">
              <Input value={draft.model} onChange={(e) => setDraft({ ...draft, model: e.target.value })} />
            </Field>
            <Field label="API Key">
              <Input
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              />
            </Field>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void savePreset(draft)}>
                保存
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
                取消
              </Button>
            </div>
          </div>
        ) : null}
      </Section>

      <Section title="联网搜索" description="Tavily 检索；不填 Key 则导师只调用本地数据。">
        <Field label="Tavily API Key">
          <Input
            type="password"
            value={settings.search.apiKey}
            onChange={(e) => void settingsRepository.update({ search: { ...settings.search, apiKey: e.target.value } })}
          />
        </Field>
        <Field label="最大结果数">
          <Input
            type="number"
            min={1}
            max={10}
            value={settings.search.maxResults}
            onChange={(e) =>
              void settingsRepository.update({ search: { ...settings.search, maxResults: Number(e.target.value) || 5 } })
            }
          />
        </Field>
        <Field label="CORS 代理前缀" hint="Web 端跨域时使用；留空表示直连。">
          <Input
            value={settings.corsProxy}
            placeholder="https://proxy.example/?url={url}"
            onChange={(e) => void settingsRepository.update({ corsProxy: e.target.value })}
          />
        </Field>
      </Section>

      <Section title="外观主题">
        <Field label="主题偏好">
          <select
            className="border-input bg-background rounded-md border px-2 py-1 text-sm"
            value={theme}
            onChange={(e) => {
              const next = e.target.value as ThemePreference;
              setPreference(next);
              applyThemeClass(resolveTheme(next, false));
            }}
          >
            <option value="system">跟随系统</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </Field>
      </Section>

      <Section title="心流偏好">
        <div className="grid grid-cols-2 gap-3">
          <Field label="专注分钟">
            <Input
              type="number"
              min={1}
              value={flow.focusMinutes}
              onChange={(e) =>
                void settingsRepository.update({ flow: { ...flow, focusMinutes: Number(e.target.value) || 25 } })
              }
            />
          </Field>
          <Field label="休息分钟">
            <Input
              type="number"
              min={1}
              value={flow.breakMinutes}
              onChange={(e) =>
                void settingsRepository.update({ flow: { ...flow, breakMinutes: Number(e.target.value) || 5 } })
              }
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={flow.soundEnabled}
            onChange={(e) => void settingsRepository.update({ flow: { ...flow, soundEnabled: e.target.checked } })}
          />
          完成提示音
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={flow.notificationsEnabled}
            onChange={(e) => void settingsRepository.update({ flow: { ...flow, notificationsEnabled: e.target.checked } })}
          />
          桌面通知
        </label>
      </Section>

      <Section title="数据快照" description="导出为带版本号的 JSON；导入支持全量覆盖或按 ID 智能合并（后写胜出）。">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includeSecrets} onChange={(e) => setIncludeSecrets(e.target.checked)} />
          导出时包含 API Key（不勾选则自动剔除）
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => void handleExport()}>
            导出快照
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleImport('overwrite')}>
            导入（全量覆盖）
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleImport('merge')}>
            导入（智能合并）
          </Button>
        </div>
      </Section>
    </div>
  );
}
