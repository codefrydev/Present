import { apply, rotate } from '@/engine/transform';
import type { Point, SceneNode, Transform } from '@/engine/types';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const corners = (n: Pick<SceneNode, 'w' | 'h'>, t: Transform): Point[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => apply(t, { x: (sx! * n.w) / 2, y: (sy! * n.h) / 2 }));

/** Bounds of some points, measured along axes turned by `angle`. */
export function boundsOf(points: Point[], angle = 0): Box {
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of points) {
    const q = angle ? rotate(p, -angle) : p;
    box.x0 = Math.min(box.x0, q.x);
    box.x1 = Math.max(box.x1, q.x);
    box.y0 = Math.min(box.y0, q.y);
    box.y1 = Math.max(box.y1, q.y);
  }
  return box;
}

export const shift = (b: Box, dx: number, dy: number): Box => ({ x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy });
export const touches = (a: Box, b: Box) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

export interface Guide {
  a: Point;
  b: Point;
}

/**
 * Nudges a moving box so an edge or centre lines up with another box. Everything is in
 * pixels along the same axes.
 */
export function snapBox(moving: Box, others: Box[], reach: number): { dx: number; dy: number; guides: Guide[] } {
  const stops = (lo: number, hi: number) => [lo, (lo + hi) / 2, hi];
  const best = (axis: 'x' | 'y') => {
    let d = 0;
    let gap = reach;
    const [lo, hi] = axis === 'x' ? (['x0', 'x1'] as const) : (['y0', 'y1'] as const);
    for (const o of others) {
      for (const s of stops(o[lo], o[hi])) {
        for (const m of stops(moving[lo], moving[hi])) {
          if (Math.abs(s - m) < gap) [d, gap] = [s - m, Math.abs(s - m)];
        }
      }
    }
    return d;
  };
  const dx = best('x');
  const dy = best('y');
  const at = shift(moving, dx, dy);
  const guides: Guide[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  for (const x of stops(at.x0, at.x1)) {
    const hits = others.filter((o) => stops(o.x0, o.x1).some((s) => near(s, x)));
    if (hits.length) guides.push({ a: { x, y: Math.min(at.y0, ...hits.map((h) => h.y0)) }, b: { x, y: Math.max(at.y1, ...hits.map((h) => h.y1)) } });
  }
  for (const y of stops(at.y0, at.y1)) {
    const hits = others.filter((o) => stops(o.y0, o.y1).some((s) => near(s, y)));
    if (hits.length) guides.push({ a: { x: Math.min(at.x0, ...hits.map((h) => h.x0)), y }, b: { x: Math.max(at.x1, ...hits.map((h) => h.x1)), y } });
  }
  return { dx, dy, guides };
}

/** Ramer-Douglas-Peucker: drops points that lie within `tolerance` of the line they sit on. */
export function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const a = points[i]!;
    const b = points[j]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let far = 0;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const p = points[k]!;
      const d = len < 1e-9 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
      if (d > far) [far, at] = [d, k];
    }
    if (far > tolerance && at > 0) {
      keep[at] = 1;
      stack.push([i, at], [at, j]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
