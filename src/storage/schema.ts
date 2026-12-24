import { z } from 'zod';
import type { SceneData } from '@/engine/types';

export const FORMAT = 'zui-canvas';
export const FORMAT_VERSION = 1;

const num = z.number().finite();
const size = num.positive().max(1e7);
const id = z.string().min(1).max(80);
const color = z.union([z.string().regex(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i), z.literal('transparent')]);

const base = {
  id,
  parentId: id.nullable(),
  x: num,
  y: num,
  w: size,
  h: size,
  scale: num.positive(),
  rot: num,
};

const node = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('sector') }),
  z.object({
    ...base,
    type: z.literal('slide'),
    title: z.string().max(300),
    notes: z.string().max(20000).default(''),
    fill: color,
    stroke: color,
    strokeWidth: num.min(0).max(200),
  }),
  z.object({
    ...base,
    type: z.literal('text'),
    text: z.string().max(50000),
    fontSize: num.positive().max(5000),
    font: z.enum(['sans', 'humanist', 'serif', 'slab', 'mono']),
    bold: z.boolean(),
    italic: z.boolean(),
    align: z.enum(['left', 'center', 'right']),
    color,
    lineHeight: num.min(0.5).max(4),
    wrap: z.boolean(),
  }),
  z.object({
    ...base,
    type: z.literal('shape'),
    shape: z.enum(['rect', 'ellipse', 'pill', 'diamond', 'line', 'arrow']),
    fill: color,
    stroke: color,
    strokeWidth: num.min(0).max(1000),
    dash: z.enum(['solid', 'dashed', 'dotted']),
    radius: num.min(0),
  }),
  z.object({ ...base, type: z.literal('image'), assetId: id, name: z.string().max(300) }),
  z.object({ ...base, type: z.literal('stroke'), points: z.array(num).min(2).max(40000), stroke: color, strokeWidth: num.positive().max(1000) }),
]);

const scene = z
  .object({
    rootId: id,
    rootLogScale: num,
    nodes: z.array(node).min(1).max(50000),
    slideOrder: z.array(id),
    background: color,
    grid: z.boolean(),
    flight: z.object({ arc: num.min(0.5).max(2.5), pace: num.min(0.25).max(4) }),
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    for (const n of s.nodes) {
      if (seen.has(n.id)) ctx.addIssue({ code: 'custom', message: `Two objects share the id ${n.id}` });
      if (n.parentId === null ? n.id !== s.rootId || n.type !== 'sector' : !seen.has(n.parentId))
        ctx.addIssue({ code: 'custom', message: `Object ${n.id} is not attached to anything` });
      seen.add(n.id);
    }
    if (!seen.has(s.rootId)) ctx.addIssue({ code: 'custom', message: 'The deck has no root' });
    const slides = new Set(s.nodes.filter((n) => n.type === 'slide').map((n) => n.id));
    if (s.slideOrder.some((i) => !slides.has(i)) || new Set(s.slideOrder).size !== s.slideOrder.length)
      ctx.addIssue({ code: 'custom', message: 'The slide path lists something that is not a slide' });
  });

const deckFile = z.object({
  format: z.literal(FORMAT),
  version: z.number().int().positive(),
  title: z.string().max(300),
  scene,
  assets: z.record(id, z.object({ name: z.string().max(300), src: z.string().startsWith('data:image/') })).default({}),
});

export interface DeckFile {
  format: typeof FORMAT;
  version: number;
  title: string;
  scene: SceneData;
  assets: Record<string, { name: string; src: string }>;
}

/** Reads a deck file, or throws an Error whose message can be shown as is. */
export function parseDeckFile(json: string): DeckFile {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const head = z.object({ format: z.literal(FORMAT), version: z.number() }).safeParse(raw);
  if (!head.success) throw new Error('This is not a ZUI Canvas deck. Choose a .json file exported from here.');
  if (head.data.version > FORMAT_VERSION) throw new Error('This deck was made with a newer version of ZUI Canvas. Reload the page and try again.');
  const r = deckFile.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    const where = issue?.path.length ? ` (at ${issue.path.join('.')})` : '';
    throw new Error(`This deck file is damaged: ${issue?.message ?? 'unknown problem'}${where}.`);
  }
  const missing = r.data.scene.nodes.find((n) => n.type === 'image' && !(n.assetId in r.data.assets));
  if (missing) throw new Error('This deck file is damaged: an image is missing.');
  return r.data as DeckFile;
}

const pose = z.object({ x: num, y: num, scale: num.positive(), rot: num });
const clip = z.object({ roots: z.array(z.object({ id, pose })).min(1), nodes: z.array(node).min(1).max(50000), slides: z.array(id) });

/** Clipboard data can come from any page, so it is checked like a file. */
export function parseClip(json: string): z.infer<typeof clip> | null {
  try {
    const c = clip.parse(JSON.parse(json));
    const known = new Set<string>();
    const roots = new Set(c.roots.map((r) => r.id));
    for (const n of c.nodes) {
      if (!roots.has(n.id) && !(n.parentId && known.has(n.parentId))) return null;
      known.add(n.id);
    }
    return c.roots.every((r) => known.has(r.id)) && c.slides.every((s) => known.has(s)) ? c : null;
  } catch {
    return null;
  }
}
