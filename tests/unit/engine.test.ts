import { describe, expect, it } from 'vitest';
import { climb, convertCamera, formatZoom, logZoom, poseFor, rehome, sameView, screenFromAnchor, settleCamera } from '@/engine/camera';
import { planFlight } from '@/engine/flight';
import { Scene } from '@/engine/scene';
import { about, angleDelta, apply, compose, invert } from '@/engine/transform';
import { layoutText, refitText } from '@/engine/text';
import type { Camera, Transform } from '@/engine/types';
import { nested, rect, slide, text } from './helpers';

const close = (a: Transform, b: Transform) => {
  expect(a.x).toBeCloseTo(b.x, 8);
  expect(a.y).toBeCloseTo(b.y, 8);
  expect(a.scale).toBeCloseTo(b.scale, 10);
  expect(a.rot).toBeCloseTo(b.rot, 10);
};
const aspect = 1.6;
const settings = { arc: Math.SQRT2, pace: 1 };

describe('transforms', () => {
  const t = { x: 12, y: -7, scale: 0.35, rot: 0.8 };
  it('inverts', () => {
    close(compose(t, invert(t)), { x: 0, y: 0, scale: 1, rot: 0 });
    close(compose(invert(t), t), { x: 0, y: 0, scale: 1, rot: 0 });
  });
  it('keeps the pivot fixed', () => {
    const p = apply(about({ x: 3, y: 4 }, 2.5, 1.1), { x: 3, y: 4 });
    expect(p.x).toBeCloseTo(3);
    expect(p.y).toBeCloseTo(4);
  });
  it('turns the short way round', () => {
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(angleDelta(6.1, 0.1)).toBeCloseTo(0.1 - 6.1 + Math.PI * 2);
  });
});

describe('scene', () => {
  it('relates distant nodes through their common ancestor', () => {
    const s = nested();
    close(compose(s.relative('c', 'd'), s.relative('d', 'c')), { x: 0, y: 0, scale: 1, rot: 0 });
    expect(s.commonAncestor('c', 'd')).toBe('a');
  });
  it('reparents without moving the node', () => {
    const s = nested();
    const before = s.relative('d', 'root');
    s.reparent('d', 'b');
    expect(s.get('d')!.parentId).toBe('b');
    close(s.relative('d', 'root'), before);
  });
  it('will not put a slide inside itself', () => {
    const s = nested();
    s.reparent('a', 'c');
    expect(s.get('a')!.parentId).toBe('root');
  });
  it('removes a whole subtree and its path entries', () => {
    const s = nested();
    s.remove('b');
    expect(s.get('c')).toBeUndefined();
    expect(s.slideOrder).toEqual(['a', 'd']);
  });
  it('drops navigation sectors when saved, and keeps magnification', () => {
    const s = nested();
    const before = s.logScale('c');
    let cam: Camera = { anchorId: 'root', x: 9000, y: 9000, w: 1000, rot: 0 };
    for (let i = 0; i < 60; i++) cam = settleCamera(s, { ...cam, w: cam.w / 3 });
    for (let i = 0; i < 90; i++) cam = settleCamera(s, { ...cam, w: cam.w * 3 });
    expect(s.rootId).not.toBe('root');
    const copy = Scene.from(JSON.parse(JSON.stringify(s.toData())));
    expect([...copy.nodes.values()].filter((n) => n.type === 'sector').map((n) => n.id)).toEqual(['root']);
    expect(copy.logScale('c')).toBeCloseTo(before, 9);
  });
});

describe('camera', () => {
  it('re-anchors without changing what is on screen', () => {
    const s = nested();
    const cam: Camera = { anchorId: 'root', x: 210.2, y: -90.1, w: 3, rot: 0.2 };
    const settled = settleCamera(s, cam);
    expect(settled.anchorId).toBe('b');
    const px = (c: Camera) => compose(screenFromAnchor(c, 1200, 800), s.relative('c', c.anchorId));
    const [p, q] = [px(cam), px(settled)];
    expect(q.x).toBeCloseTo(p.x, 5);
    expect(q.y).toBeCloseTo(p.y, 5);
    expect(q.scale / p.scale).toBeCloseTo(1, 10);
  });
  it('zooms 100 orders of magnitude in and back to where it began', () => {
    const s = nested();
    const home: Camera = { anchorId: 'root', x: 777, y: 555, w: 800, rot: 0 };
    let cam = home;
    for (let i = 0; i < 200; i++) cam = settleCamera(s, { ...cam, w: cam.w / Math.sqrt(10) });
    expect(logZoom(s, cam)).toBeCloseTo(100 + logZoom(s, home), 6);
    expect(cam.w).toBeGreaterThan(0.1);
    expect(Math.abs(cam.x)).toBeLessThan(1e6);
    for (let i = 0; i < 200; i++) cam = settleCamera(s, { ...cam, w: cam.w * Math.sqrt(10) });
    expect(sameView(s, cam, home, 1e-6)).toBe(true);
    expect(s.nodes.size).toBeLessThan(12);
  });
  it('leaves a node before that node is deleted', () => {
    const s = nested();
    const cam = poseFor(s, 'c', aspect)!;
    const doomed = new Set(['b', 'c']);
    const safe = rehome(s, cam, (id) => doomed.has(id));
    expect(safe.anchorId).toBe('a');
    expect(sameView(s, cam, safe, 1e-6)).toBe(true);
  });
  it('reads magnification plainly', () => {
    expect(formatZoom(0)).toBe('1×');
    expect(formatZoom(Math.log10(150))).toBe('150×');
    expect(formatZoom(Math.log10(25000))).toBe('25k×');
    expect(formatZoom(6)).toBe('1M×');
    expect(formatZoom(-1)).toBe('0.1×');
    expect(formatZoom(12)).toBe('10¹²×');
    expect(formatZoom(-9.3)).toBe('5.0×10⁻¹⁰');
    expect(formatZoom(2)).toBe('100×');
    expect(formatZoom(1)).toBe('10×');
  });
});

