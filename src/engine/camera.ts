import { SECTOR_SCALE, type Scene } from './scene';
import { angleDelta, compose, invert } from './transform';
import type { Camera, Transform } from './types';

/** Past this the transforms themselves would leave float64 range. */
export const MAX_LOG_ZOOM = 120;
export const SLIDE_MARGIN = 1.12;
/** Visible width, in first-root units, that reads as 1x: a full-size slide with its margin. */
export const BASE_WIDTH = 1600 * SLIDE_MARGIN;

const DESCEND_BELOW = 0.6;
const SLIDE_ASCEND_ABOVE = 1.6;
const SECTOR_ASCEND_ABOVE = 6;
const CREATE_BELOW = 0.5;
const MAX_DRIFT = 1e5;

export function convertCamera(scene: Scene, cam: Camera, anchorId: string): Camera {
  if (cam.anchorId === anchorId) return { ...cam };
  const t = compose(scene.relative(cam.anchorId, anchorId), { x: cam.x, y: cam.y, scale: cam.w, rot: cam.rot });
  return { anchorId, x: t.x, y: t.y, w: t.scale, rot: t.rot };
}

/**
 * log10 of the magnification: 0 is 1x, 3 is 1000x. Measured on the largest 16:9 frame that
 * fits the view, so a slide reads the same in a tall window as in a wide one.
 */
export function logZoom(scene: Scene, cam: Camera, aspect = 16 / 9): number {
  const w = cam.w * Math.min(1, 16 / 9 / aspect);
  return Math.log10(BASE_WIDTH) - scene.logScale(cam.anchorId) - Math.log10(w);
}

function ascend(scene: Scene, cam: Camera): Camera | null {
  const node = scene.get(cam.anchorId);
  if (!node?.parentId) return null;
  const limit = node.type === 'slide' ? SLIDE_ASCEND_ABOVE * node.w : SECTOR_ASCEND_ABOVE * node.w;
  const outside =
    node.type === 'slide'
      ? Math.abs(cam.x) > node.w * 0.6 || Math.abs(cam.y) > node.h * 0.6
      : Math.max(Math.abs(cam.x), Math.abs(cam.y)) > MAX_DRIFT;
  return cam.w > limit || outside ? convertCamera(scene, cam, node.parentId) : null;
}

/** Climbs to the frame that suits the camera's width, without changing the scene. */
export function climb(scene: Scene, cam: Camera): Camera {
  let cur = cam;
  for (;;) {
    const up = ascend(scene, cur);
    if (!up) return cur;
    cur = up;
  }
}

/**
 * Re-anchors the camera so its numbers stay near 1 at any depth: dives into the slide or
 * sector under it, creates a sector in empty space, or wraps the root when zooming out.
 * The view on screen does not change.
 */
export function settleCamera(scene: Scene, start: Camera): Camera {
  let cam = start;
  for (let guard = 0; guard < 400; guard++) {
    const up = ascend(scene, cam);
    if (up) {
      const left = cam.anchorId;
      cam = up;
      scene.pruneSector(left);
      continue;
    }
    const root = scene.get(cam.anchorId);
    if (root && !root.parentId && cam.w > SECTOR_ASCEND_ABOVE * root.w) {
      cam = convertCamera(scene, cam, scene.wrapRoot());
      continue;
    }
    const child = frameUnder(scene, cam);
    if (child) {
      cam = convertCamera(scene, cam, child);
      continue;
    }
    if (cam.w < CREATE_BELOW) {
      cam = convertCamera(scene, cam, scene.addSector(cam.anchorId, { x: cam.x, y: cam.y, scale: SECTOR_SCALE, rot: 0 }));
      continue;
    }
    break;
  }
  return cam;
}

