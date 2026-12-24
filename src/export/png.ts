import { zipSync } from 'fflate';
import type { AssetCache } from '@/engine/assets';
import type { Scene } from '@/engine/scene';
import { stillBlob } from '@/engine/still';
import { download, fileName } from '@/storage/files';

export const PNG_WIDTH = 2560;

export async function exportSlidePng(scene: Scene, slideId: string, assets: AssetCache) {
  const blob = await stillBlob(scene, slideId, assets, PNG_WIDTH);
  if (!blob) throw new Error('This slide could not be drawn.');
  download(blob, `${fileName(scene.slide(slideId)?.title ?? 'slide')}.png`);
}

export async function exportAllPngs(scene: Scene, assets: AssetCache, title: string) {
  const files: Record<string, Uint8Array> = {};
  for (const [i, id] of scene.slideOrder.entries()) {
    const blob = await stillBlob(scene, id, assets, PNG_WIDTH);
    if (blob) files[`${String(i + 1).padStart(2, '0')}-${fileName(scene.slide(id)?.title ?? 'slide')}.png`] = new Uint8Array(await blob.arrayBuffer());
  }
  // PNG is already compressed, so just pack.
  const zip = zipSync(files, { level: 0 });
  download(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${fileName(title)}-slides.zip`);
}
