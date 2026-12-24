'use client';

import { ChevronLeft, ChevronRight, Maximize, Minimize, NotebookText, Orbit, Ruler, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/controls';
import { DepthRuler } from '@/components/ui/DepthRuler';
import { buttonStyle } from '@/components/ui/styles';
import { Player } from '@/engine/player';
import type { TextNode } from '@/engine/types';
import { track } from '@/lib/analytics';
import { cx } from '@/lib/cx';
import { BASE_PATH } from '@/lib/site';
import { openFile, openStored, type OpenDeck } from '@/storage/open';
import { findTemplate } from '@/templates';
import { Speaker } from './Speaker';

/** What the presenting window and the notes window tell each other. */
export type Signal = { type: 'at'; index: number } | { type: 'go'; index: number } | { type: 'hello' } | { type: 'bye' };
export const channelName = (source: string) => `zui-canvas-present-${source}`;

const IDLE_MS = 2600;

export function Present() {
  const params = useSearchParams();
  const deck = params.get('deck');
  const template = params.get('template');
  const speaker = params.get('role') === 'speaker';
  const start = Math.max(1, Number(params.get('slide')) || 1) - 1;
  const source = deck ? `deck=${encodeURIComponent(deck)}` : `template=${encodeURIComponent(template ?? '')}`;
  const [open, setOpen] = useState<OpenDeck | 'missing' | null>(null);

  useEffect(() => {
    let alive = true;
    const tpl = findTemplate(template);
    const load = deck ? openStored(deck) : Promise.resolve(tpl ? openFile(tpl.build()) : null);
    load.then((d) => alive && setOpen(d ?? 'missing'), () => alive && setOpen('missing'));
    return () => {
      alive = false;
    };
  }, [deck, template]);

  if (!open) return <PresentFallback />;
  if (open === 'missing') {
    return (
      <Message title="This deck is not in this browser">
        <p className="text-ink-2">Links to your own decks only work in the browser that holds them. To show a deck to someone else, export it as a web page and send them the file.</p>
        <p className="mt-2"><Link href="/decks/" className={buttonStyle('solid')}>Go to your decks</Link></p>
      </Message>
    );
  }
  if (open.scene.slideOrder.length === 0) {
    return (
      <Message title="This deck has no slides">
        <p className="mt-2">{deck && <Link href={`/studio/?${source}`} className={buttonStyle('solid')}>Add one in the studio</Link>}</p>
      </Message>
    );
  }
  const first = Math.min(start, open.scene.slideOrder.length - 1);
  return speaker ? <Speaker open={open} source={source} start={first} /> : <Show open={open} source={source} start={first} exit={deck ? `/studio/?${source}` : `/templates/${template}/`} />;
}

export function PresentFallback() {
  return <main className="flex h-dvh items-center justify-center text-ink-2"><p role="status">Opening the deck</p></main>;
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-[26px] leading-tight font-semibold">{title}</h1>
      {children}
    </main>
  );
}

const fullscreen = {
  subscribe(fn: () => void) {
    document.addEventListener('fullscreenchange', fn);
    return () => document.removeEventListener('fullscreenchange', fn);
  },
  get: () => document.fullscreenElement !== null,
  toggle() {
    // iPhones have no full-screen API for pages; the player already fills the window there.
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    change?.catch(() => {});
  },
};

