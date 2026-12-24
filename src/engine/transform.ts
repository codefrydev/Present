import type { Point, Transform } from './types';

export const IDENTITY: Readonly<Transform> = Object.freeze({ x: 0, y: 0, scale: 1, rot: 0 });

/** Expresses `child` (given in parent's space) in the space that `parent` is given in. */
export function compose(parent: Transform, child: Transform): Transform {
  const p = apply(parent, child);
  return { x: p.x, y: p.y, scale: parent.scale * child.scale, rot: parent.rot + child.rot };
}

export function apply(t: Transform, p: Point): Point {
  if (t.rot === 0) return { x: t.x + p.x * t.scale, y: t.y + p.y * t.scale };
  const c = Math.cos(t.rot);
  const s = Math.sin(t.rot);
  return { x: t.x + (p.x * c - p.y * s) * t.scale, y: t.y + (p.x * s + p.y * c) * t.scale };
}

export function invert(t: Transform): Transform {
  const k = 1 / t.scale;
  const c = Math.cos(t.rot);
  const s = Math.sin(t.rot);
  return { x: -(t.x * c + t.y * s) * k, y: (t.x * s - t.y * c) * k, scale: k, rot: -t.rot };
}

export function rotate(p: Point, a: number): Point {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** Rotation and uniform scale about a fixed point. */
export function about(pivot: Point, scale: number, rot: number): Transform {
  const r = rotate(pivot, rot);
  return { x: pivot.x - r.x * scale, y: pivot.y - r.y * scale, scale, rot };
}

/** Signed difference b - a wrapped to (-PI, PI]. */
export function angleDelta(a: number, b: number): number {
  const d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d <= -Math.PI) return d + Math.PI * 2;
  return d;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function distToSegmentSq(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  return (p.x - (a.x + t * dx)) ** 2 + (p.y - (a.y + t * dy)) ** 2;
}
