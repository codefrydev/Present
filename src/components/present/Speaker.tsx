'use client';

import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StillCanvas } from '@/components/studio/StillCanvas';
import { Button, IconButton } from '@/components/ui/controls';
import type { OpenDeck } from '@/storage/open';
import { channelName, type Signal } from './Present';

const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Notes, the slide on show, the one after it, and a timer. Lives in its own window. */
export function Speaker({ open, source, start }: { open: OpenDeck; source: string; start: number }) {
  const { scene, assets, title } = open;
  const [index, setIndex] = useState(start);
  const [linked, setLinked] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const link = useRef<BroadcastChannel | null>(null);
  const total = scene.slideOrder.length;

  useEffect(() => {
    document.title = `Notes: ${title}`;
    const c = new BroadcastChannel(channelName(source));
    link.current = c;
    c.onmessage = (e: MessageEvent<Signal>) => {
      if (e.data.type === 'at') {
        setIndex(e.data.index);
        setLinked(true);
      } else if (e.data.type === 'bye') setLinked(false);
    };
    c.postMessage({ type: 'hello' } satisfies Signal);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      c.close();
      clearInterval(t);
    };
  }, [source, title]);

  const go = (i: number) => {
    if (i < 0 || i >= total) return;
    setIndex(i);
    link.current?.postMessage({ type: 'go', index: i } satisfies Signal);
  };
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const by = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
      if (!by || (e.key === ' ' && (e.target as HTMLElement).closest('button'))) return;
      e.preventDefault();
      goRef.current(index + by);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [index]);

  const id = scene.slideOrder[index]!;
  const nextId = scene.slideOrder[index + 1];
  const slide = scene.slide(id);
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-rule bg-panel px-3">
        <IconButton icon={ChevronLeft} label="Previous slide" disabled={index === 0} onClick={() => go(index - 1)} />
        <span className="min-w-14 text-center text-[14px] tabular-nums">{index + 1} of {total}</span>
        <IconButton icon={ChevronRight} label="Next slide" disabled={!nextId} onClick={() => go(index + 1)} />
        <h1 className="min-w-0 flex-1 truncate px-2 text-[15px] font-semibold">{slide?.title}</h1>
        {!linked && <span role="status" className="px-2 text-[14px] text-warn">The presentation window is closed</span>}
        <span role="timer" className="px-1 text-[20px] tabular-nums">{clock(seconds)}</span>
        <Button tone="quiet" onClick={() => setSeconds(0)} aria-label="Restart timer" title="Restart timer" className="px-2"><RotateCcw size={16} aria-hidden /></Button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] max-[699px]:grid-cols-1 max-[699px]:grid-rows-[1fr_auto]">
        <section aria-label="Notes" className="overflow-y-auto p-6">
          {slide?.notes ? <p className="max-w-[34rem] text-[22px] leading-snug whitespace-pre-wrap">{slide.notes}</p> : <p className="text-ink-2">No notes for this slide.</p>}
        </section>
        <aside className="flex flex-col gap-5 overflow-y-auto border-l border-rule bg-panel p-5 max-[699px]:flex-row max-[699px]:border-t max-[699px]:border-l-0">
          <figure className="min-w-0 max-[699px]:flex-1">
            <StillCanvas key={id} scene={scene} slideId={id} assets={assets} width={440} className="w-full border border-mark" />
            <figcaption className="mt-1 text-[13px] text-ink-2">On screen</figcaption>
          </figure>
          <figure className="min-w-0 max-[699px]:flex-1">
            {nextId ? <StillCanvas key={nextId} scene={scene} slideId={nextId} assets={assets} width={440} className="w-full border border-rule-2" /> : <div className="flex aspect-video items-center justify-center border border-rule text-[14px] text-ink-2">Last slide</div>}
            <figcaption className="mt-1 text-[13px] text-ink-2">{nextId ? `Next: ${scene.slide(nextId)?.title}` : 'Nothing after this'}</figcaption>
          </figure>
        </aside>
      </div>
    </main>
  );
}
