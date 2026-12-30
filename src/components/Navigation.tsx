import React from 'react';
import {
  BarChart3,
  CalendarRange,
  CheckSquare,
  Compass,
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

export const DesktopSidebar: React.FC<NavigationProps> = ({ route, onNavigate }) => {
  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)]/70 p-4 gap-1 sticky top-14 h-[calc(100vh-3.5rem)]">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = route === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
              active
                ? 'bg-[var(--accent-soft)] text-[var(--fg)]'
                : 'text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--accent)]' : ''}`} />
            <span>{item.label === 'Plan' ? 'Planning' : item.label === 'Stats' ? 'Statistics' : item.label}</span>
          </button>
        );
      })}
      <div className="mt-auto pt-4 border-t border-[var(--border)] px-3 text-xs text-[var(--muted)] leading-relaxed">
        Double-tap the <span className="text-[var(--fg)] font-medium">LEVEL UP</span> title anytime to return to Home.
      </div>
    </aside>
  );
};

export const MobileBottomNav: React.FC<NavigationProps> = ({ route, onNavigate }) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md"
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
              className={`flex flex-col items-center justify-center min-h-[44px] min-w-0 rounded-lg transition-colors cursor-pointer ${
                active ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Icon className="w-[19px] h-[19px] shrink-0" />
              <span className="text-[9.5px] font-medium mt-0.5 whitespace-nowrap leading-none tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
