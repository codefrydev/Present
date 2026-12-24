import { cx } from '@/lib/cx';

export type Tone = 'plain' | 'solid' | 'quiet' | 'danger';

/** Shared by buttons and by links that look like buttons. */
export const buttonStyle = (tone: Tone = 'plain') =>
  cx(
    'inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-[14px] leading-none whitespace-nowrap select-none disabled:opacity-40',
    tone === 'plain' && 'border border-rule-2 bg-panel text-ink not-disabled:hover:border-ink',
    tone === 'solid' && 'border border-ink bg-ink text-paper not-disabled:hover:border-ink-2 not-disabled:hover:bg-ink-2',
    tone === 'quiet' && 'text-ink not-disabled:hover:bg-sunk',
    tone === 'danger' && 'border border-warn bg-panel text-warn not-disabled:hover:bg-warn not-disabled:hover:text-panel',
  );
