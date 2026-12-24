import type { AssetCache } from './assets';
import { screenFromAnchor } from './camera';
import { isClear, isDark, isOpaque } from './color';
import type { GridFrame } from './grid';
import type { Scene } from './scene';
import { IDENTITY, apply, compose, invert } from './transform';
import { fontCss, layoutText } from './text';
import type { Camera, ContentNode, Dash, ImageNode, ShapeNode, SlideNode, StrokeNode, TextNode, Transform } from './types';

/** A node as it landed on screen. */
export interface DrawItem {
  node: ContentNode;
  /** Local node space to CSS pixels. */
  t: Transform;
  /** Size in pixels. */
  sw: number;
  sh: number;
}

export interface RenderOptions {
  vw: number;
  vh: number;
  assets: AssetCache;
  grid?: GridFrame | null;
  /** Show slide names above their frames. */
  labels?: { color: string; font: string } | null;
  /** Node being edited in a DOM overlay. */
  hiddenId?: string | null;
  /** Fill the canvas with the deck's background first. */
  ground?: boolean;
}

/** Beyond this many pixels per unit, an ancestor's edges are too far off to place exactly. */
const MAX_PX_SCALE = 1e13;
const MIN_PX_SCALE = 1e-7;
const FONT_FADE_FROM = 6000;
const FONT_FADE_TO = 18000;

const dashFor = (dash: Dash, w: number) => (dash === 'dashed' ? [w * 3.5, w * 2.5] : dash === 'dotted' ? [0.01, w * 2.2] : []);

/** Draws the scene and returns what was visible, bottom first. */
export function renderScene(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, o: RenderOptions): DrawItem[] {
  const { vw, vh } = o;
  const view = screenFromAnchor(cam, vw, vh);
  const items: DrawItem[] = [];

  // Transforms for the anchor and its ancestors, worked outward from the camera so the
  // frames nearest to it are the most exact.
  const chain: { id: string; t: Transform }[] = [];
  let t: Transform = IDENTITY;
  for (const n of scene.lineage(cam.anchorId)) {
    const px = compose(view, t);
    if (px.scale > MAX_PX_SCALE) break;
    chain.push({ id: n.id, t: px });
    t = compose(t, invert(n));
  }
  const onPath = new Map(chain.map((c) => [c.id, c.t]));

  // Start from the innermost opaque slide that fills the view; nothing behind it shows.
  let top = chain[chain.length - 1]!;
  let ground = scene.meta.background;
  let coverage = 0;
  for (const c of chain) {
    const s = scene.slide(c.id);
    if (!s || !covers(c.t, s.w, s.h, vw, vh)) continue;
    coverage = Math.min((s.w * c.t.scale) / vw, (s.h * c.t.scale) / vh);
    if (isOpaque(s.fill)) {
      top = c;
      ground = s.fill;
      break;
    }
  }
  if (o.ground !== false) {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, vw, vh);
  }
  const inSlide = scene.get(top.id)?.type === 'slide';
  const gridAlpha = inSlide ? Math.min(1, Math.max(0, (coverage - 1.3) / 2)) : 1;
  if (o.grid && scene.meta.grid) o.grid.draw(ctx, scene, cam, view, vw, vh, gridAlpha, ground);

  const visit = (id: string, px: Transform) => {
    const node = scene.get(id);
    if (!node) return;
    if (node.type !== 'sector') {
      const sw = node.w * px.scale;
      const sh = node.h * px.scale;
      if (Math.max(sw, sh) < 1.5) return;
      const r = Math.hypot(sw, sh) / 2 + 40;
      if (px.x + r > 0 && px.x - r < vw && px.y + r > 0 && px.y - r < vh) {
        const item: DrawItem = { node, t: px, sw, sh };
        items.push(item);
        if (!(id === top.id && inSlide)) drawNode(ctx, item, o, ground);
      }
    } else if (px.scale < MIN_PX_SCALE) {
      return;
    }
    for (const c of scene.childrenOf(id)) {
      const child = scene.get(c);
      if (child) visit(c, onPath.get(c) ?? compose(px, child));
    }
  };
  visit(top.id, top.t);

  if (o.labels) drawLabels(ctx, items, o.labels, vw, vh);
  return items;
}

function covers(t: Transform, w: number, h: number, vw: number, vh: number): boolean {
  const back = invert(t);
  for (const [x, y] of [[0, 0], [vw, 0], [vw, vh], [0, vh]] as const) {
    const p = apply(back, { x, y });
    if (Math.abs(p.x) > w / 2 || Math.abs(p.y) > h / 2) return false;
  }
  return true;
}

