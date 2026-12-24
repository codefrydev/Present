import { makeSector } from '@/engine/scene';
import type { DeckFile } from '@/storage/schema';
import type { ContentNode, SceneNode, ShapeKind, ShapeNode, SlideNode, TextNode } from '@/engine/types';

export const INK = '#1b2430';
export const SOFT = '#56636f';
export const MARK = '#b4235f';
export const ROUTE = '#1f5fa8';

type Extra<T> = Partial<Omit<T, 'id' | 'parentId' | 'type'>>;

/**
 * Writes decks as plain calls. Slides are 1600 by 900 with the origin in the middle.
 * Shapes are placed by centre, text by its top-left corner.
 */
export class DeckBuilder {
  private readonly nodes: SceneNode[] = [makeSector('root', null)];
  private readonly order: string[] = [];
  private readonly assets: DeckFile['assets'] = {};
  private n = 0;

  constructor(private readonly title: string, private readonly background: string, private readonly o: { grid?: boolean; arc?: number } = {}) {}

  slide(id: string, parent: string, title: string, o: Extra<SlideNode> = {}): string {
    this.add({ id, type: 'slide', parentId: parent, title, notes: '', x: 0, y: 0, w: 1600, h: 900, scale: 1, rot: 0, fill: '#ffffff', stroke: '#9aa7a8', strokeWidth: 2, ...o });
    this.order.push(id);
    return id;
  }

  text(parent: string, x: number, y: number, w: number, text: string, o: Extra<TextNode> = {}) {
    const fontSize = o.fontSize ?? 30;
    const lineHeight = o.lineHeight ?? 1.3;
    const perLine = Math.max(1, Math.floor(w / (fontSize * (o.font === 'mono' ? 0.6 : 0.5))));
    const lines = text.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / perLine)), 0);
    const h = lines * fontSize * lineHeight;
    this.add({
      id: this.id(), type: 'text', parentId: parent, x: x + w / 2, y: y + h / 2, w, h, scale: 1, rot: 0, text, fontSize,
      font: 'sans', bold: false, italic: false, align: 'left', color: INK, lineHeight, wrap: true, ...o,
    });
  }

  shape(parent: string, shape: ShapeKind, x: number, y: number, w: number, h: number, o: Extra<ShapeNode> = {}) {
    this.add({ id: this.id(), type: 'shape', shape, parentId: parent, x, y, w, h, scale: 1, rot: 0, fill: 'transparent', stroke: INK, strokeWidth: 2, dash: 'solid', radius: 0, ...o });
  }

  line(parent: string, x0: number, y0: number, x1: number, y1: number, o: Extra<ShapeNode> & { arrow?: boolean } = {}) {
    const { arrow, ...rest } = o;
    this.shape(parent, arrow ? 'arrow' : 'line', (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0), 20, { rot: Math.atan2(y1 - y0, x1 - x0), ...rest });
  }

  /** svg is the inner markup, drawn in a w by h view box. */
  art(parent: string, name: string, svg: string, x: number, y: number, w: number, h: number, o: { scale?: number; rot?: number } = {}) {
    const assetId = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${svg.replace(/\s*\n\s*/g, ' ')}</svg>`;
    this.assets[assetId] = { name, src: `data:image/svg+xml,${encodeURIComponent(doc)}` };
    this.add({ id: this.id(), type: 'image', parentId: parent, assetId, name, x, y, w, h, scale: o.scale ?? 1, rot: o.rot ?? 0 });
  }

  /** Ring and leader line showing where a much smaller slide sits. */
  pointer(parent: string, x: number, y: number, label: string, side: 'left' | 'right' = 'right', reach = 60, color = MARK) {
    const d = side === 'right' ? 1 : -1;
    this.shape(parent, 'ellipse', x, y, 30, 30, { stroke: color, strokeWidth: 2.5 });
    this.line(parent, x + d * 15, y, x + d * (15 + reach), y, { stroke: color, strokeWidth: 2.5 });
    this.text(parent, side === 'right' ? x + 25 + reach : x - 25 - reach - 260, y - 17, 260, label, { fontSize: 25, color, align: side === 'right' ? 'left' : 'right' });
  }

  private id() {
    return `n${(this.n++).toString(36)}`;
  }

  private add(n: ContentNode) {
    this.nodes.push(n);
  }

  build(): DeckFile {
    return {
      format: 'zui-canvas',
      version: 1,
      title: this.title,
      assets: this.assets,
      scene: {
        rootId: 'root', rootLogScale: 0, nodes: this.nodes, slideOrder: this.order,
        background: this.background, grid: this.o.grid ?? true, flight: { arc: this.o.arc ?? Math.SQRT2, pace: 1 },
      },
    };
  }
}

/** Repeatable pseudo-random numbers, so a build always produces the same drawing. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
