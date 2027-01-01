import React from 'react';
import {
  AlarmClock,
  BarChart3,
  CalendarRange,
  CheckSquare,
  Compass,
  HeartPulse,
  ScanLine,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { MainRoute } from '../types/levelup';

interface NavigationProps {
  route: MainRoute;
  onNavigate: (route: MainRoute) => void;
}

const NAV_ITEMS: { id: MainRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Compass },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'planning', label: 'Plan', icon: CalendarRange },
  { id: 'discipline', label: 'Discipline', icon: ShieldCheck },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SIDEBAR_ITEMS: { id: MainRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Compass },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'planning', label: 'Planning', icon: CalendarRange },
  { id: 'discipline', label: 'Discipline', icon: ShieldCheck },
  { id: 'wellbeing', label: 'Wellbeing', icon: HeartPulse },
  { id: 'wakeup', label: 'Wake-Up Missions', icon: AlarmClock },
  { id: 'scans', label: 'Body & Scans', icon: ScanLine },
  { id: 'stats', label: 'Statistics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const DesktopSidebar: React.FC<NavigationProps> = React.memo(({ route, onNavigate }) => {
  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)]/75 p-3.5 gap-1 sticky top-14 h-[calc(100vh-3.5rem)]">
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = route === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[42px] border ${
              active
                ? 'bg-[var(--surface-2)] border-[var(--border-strong)] text-[var(--fg)]'
                : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]/55'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r bg-[var(--accent)]"
              />
            )}
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--accent-text)]' : ''}`} />
            <span>{item.label}</span>
          </button>
        );
      })}
      <div className="mt-auto pt-3.5 border-t border-[var(--border)] px-2 text-[11px] text-[var(--muted)] leading-relaxed">
        Double-tap <span className="font-display tracking-wider uppercase text-[var(--fg)] font-bold">LEVEL UP</span> anytime to return Home.
      </div>
    </aside>
  );
});
DesktopSidebar.displayName = 'DesktopSidebar';

export const MobileBottomNav: React.FC<NavigationProps> = React.memo(({ route, onNavigate }) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe border-t border-[var(--border)] bg-[var(--bg)]/96 backdrop-blur-sm"
    >
      <div className="h-16 grid grid-cols-6 items-center px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-label={item.id === 'discipline' ? 'Discipline' : item.id === 'planning' ? 'Planning' : item.id === 'stats' ? 'Statistics' : item.label}
              className={`relative flex flex-col items-center justify-center min-h-[44px] min-w-0 rounded-lg transition-[color,transform] duration-150 ease-out active:scale-95 cursor-pointer ${
                active ? 'text-[var(--accent-text)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-[2px] rounded-full bg-[var(--accent)]"
                />
              )}
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-1 whitespace-nowrap leading-none tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
MobileBottomNav.displayName = 'MobileBottomNav';
