import { climb } from './camera';
import type { Scene } from './scene';
import { angleDelta, apply, clamp } from './transform';
import type { Camera, FlightSettings } from './types';

/**
 * Smooth zoom-and-pan after van Wijk & Nuij (2003), worked in logarithms.
 *
 * Positions are measured from whichever end of the flight is nearer, in that end's own
 * frame. A slide a trillion times smaller than its surroundings is therefore approached
 * with full precision, instead of through one shared coordinate space.
 */
export interface Flight {
  /** Path length; 0 when the two views coincide. */
  length: number;
  seconds: number;
  /** p runs from 0 to 1. */
  at(p: number): Camera;
}

const lnCosh = (x: number) => Math.abs(x) + Math.log1p(Math.exp(-2 * Math.abs(x))) - Math.LN2;
const lnSinh = (x: number) => (x <= 0 ? -Infinity : x + Math.log(-Math.expm1(-2 * x)) - Math.LN2);

export function planFlight(scene: Scene, from: Camera, to: Camera, settings: FlightSettings): Flight {
  const rho = clamp(settings.arc, 0.5, 2.5);
  const rho2 = rho * rho;
  const lca = scene.commonAncestor(from.anchorId, to.anchorId);
  const tA = scene.toAncestor(from.anchorId, lca);
  const tB = scene.toAncestor(to.anchorId, lca);
  const a = apply(tA, from);
  const b = apply(tB, to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const heading = Math.atan2(dy, dx);

  const lnScaleA = Math.log(tA.scale);
  const lnScaleB = Math.log(tB.scale);
  const lnW0 = Math.log(from.w) + lnScaleA;
  const lnW1 = Math.log(to.w) + lnScaleB;
  const turn = angleDelta(tA.rot + from.rot, tB.rot + to.rot);

  const lnD = Math.log(d);
  const still = d === 0 || lnD < Math.min(lnW0, lnW1) - 25;
  let r0 = 0;
  let r1 = 0;
  let length: number;
  if (still) {
    length = Math.abs(lnW1 - lnW0) / rho;
  } else {
    const p = lnW0 - Math.log(rho2) - lnD;
    const q = lnW1 - Math.log(rho2) - lnD;
    r0 = -Math.asinh((Math.exp(2 * q - p) - Math.exp(p) + Math.exp(-p)) / 2);
    r1 = -Math.asinh((Math.exp(q) - Math.exp(2 * p - q) - Math.exp(-q)) / 2);
    length = Math.max(0, (r1 - r0) / rho);
  }

  // A pure rotation has no path length but still needs time to turn.
  const effort = length + Math.abs(turn) * 0.6;
  const seconds = effort < 1e-6 ? 0 : clamp(0.45 + effort * 0.34, 0.5, 4.2) * clamp(settings.pace, 0.25, 4);

  const at = (progress: number): Camera => {
    if (progress <= 0) return { ...from };
    if (progress >= 1) return { ...to };
    let lnW: number;
    let gone = 0; // distance from the start, in current view widths
    let left = 0; // distance to the end, in current view widths
    if (still) {
      lnW = lnW0 + (lnW1 - lnW0) * progress;
    } else {
      const s = progress * length;
      const z = r0 + rho * s;
      lnW = lnW0 + lnCosh(r0) - lnCosh(z);
      gone = Math.exp(lnSinh(rho * s) - lnCosh(r0)) / rho2;
      left = Math.exp(lnSinh(rho * (length - s)) - lnCosh(r1)) / rho2;
    }
    const nearStart = still ? progress < 0.5 : gone < left;
    if (nearStart) {
      const w = Math.exp(lnW - lnScaleA);
      const dir = heading - tA.rot;
      return climb(scene, {
        anchorId: from.anchorId,
        x: from.x + Math.cos(dir) * gone * w,
        y: from.y + Math.sin(dir) * gone * w,
        w,
        rot: from.rot + turn * progress,
      });
    }
    const w = Math.exp(lnW - lnScaleB);
    const dir = heading - tB.rot;
    return climb(scene, {
      anchorId: to.anchorId,
      x: to.x - Math.cos(dir) * left * w,
      y: to.y - Math.sin(dir) * left * w,
      w,
      rot: to.rot - turn * (1 - progress),
    });
  };
  return { length, seconds, at };
}

export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
