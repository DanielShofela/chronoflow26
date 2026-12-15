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
      className="fixed bottom-0 left-0 right-0 h-16 bg-card/90 backdrop-blur-lg border-t z-40 md:hidden"
    >
      <div className="max-w-7xl mx-auto h-full flex items-center">
        {visibleItems.map((item) => {
          const active = currentView === item.view || (item.view === 'settings' && currentView === 'faq');
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              className={cn(
                'flex-1 min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors relative whitespace-nowrap',
                active ? 'text-nav-active' : 'text-nav-inactive hover:text-foreground'
              )}
              aria-current={active ? 'page' : undefined}
            >
              <item.icon className="w-[22px] h-[22px]" />
              <span className="text-[11px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
