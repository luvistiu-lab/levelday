import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { ThemeProvider } from './components/theme/ThemeProvider';
import { ConsolePage } from './features/console/ConsolePage';
import { GoalsPage } from './features/goals/GoalsPage';
import { GoalDetailPage } from './features/goals/GoalDetailPage';
import { SchedulePage } from './features/schedule/SchedulePage';
import { FlowPage } from './features/flow/FlowPage';
import { GrowthPage } from './features/growth/GrowthPage';
import { CoachPage } from './features/coach/CoachPage';
import { SettingsPage } from './features/settings/SettingsPage';

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <HashRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<ConsolePage />} />
              <Route path="goals" element={<GoalsPage />} />
              <Route path="goals/:id" element={<GoalDetailPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="flow" element={<FlowPage />} />
              <Route path="growth" element={<GrowthPage />} />
              <Route path="coach" element={<CoachPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
        <Toaster richColors position="top-center" />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
