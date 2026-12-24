import type { SceneData } from '@/engine/types';
import { assetIds, createDeck, getAssets, putAsset, type DeckRecord } from './db';
import { FORMAT, FORMAT_VERSION, parseDeckFile, type DeckFile } from './schema';

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function fromDataUrl(src: string): Promise<Blob> {
  return (await fetch(src)).blob();
}

/** Browsers disagree on how big an SVG without width and height is, so give it one. */
async function sizedSvg(blob: Blob): Promise<Blob> {
  const doc = new DOMParser().parseFromString(await blob.text(), 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error('This SVG file could not be read.');
  const px = (v: string | null) => (v && /^[\d.]+(px)?$/.test(v.trim()) ? parseFloat(v) : 0);
  if (px(svg.getAttribute('width')) > 0 && px(svg.getAttribute('height')) > 0) return blob;
  const box = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const [w, h] = [box[2] || 300, box[3] || 150];
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  return new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' });
}

export async function storeImage(file: Blob, name: string) {
  if (!file.type.startsWith('image/')) throw new Error(`${name} is not an image.`);
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`${name} is larger than 25 MB. Use a smaller version.`);
  return putAsset(file.type === 'image/svg+xml' ? await sizedSvg(file) : file, name);
}

export async function buildDeckFile(title: string, scene: SceneData): Promise<DeckFile> {
  const assets: DeckFile['assets'] = {};
  for (const a of await getAssets(assetIds(scene))) assets[a.id] = { name: a.name, src: await toDataUrl(a.blob) };
  return { format: FORMAT, version: FORMAT_VERSION, title, scene, assets };
}

/** Adds a deck file to this browser as a new deck. Nothing is stored unless the file is sound. */
export async function importDeck(file: DeckFile): Promise<DeckRecord> {
  const renamed = new Map<string, string>();
  for (const [id, a] of Object.entries(file.assets)) renamed.set(id, (await putAsset(await fromDataUrl(a.src), a.name)).id);
  const nodes = file.scene.nodes.map((n) => (n.type === 'image' ? { ...n, assetId: renamed.get(n.assetId) ?? n.assetId } : n));
  return createDeck(file.title, { ...file.scene, nodes });
}

export async function importDeckText(json: string): Promise<DeckRecord> {
  return importDeck(parseDeckFile(json));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = (title: string) => title.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60).toLowerCase() || 'deck';
