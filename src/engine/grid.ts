import { isDark } from './color';
import type { Scene } from './scene';
import { apply, compose, invert, rotate } from './transform';
import type { Camera, Transform } from './types';

/**
 * Remembers where the grid's origin and unit are, so lines stay continuous when the camera
 * moves from one anchor frame to another.
 */
export class GridFrame {
  private anchorId = '';
  private t: Transform = { x: 0, y: 0, scale: 100, rot: 0 };

  private follow(scene: Scene, cam: Camera): Transform {
    if (this.anchorId !== cam.anchorId) {
      if (scene.get(this.anchorId)) this.t = compose(scene.relative(this.anchorId, cam.anchorId), this.t);
      this.anchorId = cam.anchorId;
    }
    const shift = Math.floor(Math.log10(cam.w / 6 / this.t.scale));
    const scale = Number.isFinite(shift) ? this.t.scale * 10 ** shift : cam.w / 6;
    // Slide the origin along the grid to the crossing nearest the camera, two decades up so
    // that coarser lines keep their phase too.
    const step = scale * 100;
    const local = rotate({ x: cam.x - this.t.x, y: cam.y - this.t.y }, -this.t.rot);
    const snapped = rotate({ x: Math.round(local.x / step) * step, y: Math.round(local.y / step) * step }, this.t.rot);
    this.t = { x: this.t.x + snapped.x, y: this.t.y + snapped.y, scale, rot: this.t.rot };
    return this.t;
  }

  draw(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, view: Transform, vw: number, vh: number, alpha: number, ground: string) {
    const t = this.follow(scene, cam);
    if (alpha <= 0.01) return;
    const frame = compose(view, t); // grid units -> pixels
    const back = invert(frame);
    const corners = [[0, 0], [vw, 0], [vw, vh], [0, vh]].map(([x, y]) => apply(back, { x: x!, y: y! }));
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const rgb = isDark(ground) ? '190,210,220' : '40,70,90';

    // Unit lines fade in as they spread apart, and are at full strength by the time they
    // become the next decade's coarse lines. Nothing pops at the hand-over.
    const spread = Math.min(1, Math.max(0, Math.log10((frame.scale * 6) / vw) + 1));
    const rule = (step: number, strength: number) => {
      if (strength * alpha < 0.008) return;
      const fine = step === 1;
      ctx.beginPath();
      for (let i = Math.ceil(x0 / step); i * step <= x1; i++) {
        if (fine && i % 10 === 0) continue;
        const a = apply(frame, { x: i * step, y: y0 });
        const b = apply(frame, { x: i * step, y: y1 });
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      for (let i = Math.ceil(y0 / step); i * step <= y1; i++) {
        if (fine && i % 10 === 0) continue;
        const a = apply(frame, { x: x0, y: i * step });
        const b = apply(frame, { x: x1, y: i * step });
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = `rgba(${rgb},${(strength * alpha).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    rule(1, 0.14 * spread);
    rule(10, 0.14);
  }
}
