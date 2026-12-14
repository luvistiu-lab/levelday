// src/components/theme/ThemeToggle.tsx
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '@/domain/types';
import { useTheme } from './themeContext';

const ORDER: ThemePreference[] = ['system', 'light', 'dark'];
const LABELS: Record<ThemePreference, string> = { system: '跟随系统', light: '浅色', dark: '深色' };

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const next = ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length];
  const Icon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor;
  const label = LABELS[preference];

  return (
    <button
      type="button"
      onClick={() => setPreference(next)}
      className="flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      title={`当前：${label}（点击切换）`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}
