import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'winter-mode';
const WINTER_EVENT = 'winter-mode-changed';

export function isWinterSeason(date: Date = new Date()): boolean {
  const month = date.getMonth();
  return month === 11 || month === 0;
}

export function readWinterPreference(): boolean {
  if (typeof window === 'undefined') return isWinterSeason();
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'on') return true;
    if (stored === 'off') return false;
  } catch {
    // ignore storage access errors
  }
  return isWinterSeason();
}

export function writeWinterPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore storage access errors
  }
  window.dispatchEvent(new CustomEvent<boolean>(WINTER_EVENT, { detail: enabled }));
}

export function useWinterTheme(): [boolean, () => void] {
  const [enabled, setEnabled] = useState<boolean>(() => readWinterPreference());

  useEffect(() => {
    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      setEnabled(typeof custom.detail === 'boolean' ? custom.detail : readWinterPreference());
    };

    window.addEventListener(WINTER_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(WINTER_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      writeWinterPreference(next);
      return next;
    });
  }, []);

  return [enabled, toggle];
}