function frameUnder(scene: Scene, cam: Camera): string | null {
  const kids = scene.childrenOf(cam.anchorId);
  for (let i = kids.length - 1; i >= 0; i--) {
    const n = scene.get(kids[i]);
    if (n?.type !== 'slide' && n?.type !== 'sector') continue;
    const local = compose(invert(n), { x: cam.x, y: cam.y, scale: cam.w, rot: cam.rot });
    if (local.scale < DESCEND_BELOW * n.w && Math.abs(local.x) < n.w / 2 && Math.abs(local.y) < n.h / 2) return n.id;
  }
  return null;
}

/** Camera that fits a node, with the node upright. */
export function poseFor(scene: Scene, id: string, aspect: number, margin = SLIDE_MARGIN): Camera | null {
  const n = scene.get(id);
  if (!n?.parentId) return null;
  const w = Math.max(n.w, n.h * aspect) * n.scale * margin;
  return { anchorId: n.parentId, x: n.x, y: n.y, w, rot: n.rot };
}

/** Moves the camera out of anything about to be deleted. */
export function rehome(scene: Scene, cam: Camera, doomed: (id: string) => boolean): Camera {
  let target: string | null = null;
  for (const n of scene.lineage(cam.anchorId)) if (doomed(n.id)) target = n.parentId;
  return target ? convertCamera(scene, cam, target) : cam;
}

export function sameView(scene: Scene, a: Camera, b: Camera, tolerance = 0.01): boolean {
  if (!scene.get(a.anchorId) || !scene.get(b.anchorId)) return false;
  const c = convertCamera(scene, a, b.anchorId);
  return (
    Math.hypot(c.x - b.x, c.y - b.y) < b.w * tolerance &&
    Math.abs(Math.log(c.w / b.w)) < tolerance &&
    Math.abs(angleDelta(c.rot, b.rot)) < tolerance
  );
}

/** Maps anchor space to CSS pixels. */
export function screenFromAnchor(cam: Camera, vw: number, vh: number): Transform {
  return compose({ x: vw / 2, y: vh / 2, scale: vw, rot: 0 }, invert({ x: cam.x, y: cam.y, scale: cam.w, rot: cam.rot }));
}

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** A magnification split so that the exponent can be set as a real superscript. */
export function zoomParts(log: number): { text: string; exp: string; tail: '×' | '' } {
  if (!Number.isFinite(log)) return { text: '1', exp: '', tail: '×' };
  if (log >= 9 || log < -3) {
    let e = Math.floor(log + 1e-9);
    let m = 10 ** (log - e);
    if (m >= 9.95) [e, m] = [e + 1, 1];
    const round = m < 1.05;
    return { text: round ? '10' : `${m.toFixed(1)}×10`, exp: String(e).replace('-', '−'), tail: round ? '×' : '' };
  }
  const v = 10 ** log;
  const units: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, '']];
  for (const [size, unit] of units) {
    if (v >= size * 0.9995) {
      const q = v / size;
      return { text: `${q >= 99.95 ? q.toFixed(0) : q >= 9.95 ? trim(q.toFixed(1)) : trim(q.toFixed(2))}${unit}`, exp: '', tail: '×' };
    }
  }
  return { text: String(Number(v.toPrecision(2))), exp: '', tail: '×' };
}

/** Plain-text magnification, for titles and labels. */
export function formatZoom(log: number): string {
  const { text, exp, tail } = zoomParts(log);
  return `${text}${exp.replace('−', '⁻').replace(/\d/g, (d) => SUPER[Number(d)]!)}${tail}`;
}

const trim = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** The slide the camera comes closest to framing, or null when it is out on its own. */
export function nearestSlide(scene: Scene, cam: Camera, aspect: number): string | null {
  let best: string | null = null;
  let score = 1.2;
  for (const id of scene.slideOrder) {
    const pose = poseFor(scene, id, aspect);
    if (!pose) continue;
    const c = convertCamera(scene, cam, pose.anchorId);
    const d = Math.hypot(c.x - pose.x, c.y - pose.y) / Math.max(c.w, pose.w) + Math.abs(Math.log(c.w / pose.w));
    if (d < score) [best, score] = [id, d];
  }
  return best;
}
