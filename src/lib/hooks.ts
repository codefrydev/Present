'use client';

import { useSyncExternalStore } from 'react';
import type { Editor } from '@/editor/editor';

/** Re-renders whenever the editor's document, selection or tool changes. */
export function useEditorVersion(ed: Editor): number {
  return useSyncExternalStore(ed.subscribe, () => ed.version, () => 0);
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (fn) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', fn);
      return () => m.removeEventListener('change', fn);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
