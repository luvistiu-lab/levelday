// src/components/theme/theme.ts
// 主题解析与 DOM 应用（纯逻辑，便于单测）。
import type { ThemePreference } from '@/domain/types';

export type ResolvedTheme = 'light' | 'dark';

/** 依据偏好与系统外观解析出实际生效的主题 */
export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return prefersDark ? 'dark' : 'light';
  return preference;
}

/** 将解析后的主题应用到根元素（切换 dark 类与 data-theme 标记） */
export function applyThemeClass(theme: ResolvedTheme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
}