describe('flight', () => {
  /** Largest visual step between consecutive samples: pan in view widths plus log zoom. */
  function roughness(s: Scene, from: Camera, to: Camera, n = 2000) {
    const f = planFlight(s, from, to, settings);
    let worst = 0;
    let prev = f.at(0);
    for (let i = 1; i <= n; i++) {
      const cur = f.at(i / n);
      const c = convertCamera(s, prev, cur.anchorId);
      const step = Math.hypot(c.x - cur.x, c.y - cur.y) / Math.min(c.w, cur.w) + Math.abs(Math.log(c.w / cur.w)) + Math.abs(angleDelta(c.rot, cur.rot));
      expect(Number.isFinite(step)).toBe(true);
      worst = Math.max(worst, step);
      prev = cur;
    }
    return { worst: worst * n, length: f.length, seconds: f.seconds };
  }

  it('starts and lands exactly', () => {
    const s = nested();
    const from = poseFor(s, 'c', aspect)!;
    const to = poseFor(s, 'd', aspect)!;
    const f = planFlight(s, from, to, settings);
    expect(f.at(0)).toEqual(from);
    expect(f.at(1)).toEqual(to);
    expect(sameView(s, f.at(1e-7), from, 1e-4)).toBe(true);
    expect(sameView(s, f.at(1 - 1e-7), to, 1e-4)).toBe(true);
  });
  it.each([0.2, 1e-2, 1e-5, 1e-9, 1e-14, 1e-30])('is smooth with slides nested at scale %s', (scale) => {
    const s = nested(scale);
    for (const [a, b] of [['c', 'd'], ['a', 'c'], ['c', 'a'], ['b', 'd'], ['d', 'b']] as const) {
      const r = roughness(s, poseFor(s, a, aspect)!, poseFor(s, b, aspect)!);
      // Speed is bounded by path length; a cut or jitter would show up as a far larger step.
      expect(r.worst).toBeLessThan(6 * (r.length + Math.PI));
    }
  });
  it('is smooth between two tiny slides far apart', () => {
    const s = Scene.empty();
    s.insert(slide('l', 'root', { x: -400, scale: 1e-13 }));
    s.insert(slide('r', 'root', { x: 400, y: 33, scale: 3e-12 }));
    const r = roughness(s, poseFor(s, 'l', aspect)!, poseFor(s, 'r', aspect)!, 4000);
    expect(r.worst).toBeLessThan(6 * (r.length + Math.PI));
  });
  it('handles standing still, pure zoom and pure rotation', () => {
    const s = nested();
    const a = poseFor(s, 'a', aspect)!;
    expect(planFlight(s, a, a, settings).seconds).toBe(0);
    const zoomed = planFlight(s, a, { ...a, w: a.w / 100 }, settings);
    expect(zoomed.at(0.5).w).toBeCloseTo(a.w / 10, 6);
    const turned = planFlight(s, a, { ...a, rot: 1 }, settings);
    expect(turned.seconds).toBeGreaterThan(0);
    expect(turned.at(0.5).rot).toBeCloseTo(0.5);
  });
  it('climbs without touching the scene', () => {
    const s = nested();
    const size = s.nodes.size;
    climb(s, { anchorId: 'c', x: 0, y: 0, w: 1e12, rot: 0 });
    expect(s.nodes.size).toBe(size);
  });
});

describe('text', () => {
  it('wraps at the box and keeps explicit breaks', () => {
    const t = text('t', 'root', { text: 'one two three four\nfive', wrap: true, w: 120 });
    const l = layoutText(t);
    expect(l.lines.length).toBeGreaterThan(2);
    expect(l.lines.at(-1)).toBe('five');
    expect(l.lines.join(' ')).toBe('one two three four five');
    expect(Math.max(...l.widths)).toBeLessThanOrEqual(120);
  });
  it('does not break at a no-break space', () => {
    const l = layoutText(text('t', 'root', { text: 'about 50\u00a0um', wrap: true, w: 100 }));
    expect(l.lines).toEqual(['about', '50\u00a0um']);
  });
  it('breaks a word that is longer than the box', () => {
    const l = layoutText(text('t', 'root', { text: 'incomprehensibilities', wrap: true, w: 90 }));
    expect(l.lines.length).toBeGreaterThan(1);
    expect(l.lines.join('')).toBe('incomprehensibilities');
  });
  it('keeps the top-left corner when left-aligned text grows', () => {
    const t = text('t', 'root', { rot: 0.4, scale: 2 });
    const first = { ...t, ...refitText(t) };
    const next = { ...first, text: 'Hello there\nagain' };
    const grown = { ...next, ...refitText(next) };
    const corner = (n: typeof t) => apply(n, { x: -n.w / 2, y: -n.h / 2 });
    expect(corner(grown).x).toBeCloseTo(corner(first).x, 6);
    expect(corner(grown).y).toBeCloseTo(corner(first).y, 6);
  });
});

it('keeps stacking order through a save', () => {
  const s = nested();
  s.insert(rect('r1', 'a'), 0);
  s.insert(rect('r2', 'a'));
  const copy = Scene.from(s.toData());
  expect(copy.childrenOf('a')).toEqual(['r1', 'b', 'd', 'r2']);
});
