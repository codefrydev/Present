import { poseFor, sameView } from './camera';
import type { AssetCache } from './assets';
import type { Scene } from './scene';
import type { Point } from './types';
import { View } from './view';

export interface PlayerOptions {
  /** Tap or click left third / right two-thirds to step. */
  tapToStep?: boolean;
  /** Let the wheel zoom the canvas. Off where the page itself should scroll. */
  wheel?: boolean;
  onSlide?: (index: number) => void;
  onTouch?: () => void;
}

/** Turns wheel events from mice, trackpads and pinches into a zoom factor. */
export function wheelFactor(e: WheelEvent): number {
  const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
  const d = Math.max(-300, Math.min(300, e.deltaY * unit));
  return Math.exp(-d * (e.ctrlKey ? 0.012 : 0.0022));
}

/** Shows a deck: steps between slides, and lets the viewer wander off and come back. */
export class Player {
  readonly view: View;
  index = 0;
  private readonly pointers = new Map<number, Point>();
  private down: { p: Point; time: number; home: boolean; moved: boolean } | null = null;
  private readonly abort = new AbortController();

  constructor(readonly canvas: HTMLCanvasElement, scene: Scene, assets?: AssetCache, private readonly o: PlayerOptions = {}) {
    this.view = new View(canvas, scene, {}, assets);
    this.view.onResize = () => this.refit();
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, opt: AddEventListenerOptions = {}) =>
      canvas.addEventListener(type, fn, { ...opt, signal: this.abort.signal });
    canvas.style.touchAction = o.wheel === false ? 'pan-y' : 'none';
    on('pointerdown', this.onDown);
    on('pointermove', this.onMove);
    on('pointerup', this.onUp);
    on('pointercancel', this.onCancel);
    if (o.wheel !== false) {
      on('wheel', (e) => {
        e.preventDefault();
        this.wheel(e);
      }, { passive: false });
    }
  }

  destroy() {
    this.abort.abort();
    this.view.destroy();
  }

  /** Zooms at the pointer. Called directly by hosts that decide for themselves when to. */
  wheel(e: WheelEvent) {
    this.o.onTouch?.();
    this.wasHome = false;
    this.view.zoomAt(this.local(e), wheelFactor(e));
  }

  get slides(): readonly string[] {
    return this.view.scene.slideOrder;
  }

  get atHome(): boolean {
    const id = this.slides[this.index];
    const pose = id ? poseFor(this.view.scene, id, this.view.aspect) : null;
    return pose !== null && sameView(this.view.scene, this.view.cam, pose, 0.03);
  }

  private wasHome = true;
  private refit() {
    // The size already changed, so ask whether we were home before it did.
    if (this.view.flying || this.wasHome) this.show(this.index, false);
  }

  show(index: number, fly = true) {
    const id = this.slides[index];
    if (!id) return;
    const changed = index !== this.index;
    this.index = index;
    this.wasHome = true;
    if (fly) this.view.flyToNode(id);
    else this.view.jumpToNode(id);
    if (changed) this.o.onSlide?.(index);
  }

  step(by: number) {
    this.show(Math.max(0, Math.min(this.slides.length - 1, this.index + by)));
  }

  /** Pulls back until every slide on the path is in view. */
  overview() {
    const { scene } = this.view;
    const ids = scene.topmost(this.slides);
    if (ids.length === 0) return;
    const lca = ids.map((id) => scene.get(id)!.parentId!).reduce((a, b) => scene.commonAncestor(a, b));
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const id of ids) {
      const n = scene.get(id)!;
      const t = scene.toAncestor(id, lca);
      const r = Math.hypot(n.w, n.h) / 2;
      const c = Math.abs(Math.cos(t.rot));
      const s = Math.abs(Math.sin(t.rot));
      const hx = Math.min(r, (n.w * c + n.h * s) / 2) * t.scale;
      const hy = Math.min(r, (n.w * s + n.h * c) / 2) * t.scale;
      [x0, y0, x1, y1] = [Math.min(x0, t.x - hx), Math.min(y0, t.y - hy), Math.max(x1, t.x + hx), Math.max(y1, t.y + hy)];
    }
    this.wasHome = false;
    this.view.flyTo({ anchorId: lca, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(x1 - x0, (y1 - y0) * this.view.aspect) * 1.12, rot: 0 });
  }

  private local(e: MouseEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly onDown = (e: PointerEvent) => {
    this.o.onTouch?.();
    if (e.button > 1) return;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    this.down = this.pointers.size === 1 ? { p, time: e.timeStamp, home: this.view.flying || this.atHome, moved: false } : null;
  };

  private readonly onMove = (e: PointerEvent) => {
    this.o.onTouch?.();
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const p = this.local(e);
    if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
      pinch(this.view, prev, p, other);
      this.wasHome = false;
    } else if (this.down) {
      if (!this.down.moved && Math.hypot(p.x - this.down.p.x, p.y - this.down.p.y) < 6) return;
      this.down.moved = true;
      // A finger on a framed slide is a swipe; anything else drags the canvas.
      if (!(e.pointerType === 'touch' && this.down.home)) {
        this.view.panBy(p.x - prev.x, p.y - prev.y);
        this.wasHome = false;
      }
    }
    this.pointers.set(e.pointerId, p);
  };

  private readonly onUp = (e: PointerEvent) => {
    const d = this.down;
    this.pointers.delete(e.pointerId);
    this.down = null;
    if (!d) return;
    const p = this.local(e);
    const dx = p.x - d.p.x;
    const dy = p.y - d.p.y;
    if (d.moved) {
      if (e.pointerType === 'touch' && d.home && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) this.step(dx < 0 ? 1 : -1);
    } else if (this.o.tapToStep && e.button === 0 && e.timeStamp - d.time < 500) {
      this.step(p.x < this.view.vw / 3 ? -1 : 1);
    }
  };

  private readonly onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    this.down = null;
  };
}

/** One finger of two moved from `prev` to `next` while the other stayed at `fixed`. */
export function pinch(view: View, prev: Point, next: Point, fixed: Point) {
  const before = Math.hypot(prev.x - fixed.x, prev.y - fixed.y);
  const after = Math.hypot(next.x - fixed.x, next.y - fixed.y);
  const mid = { x: (next.x + fixed.x) / 2, y: (next.y + fixed.y) / 2 };
  view.panBy((next.x - prev.x) / 2, (next.y - prev.y) / 2);
  if (before > 10 && after > 10) view.zoomAt(mid, after / before);
}