function drawNode(ctx: CanvasRenderingContext2D, item: DrawItem, o: RenderOptions, ground: string) {
  const { node, t } = item;
  if (node.id === o.hiddenId) return;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rot);
  switch (node.type) {
    case 'slide':
      drawSlide(ctx, node, item, o);
      break;
    case 'shape':
      drawShape(ctx, node, item, o);
      break;
    case 'image':
      drawImage(ctx, node, item, o, ground);
      break;
    case 'text':
      drawText(ctx, node, item, o);
      break;
    case 'stroke':
      drawStroke(ctx, node, item);
      break;
  }
  ctx.restore();
}

/** The part of the viewport this node can touch, in its rotated pixel frame. */
function visibleBox(item: DrawItem, vw: number, vh: number) {
  const back: Transform = invert({ ...item.t, scale: 1 });
  const pts = [[0, 0], [vw, 0], [vw, vh], [0, vh]].map(([x, y]) => apply(back, { x: x!, y: y! }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Rectangle path that never hands the canvas coordinates far outside the viewport. */
function boxPath(ctx: CanvasRenderingContext2D, item: DrawItem, radius: number, pad: number, vw: number, vh: number) {
  const hw = item.sw / 2;
  const hh = item.sh / 2;
  ctx.beginPath();
  if (Math.max(item.sw, item.sh) < 8000) {
    ctx.roundRect(-hw, -hh, hw * 2, hh * 2, Math.min(radius, hw, hh));
    return;
  }
  const v = visibleBox(item, vw, vh);
  const m = pad + 8;
  const x0 = Math.max(-hw, v.x0 - m);
  const x1 = Math.min(hw, v.x1 + m);
  const y0 = Math.max(-hh, v.y0 - m);
  const y1 = Math.min(hh, v.y1 + m);
  if (x1 <= x0 || y1 <= y0) return;
  const corner = (cx: boolean, cy: boolean) => (cx && cy ? Math.min(radius, (x1 - x0) / 2, (y1 - y0) / 2) : 0);
  ctx.roundRect(x0, y0, x1 - x0, y1 - y0, [
    corner(x0 === -hw, y0 === -hh),
    corner(x1 === hw, y0 === -hh),
    corner(x1 === hw, y1 === hh),
    corner(x0 === -hw, y1 === hh),
  ]);
}

function drawSlide(ctx: CanvasRenderingContext2D, n: SlideNode, item: DrawItem, o: RenderOptions) {
  const line = Math.min(Math.max(n.strokeWidth * item.t.scale, n.strokeWidth > 0 ? 1 : 0), 400);
  boxPath(ctx, item, 0, line, o.vw, o.vh);
  if (!isClear(n.fill)) {
    ctx.fillStyle = n.fill;
    ctx.fill();
  }
  if (line > 0 && !isClear(n.stroke)) {
    ctx.strokeStyle = n.stroke;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}

function drawShape(ctx: CanvasRenderingContext2D, n: ShapeNode, item: DrawItem, o: RenderOptions) {
  const px = item.t.scale;
  const hw = item.sw / 2;
  const hh = item.sh / 2;
  const line = n.strokeWidth * px;
  const paint = (closed: boolean) => {
    if (closed && !isClear(n.fill)) {
      ctx.fillStyle = n.fill;
      ctx.fill();
    }
    if (line > 0 && !isClear(n.stroke)) {
      ctx.strokeStyle = n.stroke;
      ctx.lineWidth = Math.max(line, 0.6);
      if (n.dash !== 'solid') ctx.lineCap = n.dash === 'dotted' ? 'round' : 'butt';
      ctx.setLineDash(dashFor(n.dash, Math.max(line, 0.6)));
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };
  switch (n.shape) {
    case 'rect':
      boxPath(ctx, item, n.radius * px, line, o.vw, o.vh);
      paint(true);
      break;
    case 'pill':
      boxPath(ctx, item, Math.min(hw, hh), line, o.vw, o.vh);
      paint(true);
      break;
    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      paint(true);
      break;
    case 'diamond':
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      ctx.lineJoin = 'round';
      paint(true);
      break;
    case 'line':
    case 'arrow': {
      const head = n.shape === 'arrow' ? Math.min(line * 4.5, item.sw * 0.6) : 0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw - head * 0.7, 0);
      paint(false);
      if (head > 0) {
        ctx.beginPath();
        ctx.moveTo(hw, 0);
        ctx.lineTo(hw - head, -head * 0.42);
        ctx.lineTo(hw - head, head * 0.42);
        ctx.closePath();
        ctx.fillStyle = n.stroke;
        ctx.fill();
      }
      break;
    }
  }
}

function drawStroke(ctx: CanvasRenderingContext2D, n: StrokeNode, item: DrawItem) {
  const p = n.points;
  if (p.length < 2) return;
  ctx.scale(item.t.scale, item.t.scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = n.stroke;
  ctx.lineWidth = Math.max(n.strokeWidth, 0.6 / item.t.scale);
  ctx.beginPath();
  ctx.moveTo(p[0]!, p[1]!);
  if (p.length === 2) ctx.lineTo(p[0]! + 0.01, p[1]!);
  for (let i = 2; i < p.length - 2; i += 2) {
    ctx.quadraticCurveTo(p[i]!, p[i + 1]!, (p[i]! + p[i + 2]!) / 2, (p[i + 1]! + p[i + 3]!) / 2);
  }
  if (p.length >= 4) ctx.lineTo(p[p.length - 2]!, p[p.length - 1]!);
  ctx.stroke();
}

function drawImage(ctx: CanvasRenderingContext2D, n: ImageNode, item: DrawItem, o: RenderOptions, ground: string) {
  const { sw, sh } = item;
  const asset = o.assets.get(n.assetId);
  if (!asset?.ready) {
    ctx.strokeStyle = isDark(ground) ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    boxPath(ctx, item, 0, 1, o.vw, o.vh);
    ctx.stroke();
    return;
  }
  if (Math.max(sw, sh) < 4000) {
    ctx.drawImage(asset.img, -sw / 2, -sh / 2, sw, sh);
    return;
  }
  // Deep inside an image, draw only the part on screen.
  const v = visibleBox(item, o.vw, o.vh);
  const x0 = Math.max(-sw / 2, v.x0);
  const x1 = Math.min(sw / 2, v.x1);
  const y0 = Math.max(-sh / 2, v.y0);
  const y1 = Math.min(sh / 2, v.y1);
  if (x1 <= x0 || y1 <= y0) return;
  ctx.drawImage(
    asset.img,
    (x0 / sw + 0.5) * asset.w,
    (y0 / sh + 0.5) * asset.h,
    ((x1 - x0) / sw) * asset.w,
    ((y1 - y0) / sh) * asset.h,
    x0,
    y0,
    x1 - x0,
    y1 - y0,
  );
}

function drawText(ctx: CanvasRenderingContext2D, n: TextNode, item: DrawItem, o: RenderOptions) {
  const px = item.t.scale;
  const fontPx = n.fontSize * px;
  if (fontPx > FONT_FADE_TO) return;
  const layout = layoutText(n);
  const lineH = n.fontSize * n.lineHeight;
  const x = n.align === 'left' ? -n.w / 2 : n.align === 'right' ? n.w / 2 : 0;
  const top = -layout.h / 2;
  ctx.scale(px, px);
  ctx.fillStyle = n.color;

  if (fontPx < 2.6) {
    // Too small to read: stand-in bars keep the page's texture and cost almost nothing.
    ctx.globalAlpha = 0.4;
    layout.widths.forEach((w, i) => {
      const left = n.align === 'left' ? x : n.align === 'right' ? x - w : -w / 2;
      ctx.fillRect(left, top + i * lineH + lineH * 0.32, w, n.fontSize * 0.42);
    });
    return;
  }
  if (fontPx > FONT_FADE_FROM) ctx.globalAlpha = 1 - (fontPx - FONT_FADE_FROM) / (FONT_FADE_TO - FONT_FADE_FROM);
  ctx.font = fontCss(n, n.fontSize);
  ctx.textAlign = n.align;
  ctx.textBaseline = 'middle';
  const v = visibleBox(item, o.vw, o.vh);
  layout.lines.forEach((line, i) => {
    const y = top + (i + 0.5) * lineH;
    if ((y + lineH) * px < v.y0 || (y - lineH) * px > v.y1) return;
    ctx.fillText(line, x, y + n.fontSize * 0.04);
  });
}

/** Where a slide's name sits: just above its top-left corner, in the slide's rotated pixel frame. */
export const LABEL_HEIGHT = 18;
export function labelVisible(item: DrawItem): boolean {
  return item.node.type === 'slide' && item.sw > 70 && item.sw < 20000;
}

function drawLabels(ctx: CanvasRenderingContext2D, items: DrawItem[], style: { color: string; font: string }, vw: number, vh: number) {
  for (const item of items) {
    if (!labelVisible(item)) continue;
    const n = item.node as SlideNode;
    ctx.save();
    ctx.translate(item.t.x, item.t.y);
    ctx.rotate(item.t.rot);
    const v = visibleBox(item, vw, vh);
    if (-item.sh / 2 > v.y0 - LABEL_HEIGHT && -item.sw / 2 > v.x0 - item.sw) {
      ctx.beginPath();
      ctx.rect(-item.sw / 2, -item.sh / 2 - LABEL_HEIGHT, item.sw, LABEL_HEIGHT);
      ctx.clip();
      ctx.font = `12px ${style.font}`;
      ctx.fillStyle = style.color;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(n.title, -item.sw / 2, -item.sh / 2 - 5);
    }
    ctx.restore();
  }
}
