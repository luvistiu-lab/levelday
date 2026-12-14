import { scheduleViewRegistry } from './viewRegistry';
import { TodayView } from './TodayView';
import { MonthView } from './MonthView';

/** Registers the built-in MVP views exactly once (idempotent). */
export function registerBuiltinViews(): void {
  if (!scheduleViewRegistry.get('today')) {
    scheduleViewRegistry.register({ id: 'today', title: '今日', order: 1, component: TodayView });
  }
  if (!scheduleViewRegistry.get('month')) {
    scheduleViewRegistry.register({ id: 'month', title: '月历', order: 2, component: MonthView });
  }
}
