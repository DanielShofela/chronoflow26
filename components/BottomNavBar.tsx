import React from 'react';
import { Home, ListChecks, BarChart3, Settings } from 'lucide-react';
import type { ViewType } from '../types';
import { cn } from '../utils';

interface BottomNavBarProps {
  currentView: ViewType;
  onNavigate: (view: ViewType) => void;
  statsEnabled?: boolean;
}

const navItems = [
  { view: 'main' as ViewType, label: 'Accueil', icon: Home },
  { view: 'activities' as ViewType, label: 'Activités', icon: ListChecks },
  { view: 'stats' as ViewType, label: 'Stats', icon: BarChart3 },
  { view: 'settings' as ViewType, label: 'Paramètres', icon: Settings },
];

export function BottomNavBar({ currentView, onNavigate, statsEnabled = true }: BottomNavBarProps) {
  const visibleItems = statsEnabled ? navItems : navItems.filter((item) => item.view !== 'stats');

  return (
    <nav
      aria-label="Navigation principale mobile"
      className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-lg border-t z-40 md:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="max-w-7xl mx-auto h-14 grid grid-cols-4 items-center">
        {visibleItems.map((item) => {
          const active = currentView === item.view || (item.view === 'settings' && currentView === 'faq');
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              className={cn(
                'min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors relative whitespace-nowrap px-1',
                active ? 'text-nav-active' : 'text-nav-inactive hover:text-foreground'
              )}
              aria-current={active ? 'page' : undefined}
            >
              {active && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-nav-active"
                  aria-hidden="true"
                />
              )}
              <item.icon className="w-5 h-5" />
              <span className="text-[11px] font-medium leading-none tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
