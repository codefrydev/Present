'use client';

import { useEffect, useRef, useState } from 'react';
import { StillCanvas } from '@/components/studio/StillCanvas';
import { cx } from '@/lib/cx';
import type { OpenDeck } from '@/storage/open';

const cache = new Map<string, Promise<OpenDeck | null>>();
/** The decks and the code that draws them are fetched only once a picture is about to show. */
function template(slug: string): Promise<OpenDeck | null> {
  let deck = cache.get(slug);
  if (!deck) {
    deck = Promise.all([import('@/templates'), import('@/storage/open')]).then(([t, o]) => {
      const file = t.findTemplate(slug)?.build();
      return file ? o.openFile(file) : null;
    });
    cache.set(slug, deck);
  }
  return deck;
}

/** One slide of a template, drawn by the same engine that plays it. */
export function TemplateStill({ slug, slide = 0, width = 560, className }: { slug: string; slide?: number; width?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [deck, setDeck] = useState<OpenDeck | null>(null);
  useEffect(() => {
    const near = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      near.disconnect();
      void template(slug).then(setDeck);
    }, { rootMargin: '500px' });
    if (box.current) near.observe(box.current);
    return () => near.disconnect();
  }, [slug]);
  const id = deck?.scene.slideOrder[slide];
  return (
    <div ref={box} className={cx('aspect-video w-full overflow-hidden bg-panel', className)}>
      {deck && id && <StillCanvas scene={deck.scene} slideId={id} assets={deck.assets} width={width} className="size-full" />}
    </div>
  );
}
