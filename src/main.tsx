import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { ensureSettings } from './db/repositories/settingsRepository';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element #root not found');

// 启动时确保单行设置存在（主题等偏好读取依赖它）
ensureSettings().catch(() => {
  /* 首次写入失败不应阻断页面渲染 */
});

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
