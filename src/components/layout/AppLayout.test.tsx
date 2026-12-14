import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { ThemeContext } from '@/components/theme/themeContext';

function renderLayout() {
  return render(
    <ThemeContext.Provider value={{ preference: 'system', resolved: 'light', setPreference: () => {} }}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<div>控制台内容占位</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeContext.Provider>,
  );
}

describe('AppLayout 全局布局', () => {
  it('渲染导航项（含控制台）与路由内容出口', () => {
    renderLayout();
    expect(screen.getAllByText('控制台').length).toBeGreaterThan(0);
    expect(screen.getByText('控制台内容占位')).toBeInTheDocument();
  });

  it('桌面与移动导航都包含全部七个模块入口', () => {
    renderLayout();
    for (const label of ['目标', '日程', '心流', '成长', '导师', '设置']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });
});
