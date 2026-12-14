// src/components/layout/navItems.ts
import {
  CalendarDays,
  LayoutDashboard,
  Settings,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { label: '控制台', path: '/', icon: LayoutDashboard },
  { label: '目标', path: '/goals', icon: Target },
  { label: '日程', path: '/schedule', icon: CalendarDays },
  { label: '心流', path: '/flow', icon: Timer },
  { label: '成长', path: '/growth', icon: TrendingUp },
  { label: '导师', path: '/coach', icon: Sparkles },
  { label: '设置', path: '/settings', icon: Settings },
];
