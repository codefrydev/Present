'use client';

import { useState } from 'react';
import { joinAlpha, splitAlpha } from '@/engine/color';
import { cx } from '@/lib/cx';

/** Chart inks: they hold up next to each other on light and dark grounds. */
const SWATCHES = ['#1b2430', '#ffffff', '#56636f', '#b4235f', '#c4622d', '#d9b65a', '#4f8a6c', '#1f5fa8', '#dbe8f2'];

export function ColorField({ label, value, onChange, alpha = false }: { label: string; value: string; onChange: (v: string) => void; alpha?: boolean }) {
  const { hex, alpha: a } = splitAlpha(value);
  const [draft, setDraft] = useState<string | null>(null);
  const put = (h: string) => onChange(joinAlpha(h, alpha ? a || 1 : 1));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[13px] text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {alpha && (
          <button type="button" aria-label={`${label}: none`} title="None" aria-pressed={a === 0} onClick={() => onChange('transparent')} className={cx('relative size-6 overflow-hidden rounded-sm border bg-panel', a === 0 ? 'border-mark outline-1 outline-mark' : 'border-rule-2')}>
            <span className="absolute top-1/2 left-[-15%] h-px w-[130%] -rotate-45 bg-warn" />
          </button>
        )}
        {SWATCHES.map((s) => (
          <button key={s} type="button" aria-label={`${label}: ${s}`} title={s} aria-pressed={a > 0 && hex === s} onClick={() => put(s)} style={{ background: s }} className={cx('size-6 rounded-sm border', a > 0 && hex === s ? 'border-mark outline-1 outline-mark' : 'border-rule-2')} />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input type="color" aria-label={`${label}, custom`} value={hex} onChange={(e) => put(e.target.value)} className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-rule-2 bg-panel p-1" />
        <input
          aria-label={`${label}, hex value`}
          value={draft ?? (a === 0 ? '' : hex)}
          placeholder="none"
          spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            setDraft(v);
            if (/^#?[0-9a-f]{6}$/i.test(v)) put(`#${v.replace('#', '').toLowerCase()}`);
          }}
          onBlur={() => setDraft(null)}
          className="h-9 w-24 rounded-md border border-rule-2 bg-panel px-2 font-mono text-[13px] hover:border-ink"
        />
        {alpha && (
          <input type="range" aria-label={`${label}, opacity`} min={0} max={1} step={0.05} value={a} onChange={(e) => onChange(joinAlpha(hex, Number(e.target.value)))} className="min-w-0 flex-1 accent-ink" />
        )}
      </div>
    </fieldset>
  );
}
