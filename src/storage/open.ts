import { AssetCache } from '@/engine/assets';
import { Scene } from '@/engine/scene';
import { refitText } from '@/engine/text';
import type { TextNode } from '@/engine/types';
import { assetIds, getAssets, loadDeck } from './db';
import type { DeckFile } from './schema';

/** Gives the cache object URLs for any of these images it does not have yet. */
export async function loadAssets(cache: AssetCache, ids: string[]) {
  const found = await getAssets(ids.filter((id) => !cache.has(id)));
  await Promise.all(found.map((a) => cache.load(a.id, URL.createObjectURL(a.blob))));
}

export interface OpenDeck {
  title: string;
  scene: Scene;
  assets: AssetCache;
}

/** Text measures differently on each machine, so boxes are refitted when a deck opens. */
export function fitTexts(scene: Scene) {
  for (const n of scene.nodes.values()) if (n.type === 'text') scene.update<TextNode>(n.id, refitText(n));
}

/** Prepares a deck file for showing, without storing anything. Images may still be loading. */
export function openFile(file: DeckFile): OpenDeck {
  const scene = Scene.from(file.scene);
  fitTexts(scene);
  const assets = new AssetCache();
  void assets.loadAll(Object.fromEntries(Object.entries(file.assets).map(([id, a]) => [id, a.src])));
  return { title: file.title, scene, assets };
}

export async function openStored(id: string): Promise<OpenDeck | null> {
  const record = await loadDeck(id);
  if (!record) return null;
  const scene = Scene.from(record.scene);
  fitTexts(scene);
  const assets = new AssetCache();
  await loadAssets(assets, assetIds(record.scene));
  return { title: record.title, scene, assets };
}
