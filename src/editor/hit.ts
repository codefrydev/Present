import { LABEL_HEIGHT, labelVisible, type DrawItem } from '@/engine/render';
import { apply, distToSegmentSq, invert } from '@/engine/transform';
import type { Point, SceneNode, Transform } from '@/engine/types';

export interface Hit {
  item: DrawItem;
  /** 'ground' is the inside of a slide so large that it works as the canvas itself. */
  part: 'body' | 'ground';
}

/** A slide filling this much of the view is somewhere you are, not something you grab. */
const GROUND_SHARE = 0.6;

export function hitTest(items: readonly DrawItem[], p: Point, vw: number, vh: number, slop: number): Hit | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!;
    const { node, t, sw, sh } = item;
    const q = apply(invert({ ...t, scale: 1 }), p); // pixels, in the node's own axes
    const [hw, hh] = [sw / 2, sh / 2];
    const inside = Math.abs(q.x) <= hw && Math.abs(q.y) <= hh;
    switch (node.type) {
      case 'slide': {
        const onLabel = labelVisible(item) && q.y < -hh && q.y > -hh - LABEL_HEIGHT && q.x > -hw && q.x < -hw + Math.min(sw, 12 + node.title.length * 7);
        const onEdge = Math.abs(q.x) <= hw + slop && Math.abs(q.y) <= hh + slop && (Math.abs(q.x) >= hw - slop || Math.abs(q.y) >= hh - slop);
        if (onLabel || onEdge) return { item, part: 'body' };
        if (inside) return { item, part: sw > vw * GROUND_SHARE || sh > vh * GROUND_SHARE ? 'ground' : 'body' };
        break;
      }
      case 'shape':
        if (node.shape === 'line' || node.shape === 'arrow') {
          const reach = Math.max(slop, (node.strokeWidth * t.scale) / 2 + 3);
          if (distToSegmentSq(q, { x: -hw, y: 0 }, { x: hw, y: 0 }) <= reach * reach) return { item, part: 'body' };
        } else if (node.shape === 'ellipse') {
          if ((q.x / (hw + 2)) ** 2 + (q.y / (hh + 2)) ** 2 <= 1) return { item, part: 'body' };
        } else if (node.shape === 'diamond') {
          if (Math.abs(q.x) / (hw + 2) + Math.abs(q.y) / (hh + 2) <= 1) return { item, part: 'body' };
        } else if (inside) return { item, part: 'body' };
        break;
      case 'stroke': {
        if (Math.abs(q.x) > hw + slop || Math.abs(q.y) > hh + slop) break;
        const reach = Math.max(slop, (node.strokeWidth * t.scale) / 2 + 3);
        const at = (k: number): Point => ({ x: node.points[k]! * t.scale, y: node.points[k + 1]! * t.scale });
        for (let k = 0; k < node.points.length; k += 2) {
          const a = at(k);
          const b = k + 3 < node.points.length ? at(k + 2) : a;
          if (distToSegmentSq(q, a, b) <= reach * reach) return { item, part: 'body' };
        }
        break;
      }
      default:
        if (Math.abs(q.x) <= hw + 2 && Math.abs(q.y) <= hh + 2) return { item, part: 'body' };
    }
  }
  return null;
}

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'start' | 'end' | 'rotate';
export interface Handle {
  id: HandleId;
  at: Point;
  /** Which way it pulls, in the box's own axes. */
  dir: Point;
}

const DIRS: Record<Exclude<HandleId, 'start' | 'end' | 'rotate'>, Point> = {
  nw: { x: -1, y: -1 }, n: { x: 0, y: -1 }, ne: { x: 1, y: -1 }, e: { x: 1, y: 0 },
  se: { x: 1, y: 1 }, s: { x: 0, y: 1 }, sw: { x: -1, y: 1 }, w: { x: -1, y: 0 },
};
const CORNERS = ['nw', 'ne', 'se', 'sw'] as const;
const ROTATE_GAP = 26;

/** Handles for a box of w by h units placed on screen by t. */
export function handlesFor(node: SceneNode | null, w: number, h: number, t: Transform): Handle[] {
  const at = (x: number, y: number) => apply(t, { x: (x * w) / 2, y: (y * h) / 2 });
  if (node?.type === 'shape' && (node.shape === 'line' || node.shape === 'arrow')) {
    return [
      { id: 'start', at: at(-1, 0), dir: { x: -1, y: 0 } },
      { id: 'end', at: at(1, 0), dir: { x: 1, y: 0 } },
    ];
  }
  const [pw, ph] = [w * t.scale, h * t.scale];
  const ids: (keyof typeof DIRS)[] = [...CORNERS];
  if (node?.type === 'text' && ph > 14) ids.push('e', 'w');
  if (node?.type === 'shape') {
    if (pw > 44) ids.push('n', 's');
    if (ph > 44) ids.push('e', 'w');
  }
  const out: Handle[] = ids.map((id) => ({ id, at: at(DIRS[id].x, DIRS[id].y), dir: DIRS[id] }));
  const top = at(0, -1);
  out.push({ id: 'rotate', at: { x: top.x + Math.sin(t.rot) * ROTATE_GAP, y: top.y - Math.cos(t.rot) * ROTATE_GAP }, dir: { x: 0, y: -1 } });
  return out;
}

export function hitHandle(handles: Handle[], p: Point, reach: number): Handle | null {
  let best: Handle | null = null;
  let gap = reach;
  for (const h of handles) {
    const d = Math.hypot(h.at.x - p.x, h.at.y - p.y);
    if (d < gap) [best, gap] = [h, d];
  }
  return best;
}

export function cursorFor(h: Handle, rot: number): string {
  if (h.id === 'rotate') return 'grab';
  if (h.id === 'start' || h.id === 'end') return 'move';
  const a = Math.atan2(h.dir.y, h.dir.x) + rot;
  const k = ((Math.round((a / Math.PI) * 4) % 4) + 4) % 4;
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][k]!;
}
