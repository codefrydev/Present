'use client';

import { useEffect, useState } from 'react';
import { StillCanvas } from '@/components/studio/StillCanvas';
import { cx } from '@/lib/cx';
import { openFile, type OpenDeck } from '@/storage/open';
import { findTemplate } from '@/templates';

const cache = new Map<string, OpenDeck>();
function template(slug: string): OpenDeck | null {
  const known = cache.get(slug);
  if (known) return known;
  const t = findTemplate(slug);
  if (!t) return null;
  const deck = openFile(t.build());
  cache.set(slug, deck);
  return deck;
}

/** One slide of a template, drawn by the same engine that plays it. */
export function TemplateStill({ slug, slide = 0, width = 560, className }: { slug: string; slide?: number; width?: number; className?: string }) {
  const [deck, setDeck] = useState<OpenDeck | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDeck(template(slug)), 0);
    return () => clearTimeout(t);
  }, [slug]);
  const id = deck?.scene.slideOrder[slide];
  return (
    <div className={cx('aspect-video w-full overflow-hidden bg-panel', className)}>
      {deck && id && <StillCanvas scene={deck.scene} slideId={id} assets={deck.assets} width={width} className="size-full" />}
    </div>
  );
}
