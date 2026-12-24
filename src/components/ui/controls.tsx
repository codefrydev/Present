'use client';

import type { LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import { buttonStyle, type Tone } from './styles';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone };

export function Button({ tone, className, ...rest }: ButtonProps) {
  return <button type="button" {...rest} className={cx(buttonStyle(tone), className)} />;
}

export function IconButton({ icon: Icon, label, keys, active, className, size = 18, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon; label: string; keys?: string; active?: boolean; size?: number;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={keys ? `${label} (${keys})` : label}
      aria-pressed={active}
      {...rest}
      className={cx(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-md disabled:opacity-35',
        active ? 'bg-ink text-paper' : 'text-ink enabled:hover:bg-sunk',
        className,
      )}
    >
      <Icon size={size} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

/** Button that opens a list of actions. Closes on choice, outside press or Escape. */
export function Menu({ label, children, trigger, align = 'left', up = false }: {
  label: string; children: ReactNode; trigger: (p: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu' }) => ReactNode; align?: 'left' | 'right'; up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const items = () => [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)') ?? [])];
    items()[0]?.focus();
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        root.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const list = items();
        const i = list.indexOf(document.activeElement as HTMLElement);
        list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': 'menu' })}
      {open && (
        <div
          role="menu"
          aria-label={label}
          onClick={() => setOpen(false)}
          className={cx('absolute z-50 min-w-56 rounded-md border border-rule-2 bg-panel py-1 shadow-menu', align === 'right' ? 'right-0' : 'left-0', up ? 'bottom-full mb-1' : 'top-full mt-1')}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ children, detail, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { detail?: string }) {
  return (
    <button type="button" role="menuitem" {...rest} className="flex w-full flex-col items-start px-3 py-2 text-left text-[14px] leading-snug enabled:hover:bg-sunk focus-visible:bg-sunk focus-visible:outline-none disabled:opacity-40">
      <span>{children}</span>
      {detail && <span className="text-[13px] text-ink-2">{detail}</span>}
    </button>
  );
}

export function Dialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onPointerDown={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-md border border-rule-2 bg-panel p-0 text-ink shadow-menu backdrop:bg-ink/40"
    >
      <div className="p-5">
        <h2 id={id} className="text-[19px] font-semibold">{title}</h2>
        <div className="mt-2 text-ink-2">{children}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">{actions}</div>
      </div>
    </dialog>
  );
}

const inputStyle = 'h-9 w-full rounded-md border border-rule-2 bg-panel px-2.5 text-[14px] text-ink hover:border-ink';

export function Field({ label, children, className }: { label: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[13px] text-ink-2">{label}</label>
      {children(id)}
    </div>
  );
}

export function TextInput({ label, value, onChange, className, ...rest }: { label: string; value: string; onChange: (v: string) => void; className?: string; placeholder?: string }) {
  return (
    <Field label={label} className={className}>
      {(id) => <input id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputStyle} {...rest} />}
    </Field>
  );
}

/** Number box that applies on Enter, blur or arrow keys, not on every keystroke. */
export function NumberInput({ label, value, onChange, step = 1, min = -Infinity, max = Infinity, digits = 1, className }: {
  label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; digits?: number; className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(Number(value.toFixed(digits)));
  const put = (v: number) => Number.isFinite(v) && onChange(Math.min(max, Math.max(min, v)));
  const commit = () => {
    if (draft !== null && draft.trim() !== '' && Number(draft) !== Number(value.toFixed(digits))) put(Number(draft));
    setDraft(null);
  };
  return (
    <Field label={label} className={className}>
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              setDraft(null);
              put(Number(shown) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1));
            }
          }}
          className={cx(inputStyle, 'font-mono')}
        />
      )}
    </Field>
  );
}

export function SelectInput<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; className?: string }) {
  return (
    <Field label={label} className={className}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={inputStyle}>
          {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
      )}
    </Field>
  );
}

export function RangeInput({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <Field label={label}>
      {(id) => (
        <div className="flex items-center gap-3">
          <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-9 min-w-0 flex-1 accent-ink" />
          {format && <output className="w-12 text-right text-[13px] text-ink-2">{format(value)}</output>}
        </div>
      )}
    </Field>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-9 items-center gap-2.5 text-[14px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-ink" />
      {label}
    </label>
  );
}
