'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DepthRuler } from '@/components/ui/DepthRuler';
import { IconButton } from '@/components/ui/controls';
import type { Player } from '@/engine/player';
import { cx } from '@/lib/cx';

/**
 * A template playing inside a page. The wheel scrolls the page until the visitor clicks into
 * the canvas, so it never traps anyone who is just passing by.
 */
export function DeckStage({ slug, className }: { slug: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let p: Player | null = null;
    const begin = async () => {
      // Loaded after the page's text is up, so the drawing never holds that back.
      const [engine, open, templates] = await Promise.all([import('@/engine/player'), import('@/storage/open'), import('@/templates')]);
      const file = templates.findTemplate(slug)?.build();
      if (!file || !canvas.current || abort.signal.aborted) return;
      const deck = open.openFile(file);
      p = new engine.Player(canvas.current, deck.scene, deck.assets, { wheel: false, onSlide: setIndex });
      p.show(0, false);
      setPlayer(p);
    };
    const el = canvas.current;
    if (!el) return;
    void begin();
    let mine = false;
    const hold = (on: boolean) => {
      mine = on;
      setHeld(on);
    };
    el.addEventListener('pointerdown', () => hold(true), { signal: abort.signal });
    document.addEventListener('pointerdown', (e) => !el.contains(e.target as Node) && hold(false), { signal: abort.signal, capture: true });
    el.addEventListener('wheel', (e) => {
      if (!mine && !e.ctrlKey) return;
      e.preventDefault();
      p?.wheel(e);
    }, { passive: false, signal: abort.signal });
    return () => {
      abort.abort();
      p?.destroy();
      setPlayer(null);
    };
  }, [slug]);

  const slides = player?.slides ?? [];
  const total = slides.length;
  const title = player?.view.scene.slide(slides[index])?.title ?? '';
  return (
    <div data-stage className={cx('flex flex-col border border-rule-2 bg-panel', className)}>
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="img"
            aria-label={title ? `Slide ${index + 1} of ${total}: ${title}` : 'Example deck'}
            onKeyDown={(e) => {
              const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!by || !player) return;
              e.preventDefault();
              player.step(by);
            }}
            className="absolute inset-0 size-full"
          />
        </div>
        {player && <DepthRuler bare view={player.view} version={0} current={slides[index] ?? null} onPick={(id) => player.show(slides.indexOf(id))} />}
      </div>
      <div data-stage-bar className="flex h-12 shrink-0 items-center gap-1 border-t border-rule px-1.5">
        <IconButton icon={ChevronLeft} label="Previous slide" disabled={index === 0} onClick={() => player?.step(-1)} />
        <IconButton icon={ChevronRight} label="Next slide" disabled={!player || index === total - 1} onClick={() => player?.step(1)} />
        <p className="min-w-0 truncate px-1.5 text-[14px]">{title && <>{index + 1}. {title}</>}</p>
        <p className="ml-auto pr-2 text-[13px] whitespace-nowrap text-ink-2 max-sm:hidden">{held ? 'Scroll to zoom, drag to move' : 'Click the canvas, then scroll to zoom'}</p>
      </div>
    </div>
  );
}
