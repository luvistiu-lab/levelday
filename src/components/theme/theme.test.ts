import { describe, expect, it } from 'vitest';
import { applyThemeClass, resolveTheme } from './theme';

describe('resolveTheme 主题解析', () => {
  it('system 跟随系统外观', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('手动 light / dark 覆盖系统外观', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('applyThemeClass', () => {
  it('切换根元素的 dark 类与 data-theme 标记', () => {
    const el = document.createElement('div');
    applyThemeClass('dark', el);
    expect(el.classList.contains('dark')).toBe(true);
    expect(el.dataset.theme).toBe('dark');

    applyThemeClass('light', el);
    expect(el.classList.contains('dark')).toBe(false);
    expect(el.dataset.theme).toBe('light');
  });
});
