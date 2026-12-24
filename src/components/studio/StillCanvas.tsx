'use client';

import { useEffect, useRef } from 'react';
import type { AssetCache } from '@/engine/assets';
import type { Scene } from '@/engine/scene';
import { drawStill } from '@/engine/still';

/** Small live picture of a slide. Redraws a moment after `version` stops changing, and when images arrive. */
export function StillCanvas({ scene, slideId, assets, version = 0, width, className }: { scene: Scene; slideId: string; assets: AssetCache; version?: number; width: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const draw = (wait: number) => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (ref.current && scene.slide(slideId)) drawStill(ref.current, scene, slideId, assets, width * Math.min(2, window.devicePixelRatio || 1));
        drawn.current = true;
      }, wait);
    };
    draw(drawn.current ? 350 : 0);
    const off = assets.subscribe(() => draw(30));
    return () => {
      clearTimeout(t);
      off();
    };
  }, [scene, slideId, assets, version, width]);
  return <canvas ref={ref} aria-hidden className={className} />;
}