function Show({ open, source, start: opening, exit }: { open: OpenDeck; source: string; start: number; exit: string }) {
  // Only where to begin. The address follows the slide on show, so this prop changes with every
  // step, and rebuilding the player for it would cut to the slide instead of flying there.
  const [start] = useState(opening);
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [index, setIndex] = useState(start);
  const [awake, setAwake] = useState(true);
  const [ruler, setRuler] = useState(false);
  const isFull = useSyncExternalStore(fullscreen.subscribe, fullscreen.get, () => false);
  const { scene } = open;
  const total = scene.slideOrder.length;

  useEffect(() => {
    document.title = `${open.title} | ZUI Canvas`;
    track('deck_present', { source: source.startsWith('deck=') ? 'own' : 'template' });
    const abort = new AbortController();
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => window.addEventListener(type, fn, { signal: abort.signal });
    const link = new BroadcastChannel(channelName(source));
    const say = (s: Signal) => link.postMessage(s);

    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setAwake(true);
      clearTimeout(timer);
      timer = setTimeout(() => setAwake(document.activeElement?.closest('[data-bar]') !== null && document.activeElement?.matches(':focus-visible') === true), IDLE_MS);
    };
    const p = new Player(canvas.current!, scene, open.assets, {
      tapToStep: true,
      onTouch: wake,
      onSlide: (i) => {
        setIndex(i);
        say({ type: 'at', index: i });
        history.replaceState(null, '', `${BASE_PATH}/present/?${source}&slide=${i + 1}`);
      },
    });
    p.index = start;
    p.show(start, false);
    // The editor needs a mounted canvas, so the player can only exist from here on.
    queueMicrotask(() => !abort.signal.aborted && setPlayer(p));
    wake();

    link.onmessage = (e: MessageEvent<Signal>) => {
      if (e.data.type === 'hello') say({ type: 'at', index: p.index });
      if (e.data.type === 'go') p.show(Math.max(0, Math.min(total - 1, e.data.index)));
    };
    on('pointermove', wake);
    // Closing the tab skips React's clean-up, so tell the notes window here. Coming back undoes it.
    on('pagehide', () => say({ type: 'bye' }));
    on('pageshow', () => say({ type: 'at', index: p.index }));
    on('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.closest('button, a') !== null;
      if ((e.key === ' ' || e.key === 'Enter') && onButton) return;
      const act: Record<string, () => void> = {
        ArrowRight: () => p.step(1), ArrowDown: () => p.step(1), PageDown: () => p.step(1), ' ': () => p.step(1), Enter: () => p.step(1),
        ArrowLeft: () => p.step(-1), ArrowUp: () => p.step(-1), PageUp: () => p.step(-1), Backspace: () => p.step(-1),
        Home: () => p.show(0), End: () => p.show(total - 1),
        o: () => p.overview(), f: fullscreen.toggle, s: () => openNotes(source, p.index), r: () => setRuler((v) => !v),
        // Leaving full screen also sends Escape in some browsers; the first press should only do that.
        Escape: () => (document.fullscreenElement ? void document.exitFullscreen() : router.push(exit)),
      };
      const fn = act[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!fn) return;
      e.preventDefault();
      fn();
    });
    return () => {
      say({ type: 'bye' });
      link.close();
      abort.abort();
      clearTimeout(timer);
      p.destroy();
      setPlayer(null);
    };
  }, [open, scene, source, start, total, exit, router]);

  const leave = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  const id = scene.slideOrder[index]!;
  const slide = scene.slide(id);

  return (
    <main className={cx('fixed inset-0 overflow-hidden', !awake && 'cursor-none')}>
      <h1 className="sr-only">{open.title}</h1>
      <canvas ref={canvas} aria-hidden className={cx('absolute inset-y-0 left-0 h-full', ruler ? 'w-[calc(100%-76px)]' : 'w-full')} />
      {ruler && player && <DepthRuler bare view={player.view} version={0} current={id} onPick={(s) => player.show(scene.slideOrder.indexOf(s))} className="absolute inset-y-0 right-0" />}
      <section aria-live="polite" className="sr-only">
        <h2>Slide {index + 1} of {total}: {slide?.title}</h2>
        {scene.childrenOf(id).map((c) => scene.get(c)).filter((n): n is TextNode => n?.type === 'text').map((n) => <p key={n.id}>{n.text}</p>)}
      </section>

      <div data-bar className={cx('transition-opacity duration-200', !awake && 'pointer-events-none opacity-0 has-focus-visible:pointer-events-auto has-focus-visible:opacity-100')}>
        <div className="absolute inset-x-0 bottom-0 flex h-[calc(3rem+env(safe-area-inset-bottom))] items-center gap-1 border-t border-rule bg-panel px-2 pb-[env(safe-area-inset-bottom)] text-ink">
          <IconButton icon={ChevronLeft} label="Previous slide" keys="←" disabled={index === 0} onClick={() => player?.step(-1)} />
          <span className="min-w-14 text-center text-[14px] tabular-nums">{index + 1} of {total}</span>
          <IconButton icon={ChevronRight} label="Next slide" keys="→" disabled={index === total - 1} onClick={() => player?.step(1)} />
          <span className="min-w-0 flex-1 truncate px-2 text-[14px] text-ink-2">{slide?.title}</span>
          <IconButton icon={Orbit} label="Overview" keys="O" onClick={() => player?.overview()} />
          <IconButton icon={Ruler} label={ruler ? 'Hide depth ruler' : 'Show depth ruler'} keys="R" active={ruler} onClick={() => setRuler(!ruler)} />
          <IconButton icon={NotebookText} label="Speaker notes in a new window" keys="S" className="max-[599px]:hidden" onClick={() => openNotes(source, index)} />
          <IconButton icon={isFull ? Minimize : Maximize} label={isFull ? 'Leave full screen' : 'Full screen'} keys="F" size={16} onClick={fullscreen.toggle} />
          <Link href={exit} onClick={leave} aria-label="Stop presenting" title="Stop presenting (Esc)" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-sunk"><X size={18} strokeWidth={1.75} aria-hidden /></Link>
        </div>
      </div>
    </main>
  );
}

function openNotes(source: string, index: number) {
  window.open(`${BASE_PATH}/present/?${source}&slide=${index + 1}&role=speaker`, `zui-notes-${source}`, 'popup,width=980,height=680');
}
