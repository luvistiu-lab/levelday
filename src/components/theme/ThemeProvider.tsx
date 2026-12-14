// src/components/theme/ThemeProvider.tsx
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { readSettings, settingsRepository } from '@/db/repositories/settingsRepository';
import type { ThemePreference } from '@/domain/types';
import { ThemeContext } from './themeContext';
import { applyThemeClass, resolveTheme } from './theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const settings = useLiveQuery(() => readSettings(), []);
  const preference: ThemePreference = settings?.theme ?? 'system';
  const [prefersDark, setPrefersDark] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setPrefersDark(mq.matches);
    const handler = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolved = resolveTheme(preference, prefersDark);

  useEffect(() => {
    applyThemeClass(resolved);
  }, [resolved]);

  const setPreference = useCallback((next: ThemePreference) => {
    void settingsRepository.update({ theme: next });
  }, []);

  const value = useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
