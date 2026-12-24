'use client';

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { IconButton } from './controls';

const EVENT = 'zui-theme';
const subscribe = (fn: () => void) => {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
};

export function useDark() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark', () => false);
}

export function ThemeToggle({ className }: { className?: string }) {
  const dark = useDark();
  return (
    <IconButton
      icon={dark ? Sun : Moon}
      label={dark ? 'Use light theme' : 'Use dark theme'}
      className={className}
      onClick={() => {
        if (dark) delete document.documentElement.dataset.theme;
        else document.documentElement.dataset.theme = 'dark';
        try {
          localStorage.setItem('zui-canvas:theme', dark ? 'light' : 'dark');
        } catch {
          // Private windows may refuse storage; the theme still applies to this page.
        }
        window.dispatchEvent(new Event(EVENT));
      }}
    />
  );
}
