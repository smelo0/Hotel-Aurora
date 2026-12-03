import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const THEME_STORAGE_KEY = 'hotel_interface_theme';

function updateThemeColor(isDark: boolean) {
  const themeColor = document.querySelector('meta[name="theme-color"]');
  themeColor?.setAttribute('content', isDark ? '#101819' : '#f3f6f7');
}

export const ThemeToggle: React.FC = () => {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY || (event.newValue !== 'dark' && event.newValue !== 'light')) {
        return;
      }

      const nextIsDark = event.newValue === 'dark';
      document.documentElement.classList.toggle('dark', nextIsDark);
      document.documentElement.classList.toggle('light', !nextIsDark);
      updateThemeColor(nextIsDark);
      setIsDark(nextIsDark);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const toggleTheme = () => {
    const nextIsDark = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', nextIsDark);
    document.documentElement.classList.toggle('light', !nextIsDark);
    updateThemeColor(nextIsDark);
    setIsDark(nextIsDark);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextIsDark ? 'dark' : 'light');
    } catch (error) {
      console.warn('No se pudo guardar la preferencia visual.', error);
    }
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="ui-theme-toggle flex h-8 w-8 items-center justify-center border border-slate-200 bg-white text-[#2C5E5E] transition-colors hover:bg-slate-50"
      aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      aria-pressed={isDark}
      title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
    >
      {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
};
