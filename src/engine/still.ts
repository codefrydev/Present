import type { AssetCache } from './assets';
import { poseFor, settleCamera } from './camera';
import { renderScene } from './render';
import type { Scene } from './scene';

/** Draws one slide, edge to edge, onto a canvas of the given pixel width. */
export function drawStill(canvas: HTMLCanvasElement, scene: Scene, slideId: string, assets: AssetCache, width: number, margin = 1): boolean {
  const n = scene.slide(slideId);
  const ctx = canvas.getContext('2d');
  if (!n || !ctx) return false;
  const height = Math.max(1, Math.round((width * n.h) / n.w));
  canvas.width = width;
  canvas.height = height;
  const pose = poseFor(scene, slideId, width / height, margin);
  if (!pose) return false;
  // Lay out at a fixed size and scale the context, so hairlines keep their proportion.
  const vw = 960;
  const vh = (vw * height) / width;
  ctx.setTransform(width / vw, 0, 0, width / vw, 0, 0);
  renderScene(ctx, scene, settleCamera(scene, pose), { vw, vh, assets });
  return true;
}

export async function stillBlob(scene: Scene, slideId: string, assets: AssetCache, width: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  if (!drawStill(canvas, scene, slideId, assets, width)) return null;
  // Not toBlob: Chrome holds that back until the page is idle, which costs a second or more a slide.
  const url = canvas.toDataURL('image/png');
  return url.startsWith('data:image/png') ? (await fetch(url)).blob() : null;
}
