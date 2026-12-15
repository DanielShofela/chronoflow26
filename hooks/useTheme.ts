import { useEffect, useState } from 'react';
import { useLocalStorage } from './useLocalStorage';
import type { ThemeMode } from '../types';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useTheme() {
  const [storedMode, setStoredMode] = useLocalStorage<ThemeMode>('theme', 'light');
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());

  const themeMode: ThemeMode =
    storedMode === 'dark' || storedMode === 'light' || storedMode === 'system'
      ? storedMode
      : 'light';

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(media.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const theme: 'light' | 'dark' =
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#031B50' : '#FFFFFF');
    }
  }, [theme]);

  return {
    theme,
    themeMode,
    setTheme: setStoredMode,
    setThemeMode: setStoredMode,
  };
}