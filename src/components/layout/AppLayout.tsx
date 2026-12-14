// src/components/layout/AppLayout.tsx
import { NavLink, Outlet } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { cn } from '@/utils/cn';
import { NAV_ITEMS } from './navItems';

export function AppLayout() {
  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <div className="flex min-h-0 flex-1">
        {/* 桌面端左侧导航 */}
        <aside className="hidden w-56 shrink-0 border-r border-border bg-card md:flex md:flex-col">
          <div className="flex h-14 items-center px-5 text-lg font-semibold tracking-tight">LevelDay</div>
          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )
                }
              >
                <item.icon className="size-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* 主内容区 */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
            <span className="text-sm font-medium text-muted-foreground">LevelDay</span>
            <ThemeToggle />
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6">
            <Outlet />
          </main>
        </div>
      </div>

      {/* 移动端底部导航 */}
      <nav className="fixed inset-x-0 bottom-0 z-20 flex h-16 items-stretch justify-around border-t border-border bg-card md:hidden">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-colors',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            <item.icon className="size-5" />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
