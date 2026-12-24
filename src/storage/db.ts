import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SceneData } from '@/engine/types';

// Every site under the same domain shares one IndexedDB, so the name has to be ours alone.
const DB_NAME = 'zui-canvas';

export interface DeckRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** Goes up by one per save. Detects edits made in another tab. */
  rev: number;
  scene: SceneData;
}

export interface DeckMeta extends Omit<DeckRecord, 'scene'> {
  slides: number;
  thumb: Blob | null;
}

export interface AssetRecord {
  id: string;
  name: string;
  blob: Blob;
  addedAt: number;
}

interface Schema extends DBSchema {
  decks: { key: string; value: DeckRecord };
  meta: { key: string; value: DeckMeta };
  assets: { key: string; value: AssetRecord };
}

export class ConflictError extends Error {
  constructor() {
    super('This deck was changed in another tab.');
  }
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('decks', { keyPath: 'id' });
      d.createObjectStore('meta', { keyPath: 'id' });
      d.createObjectStore('assets', { keyPath: 'id' });
    },
    terminated() {
      connection = null;
    },
  }).catch((e) => {
    connection = null;
    throw e;
  });
  return connection;
}

export const newDeckId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const metaOf = (d: DeckRecord, thumb: Blob | null): DeckMeta => ({
  id: d.id,
  title: d.title,
  createdAt: d.createdAt,
  updatedAt: d.updatedAt,
  rev: d.rev,
  slides: d.scene.slideOrder.length,
  thumb,
});

export async function listDecks(): Promise<DeckMeta[]> {
  const all = await (await db()).getAll('meta');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadDeck(id: string): Promise<DeckRecord | undefined> {
  return (await db()).get('decks', id);
}

export async function createDeck(title: string, scene: SceneData): Promise<DeckRecord> {
  const now = Date.now();
  const deck: DeckRecord = { id: newDeckId(), title, createdAt: now, updatedAt: now, rev: 1, scene };
  const tx = (await db()).transaction(['decks', 'meta'], 'readwrite');
  await Promise.all([tx.objectStore('decks').put(deck), tx.objectStore('meta').put(metaOf(deck, null)), tx.done]);
  return deck;
}

/** Saves if the stored revision is the one we last saw; otherwise throws ConflictError. */
export async function saveDeck(id: string, change: { title: string; scene: SceneData }, seenRev: number, force = false): Promise<number> {
  const tx = (await db()).transaction(['decks', 'meta'], 'readwrite');
  const decks = tx.objectStore('decks');
  const metas = tx.objectStore('meta');
  const [stored, meta] = await Promise.all([decks.get(id), metas.get(id)]);
  if (!force && stored?.rev !== seenRev) {
    tx.abort();
    await tx.done.catch(() => {});
    throw new ConflictError();
  }
  const now = Date.now();
  const deck: DeckRecord = { id, ...change, createdAt: stored?.createdAt ?? now, updatedAt: now, rev: Math.max(stored?.rev ?? 0, seenRev) + 1 };
  await Promise.all([decks.put(deck), metas.put(metaOf(deck, meta?.thumb ?? null)), tx.done]);
  return deck.rev;
}

export async function setThumb(id: string, thumb: Blob): Promise<void> {
  const tx = (await db()).transaction('meta', 'readwrite');
  const meta = await tx.store.get(id);
  if (meta) await tx.store.put({ ...meta, thumb });
  await tx.done;
}

export async function renameDeck(id: string, title: string): Promise<void> {
  const deck = await loadDeck(id);
  if (deck) await saveDeck(id, { title, scene: deck.scene }, deck.rev);
}

export async function duplicateDeck(id: string): Promise<DeckRecord | undefined> {
  const [deck, meta] = await Promise.all([loadDeck(id), (await db()).get('meta', id)]);
  if (!deck) return undefined;
  const copy = await createDeck(`${deck.title} copy`, deck.scene);
  if (meta?.thumb) await setThumb(copy.id, meta.thumb);
  return copy;
}

export async function deleteDeck(id: string): Promise<void> {
  const tx = (await db()).transaction(['decks', 'meta'], 'readwrite');
  await Promise.all([tx.objectStore('decks').delete(id), tx.objectStore('meta').delete(id), tx.done]);
}

// ---- images ---------------------------------------------------------------

async function digest(blob: Blob): Promise<string> {
  // crypto.subtle is missing on plain-http pages, such as a dev server opened from a phone.
  if (!globalThis.crypto?.subtle) return `img_${newDeckId()}`;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return `img_${[...hash.subarray(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Stores an image once, however many decks use it. */
export async function putAsset(blob: Blob, name: string): Promise<AssetRecord> {
  const id = await digest(blob);
  const d = await db();
  const known = await d.get('assets', id);
  const asset: AssetRecord = { id, name: known?.name ?? name, blob, addedAt: Date.now() };
  await d.put('assets', asset);
  return asset;
}

export async function getAssets(ids: Iterable<string>): Promise<AssetRecord[]> {
  const d = await db();
  const found = await Promise.all([...new Set(ids)].map((id) => d.get('assets', id)));
  return found.filter((a) => a !== undefined);
}

export const assetIds = (scene: SceneData): string[] => [...new Set(scene.nodes.flatMap((n) => (n.type === 'image' ? [n.assetId] : [])))];

/** Deletes images no deck uses. Recent ones stay, since an open editor may still undo back to them. */
export async function sweepAssets(minAge = 24 * 3600 * 1000): Promise<number> {
  const tx = (await db()).transaction(['decks', 'assets'], 'readwrite');
  const used = new Set((await tx.objectStore('decks').getAll()).flatMap((d) => assetIds(d.scene)));
  let gone = 0;
  for (const a of await tx.objectStore('assets').getAll()) {
    if (used.has(a.id) || Date.now() - a.addedAt < minAge) continue;
    await tx.objectStore('assets').delete(a.id);
    gone++;
  }
  await tx.done;
  return gone;
}
