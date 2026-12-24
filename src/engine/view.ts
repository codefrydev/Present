import { AssetCache } from './assets';
import { MAX_LOG_ZOOM, logZoom, poseFor, screenFromAnchor, settleCamera } from './camera';
import { ease, planFlight, type Flight } from './flight';
import { GridFrame } from './grid';
import { renderScene, type DrawItem } from './render';
import type { Scene } from './scene';
import { apply, clamp, invert } from './transform';
import type { Camera, Point } from './types';

export interface ViewOptions {
  labels?: () => { color: string; font: string } | null;
  overlay?: (ctx: CanvasRenderingContext2D, items: DrawItem[]) => void;
  grid?: boolean;
}

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** A canvas showing a scene through a camera. Draws only when something changed. */
export class View {
  scene: Scene;
  cam: Camera;
  vw = 1;
  vh = 1;
  items: DrawItem[] = [];
  hiddenId: string | null = null;
  readonly assets: AssetCache;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly gridFrame = new GridFrame();
  private flight: { plan: Flight; start: number; target: Camera; done?: () => void } | null = null;
  private raf = 0;
  private readonly observer: ResizeObserver;
  private readonly offAssets: () => void;
  private readonly frameListeners = new Set<() => void>();
  /** Called after the canvas changes size, before it redraws. */
  onResize: (() => void) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, scene: Scene, private readonly o: ViewOptions = {}, assets = new AssetCache()) {
    this.scene = scene;
    this.assets = assets;
    this.ctx = canvas.getContext('2d')!;
    this.cam = { anchorId: scene.rootId, x: 0, y: 0, w: 1600, rot: 0 };
    this.offAssets = assets.subscribe(() => this.invalidate());
    this.measure();
    this.observer = new ResizeObserver(() => {
      if (!this.measure()) return;
      this.onResize?.();
      this.draw();
    });
    this.observer.observe(canvas);
  }

  destroy() {
    this.observer.disconnect();
    this.offAssets();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.flight = null;
    this.frameListeners.clear();
  }

  get aspect() {
    return this.vw / this.vh;
  }

  get flying() {
    return this.flight !== null;
  }

  get zoom() {
    return logZoom(this.scene, this.cam, this.aspect);
  }

  onFrame(fn: () => void): () => void {
    this.frameListeners.add(fn);
    return () => this.frameListeners.delete(fn);
  }

  private measure(): boolean {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2.5);
    const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (w === this.vw && h === this.vh && this.canvas.width === pw && this.canvas.height === ph) return false;
    this.vw = w;
    this.vh = h;
    this.canvas.width = pw;
    this.canvas.height = ph;
    return true;
  }

  invalidate() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.raf = 0;
    const f = this.flight;
    if (f) {
      const p = f.plan.seconds > 0 ? clamp((now - f.start) / (f.plan.seconds * 1000), 0, 1) : 1;
      if (p < 1) {
        this.cam = f.plan.at(ease(p));
        this.invalidate();
      } else {
        this.flight = null;
        this.cam = settleCamera(this.scene, f.target);
        f.done?.();
      }
    }
    this.draw();
  };

  private draw() {
    const dpr = this.canvas.width / this.vw;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.items = renderScene(this.ctx, this.scene, this.cam, {
      vw: this.vw,
      vh: this.vh,
      assets: this.assets,
      grid: this.o.grid === false ? null : this.gridFrame,
      labels: this.o.labels?.() ?? null,
      hiddenId: this.hiddenId,
    });
    this.o.overlay?.(this.ctx, this.items);
    for (const fn of this.frameListeners) fn();
  }

  setCamera(cam: Camera) {
    this.flight = null;
    this.cam = settleCamera(this.scene, cam);
    this.invalidate();
  }

  /** Stops a flight where it is. */
  halt() {
    if (this.flight) this.setCamera(this.cam);
  }

  flyTo(target: Camera, done?: () => void) {
    if (!this.scene.get(target.anchorId)) return;
    if (reducedMotion()) {
      this.setCamera(target);
      done?.();
      return;
    }
    const plan = planFlight(this.scene, this.cam, target, this.scene.meta.flight);
    this.flight = { plan, start: performance.now(), target, done };
    this.invalidate();
  }

  flyToNode(id: string, margin?: number, done?: () => void) {
    const pose = poseFor(this.scene, id, this.aspect, margin);
    if (pose) this.flyTo(pose, done);
  }

  jumpToNode(id: string, margin?: number) {
    const pose = poseFor(this.scene, id, this.aspect, margin);
    if (pose) this.setCamera(pose);
  }

  screenToAnchor(p: Point): Point {
    return apply(invert(screenFromAnchor(this.cam, this.vw, this.vh)), p);
  }

  /** Keeps the point under the cursor fixed. factor > 1 zooms in. */
  zoomAt(p: Point, factor: number) {
    const cam = this.cam;
    const log = this.zoom;
    const f = 10 ** (clamp(log + Math.log10(factor), -MAX_LOG_ZOOM, MAX_LOG_ZOOM) - log);
    if (!Number.isFinite(f) || f <= 0) return;
    const at = this.screenToAnchor(p);
    this.setCamera({ ...cam, x: at.x + (cam.x - at.x) / f, y: at.y + (cam.y - at.y) / f, w: cam.w / f });
  }

  panBy(dx: number, dy: number) {
    const k = this.cam.w / this.vw;
    const c = Math.cos(this.cam.rot);
    const s = Math.sin(this.cam.rot);
    this.setCamera({ ...this.cam, x: this.cam.x - (dx * c - dy * s) * k, y: this.cam.y - (dx * s + dy * c) * k });
  }
}
