import React, { createContext, useContext, useEffect, useState } from 'react';
import { ThemePreference } from '../types/app';

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  setPreference: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'auto',
  resolved: 'light',
  setPreference: () => {},
});

const STORAGE_KEY = 'shapelift_theme_pref';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch {
      // Ignore
    }
    return 'auto';
  });

  const [resolved, setResolved] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const computeResolved = (): 'light' | 'dark' => {
      if (preference === 'light') return 'light';
      if (preference === 'dark') return 'dark';
      const hour = new Date().getHours();
      const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      return systemDark || hour >= 20 || hour < 6 ? 'dark' : 'light';
    };

    const apply = () => {
      const next = computeResolved();
      setResolved(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', next === 'dark' ? '#061810' : '#07452C');
      }
    };

    apply();
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [preference]);

  const setPreference = (pref: ThemePreference) => {
    setPreferenceState(pref);
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // Ignore
    }
  };

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  return useContext(ThemeContext);
}
