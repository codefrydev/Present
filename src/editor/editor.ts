import type { AssetCache } from '@/engine/assets';
import { nearestSlide, poseFor, rehome, screenFromAnchor } from '@/engine/camera';
import { isDark } from '@/engine/color';
import type { DrawItem } from '@/engine/render';
import { Scene, newId, type SceneMeta } from '@/engine/scene';
import { refitText } from '@/engine/text';
import { apply, compose, invert, rotate } from '@/engine/transform';
import type {
  Camera, ContentNode, Dash, FontKey, ImageNode, Point, SceneNode, ShapeKind, ShapeNode, SlideNode, StrokeNode, TextNode, Transform,
} from '@/engine/types';
import { View } from '@/engine/view';
import { boundsOf, corners, simplify, type Box, type Guide } from './geometry';
import { handlesFor, type Handle } from './hit';
import { History } from './history';

export type Tool = 'select' | 'hand' | 'pen' | 'text' | 'slide' | ShapeKind;

/** What new objects look like. Follows the last style the user picked. */
export interface Brush {
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash: Dash;
  radius: number;
  color: string;
  font: FontKey;
  penColor: string;
  penWidth: number;
}

export type Align = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type Layer = 'front' | 'forward' | 'backward' | 'back';
export type SlidePlace = 'after' | 'inside' | 'view';

export const SLIDE_W = 1600;
export const SLIDE_H = 900;

/** Nodes with their pose relative to the camera, so a paste looks the same size at any depth. */
export interface Clip {
  roots: { id: string; pose: Transform }[];
  nodes: SceneNode[];
  slides: string[];
}

const UI_FONT = '"Helvetica Neue", Arial, sans-serif';

export class Editor {
  readonly view: View;
  readonly history: History;
  version = 0;
  /** Goes up only when the deck itself changes, not the selection or the view. */
  revision = 0;
  tool: Tool = 'select';
  selection: ReadonlySet<string> = new Set();
  editingId: string | null = null;
  /** Touch mode where each tap adds to the selection. */
  picking = false;
  /** Slide the camera is currently framing. */
  current: string | null = null;
  guides: Guide[] = [];
  marquee: Box | null = null;
  dropTarget: string | null = null;
  ink: Point[] | null = null;
  brush: Brush;
  notify: (message: string) => void = () => {};
  onChange: () => void = () => {};
  private readonly listeners = new Set<() => void>();
  private clip: Clip | null = null;
  private pastes = 0;
  private pasted = '';

  constructor(canvas: HTMLCanvasElement, readonly scene: Scene, assets: AssetCache) {
    const dark = isDark(scene.meta.background);
    this.brush = {
      fill: dark ? '#24313b' : '#ffffff',
      stroke: dark ? '#c9d3d6' : '#1b2430',
      strokeWidth: 2,
      dash: 'solid',
      radius: 0,
      color: dark ? '#e8edec' : '#1b2430',
      font: 'sans',
      penColor: dark ? '#f0b95c' : '#b4235f',
      penWidth: 4,
    };
    this.view = new View(canvas, scene, {
      labels: () => ({ color: isDark(scene.meta.background) ? '#a3b0b3' : '#4c5966', font: UI_FONT }),
      overlay: (ctx) => this.drawOverlay(ctx),
    }, assets);
    this.history = new History(scene);
    this.view.onFrame(() => {
      if (this.view.flying) return;
      const id = nearestSlide(this.scene, this.view.cam, this.view.aspect);
      if (id !== this.current) {
        this.current = id;
        this.bump();
      }
    });
  }

  destroy() {
    this.view.destroy();
    this.listeners.clear();
  }

  // ---- change notification --------------------------------------------------

  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  bump() {
    this.version++;
    this.view.invalidate();
    for (const fn of this.listeners) fn();
  }

  private changed() {
    this.revision++;
    this.onChange();
  }

  // ---- transactions ---------------------------------------------------------

  begin(key: string | null = null) {
    this.commit();
    this.history.begin([...this.selection], key);
  }

  commit() {
    if (!this.history.isOpen) return;
    const changed = this.history.commit([...this.selection]);
    if (changed) this.changed();
    this.bump();
  }

  cancel() {
    if (!this.history.isOpen) return;
    this.history.cancel(this.leave);
    this.select([...this.selection]);
  }

  /** One undoable step. Repeated calls with the same key in quick succession merge. */
  change(fn: () => void, key: string | null = null) {
    this.begin(key);
    fn();
    this.commit();
  }

  private readonly leave = (doomed: (id: string) => boolean) => {
    this.view.halt();
    this.view.cam = rehome(this.scene, this.view.cam, doomed);
  };

  undo() {
    this.finishText();
    this.commit();
    const sel = this.history.undo(this.leave);
    if (sel) this.afterTimeTravel(sel);
  }

  redo() {
    this.finishText();
    this.commit();
    const sel = this.history.redo(this.leave);
    if (sel) this.afterTimeTravel(sel);
  }

  private afterTimeTravel(sel: readonly string[]) {
    this.selection = new Set(sel.filter((id) => this.scene.nodes.has(id)));
    this.view.setCamera(this.view.cam);
    this.changed();
    this.bump();
  }

  // ---- lookup ---------------------------------------------------------------

  get selected(): ContentNode[] {
    return [...this.selection].map((id) => this.scene.get(id)).filter((n): n is ContentNode => n !== undefined && n.type !== 'sector');
  }

  /** The slide new things relate to: the selected one, else the one being viewed. */
  get activeSlide(): SlideNode | undefined {
    const sel = this.selected;
    return (sel.length === 1 ? this.scene.slide(sel[0]!.id) : undefined) ?? this.scene.slide(this.current);
  }

  private get screen(): Transform {
    return screenFromAnchor(this.view.cam, this.view.vw, this.view.vh);
  }

  /** Local space of any node, or of its children, to pixels. */
  toScreen(id: string): Transform {
    return compose(this.screen, this.scene.relative(id, this.view.cam.anchorId));
  }

  select(ids: Iterable<string>) {
    this.selection = new Set([...ids].filter((id) => this.scene.nodes.has(id)));
    if (this.selection.size === 0) this.picking = false;
    this.bump();
  }

  toggle(id: string) {
    const next = new Set(this.selection);
    if (!next.delete(id)) next.add(id);
    this.select(next);
  }

  selectAll() {
    const frame = this.scene.slide(this.current);
    const ids = frame ? this.scene.childrenOf(frame.id) : this.view.items.map((i) => i.node.id);
    this.select(this.scene.topmost(ids.filter((id) => this.scene.get(id)?.type !== 'sector')));
  }

  setTool(tool: Tool) {
    this.finishText();
    this.tool = tool;
    if (tool !== 'select') this.selection = new Set();
    this.picking = false;
    this.bump();
  }

  setBrush(patch: Partial<Brush>) {
    this.brush = { ...this.brush, ...patch };
    this.bump();
  }

  /** Box around the selection: the object's own box for one, upright for several. */
  selectionBox(): { node: ContentNode | null; w: number; h: number; t: Transform } | null {
    const sel = this.selected;
    if (sel.length === 0) return null;
    if (sel.length === 1) return { node: sel[0]!, w: sel[0]!.w, h: sel[0]!.h, t: this.toScreen(sel[0]!.id) };
    const b = boundsOf(sel.flatMap((n) => corners(n, this.toScreen(n.id))));
    return { node: null, w: b.x1 - b.x0, h: b.y1 - b.y0, t: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, scale: 1, rot: 0 } };
  }

  handles(): Handle[] {
    if (this.tool !== 'select' || this.editingId) return [];
    const box = this.selectionBox();
    if (!box) return [];
    // Too small to grab, or so large its edges are elsewhere.
    const size = Math.max(box.w, box.h) * box.t.scale;
    if (size < 6 || size > 1e6) return [];
    return handlesFor(box.node, box.w, box.h, box.t);
  }

  /**
   * Innermost slide or empty-space frame that a thing of this size at this point belongs to.
   */
  parentAt(p: Point, sizePx: number, moving: ReadonlySet<string> = new Set()): string {
    const { scene, view } = this;
    const holds = (n: SlideNode) => {
      const q = apply(invert(this.toScreen(n.id)), p);
      return Math.abs(q.x) <= n.w / 2 && Math.abs(q.y) <= n.h / 2;
    };
    let frame = view.cam.anchorId;
    for (const n of scene.lineage(view.cam.anchorId)) {
      if (n.type === 'slide' && (moving.has(n.id) || !holds(n))) frame = n.parentId!;
    }
    const inMotion = (id: string) => {
      for (const n of scene.lineage(id)) if (moving.has(n.id)) return true;
      return false;
    };
    for (const it of view.items) {
      if (it.node.type !== 'slide' || Math.max(it.sw, it.sh) <= sizePx) continue;
      if (scene.isWithin(it.node.id, frame) && holds(it.node) && !inMotion(it.node.id)) frame = it.node.id;
    }
    return frame;
  }

  private slideAround(id: string): string | null {
    for (const n of this.scene.lineage(id)) if (n.type === 'slide') return n.id;
    return null;
  }

  /** Slide that would adopt this node if it were dropped now, when that is a change. */
  adopter(id: string, moving: ReadonlySet<string>): string | null {
    const n = this.scene.get(id);
    if (!n?.parentId) return null;
    const t = this.toScreen(id);
    const target = this.parentAt(t, Math.max(n.w, n.h) * t.scale, moving);
    return this.slideAround(target) === this.slideAround(n.parentId) ? null : target;
  }

  // ---- creating -------------------------------------------------------------

  /** Adds a node so that it lands on screen at `at`, whatever its parent. */
  addNode<T extends ContentNode>(node: Omit<T, 'id' | 'parentId' | keyof Transform>, at: Transform, parentId?: string): string {
    const n = node as unknown as T;
    const parent = parentId ?? this.parentAt(at, Math.max(n.w, n.h) * at.scale);
    const local = compose(invert(this.toScreen(parent)), at);
    const id = newId(n.type);
    this.scene.insert({ ...n, id, parentId: parent, ...local });
    return id;
  }

  newShape(shape: ShapeKind, w: number, h: number): Omit<ShapeNode, 'id' | 'parentId' | keyof Transform> {
    const { fill, stroke, strokeWidth, dash, radius } = this.brush;
    const open = shape === 'line' || shape === 'arrow';
    return { type: 'shape', shape, w, h, fill: open ? 'transparent' : fill, stroke, strokeWidth: open ? Math.max(strokeWidth, 2) : strokeWidth, dash, radius: shape === 'rect' ? radius : 0 };
  }

  newText(text: string, w: number, wrap: boolean): Omit<TextNode, 'id' | 'parentId' | keyof Transform> {
    const { color, font } = this.brush;
    return { type: 'text', text, w, h: 34, fontSize: 28, font, bold: false, italic: false, align: 'left', color, lineHeight: 1.25, wrap };
  }

  private newSlide(title?: string): Omit<SlideNode, 'id' | 'parentId' | keyof Transform> {
    const like = this.scene.slide(this.scene.slideOrder.at(-1));
    return {
      type: 'slide', w: SLIDE_W, h: SLIDE_H, title: title ?? `Slide ${this.scene.slideOrder.length + 1}`, notes: '',
      fill: like?.fill ?? (isDark(this.scene.meta.background) ? '#1d2830' : '#ffffff'),
      stroke: like?.stroke ?? (isDark(this.scene.meta.background) ? '#4a5a64' : '#9aa7a8'),
      strokeWidth: like?.strokeWidth ?? 2,
    };
  }

  private enlist(id: string, afterId?: string | null) {
    const order = [...this.scene.slideOrder];
    const i = afterId ? order.indexOf(afterId) : -1;
    order.splice(i < 0 ? order.length : i + 1, 0, id);
    this.scene.setOrder(order);
  }

  addSlideAt(at: Transform): string {
    const id = this.addNode<SlideNode>(this.newSlide(), at);
    this.enlist(id, this.current);
    return id;
  }

  addSlide(place: SlidePlace) {
    this.finishText();
    const { scene, view } = this;
    const ref = this.activeSlide ?? scene.slide(scene.slideOrder.at(-1));
    let id = '';
    this.change(() => {
      if (place === 'view' || !ref) {
        const scale = Math.min(view.vw / SLIDE_W, view.vh / SLIDE_H) / 1.12;
        id = this.addNode<SlideNode>(this.newSlide(), { x: view.vw / 2, y: view.vh / 2, scale, rot: 0 });
      } else {
        const inside = place === 'inside';
        const parentId = inside ? ref.id : ref.parentId!;
        const local = inside ? this.freeSpotInside(ref) : this.freeSpotAfter(ref);
        id = newId('slide');
        const shape = this.newSlide();
        scene.insert({ ...shape, ...(inside ? {} : { w: ref.w, h: ref.h }), id, parentId, ...local });
      }
      this.enlist(id, ref?.id);
      this.selection = new Set([id]);
    });
    view.flyToNode(id);
  }

  private freeSpotAfter(ref: SlideNode): Transform {
    const step = rotate({ x: ref.w * ref.scale * 1.14, y: 0 }, ref.rot);
    const radius = Math.hypot(ref.w, ref.h) * ref.scale * 0.5;
    const taken = this.scene.childrenOf(ref.parentId!).map((c) => this.scene.get(c)!).filter((n) => n.type === 'slide');
    let spot = { x: ref.x, y: ref.y };
    for (let i = 0; i < 200; i++) {
      spot = { x: spot.x + step.x, y: spot.y + step.y };
      const clash = taken.some((n) => Math.hypot(n.x - spot.x, n.y - spot.y) < radius * 0.9 + Math.hypot(n.w, n.h) * n.scale * 0.35);
      if (!clash) break;
    }
    return { ...spot, scale: ref.scale, rot: ref.rot };
  }

  private freeSpotInside(ref: SlideNode): Transform {
    const scale = (ref.w * 0.2) / SLIDE_W;
    const taken = this.scene.childrenOf(ref.id).map((c) => this.scene.get(c)!).filter((n) => n.type !== 'sector').map((n) => boundsOf(corners(n, n)));
    const [hw, hh] = [(SLIDE_W * scale) / 2, (SLIDE_H * scale) / 2];
    let best = { x: 0, y: 0 };
    let least = Infinity;
    for (const fy of [0.26, 0, -0.26]) {
      for (const fx of [0.34, 0.11, -0.11, -0.34]) {
        const c = { x: fx * ref.w, y: fy * ref.h };
        const overlap = taken.reduce((sum, b) => {
          const ox = Math.min(b.x1, c.x + hw) - Math.max(b.x0, c.x - hw);
          const oy = Math.min(b.y1, c.y + hh) - Math.max(b.y0, c.y - hh);
          return sum + (ox > 0 && oy > 0 ? ox * oy : 0);
        }, 0);
        if (overlap < least) [best, least] = [c, overlap];
      }
    }
    return { ...best, scale, rot: 0 };
  }

  addImage(assetId: string, name: string, w: number, h: number, at?: Point) {
    const { vw, vh } = this.view;
    const scale = Math.min((vw * 0.42) / w, (vh * 0.42) / h);
    this.change(() => {
      const id = this.addNode<ImageNode>({ type: 'image', assetId, name, w, h }, { x: at?.x ?? vw / 2, y: at?.y ?? vh / 2, scale, rot: 0 });
      this.selection = new Set([id]);
    });
    this.tool = 'select';
    this.bump();
  }

  addText(text: string) {
    const { vw, vh } = this.view;
    const wrap = text.length > 60;
    this.change(() => {
      const id = this.addNode<TextNode>(this.newText(text, wrap ? Math.min(560, vw * 0.6) : 40, wrap), { x: vw / 2, y: vh / 2, scale: 1, rot: 0 });
      this.refit(id);
      this.selection = new Set([id]);
    });
  }

  addInk(points: Point[]) {
    const line = simplify(points, 0.7);
    const b = boundsOf(line);
    const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    const { penColor, penWidth } = this.brush;
    this.change(() => {
      this.addNode<StrokeNode>(
        {
          type: 'stroke', stroke: penColor, strokeWidth: penWidth,
          w: Math.max(b.x1 - b.x0, 1) + penWidth, h: Math.max(b.y1 - b.y0, 1) + penWidth,
          points: line.flatMap((p) => [Math.round((p.x - c.x) * 100) / 100, Math.round((p.y - c.y) * 100) / 100]),
        },
        { x: c.x, y: c.y, scale: 1, rot: 0 },
      );
    });
  }

  // ---- changing -------------------------------------------------------------

  /** Applies the same patch to every selected node it fits. */
  patch(patch: Partial<TextNode> | Partial<ShapeNode> | Partial<SlideNode> | Partial<StrokeNode> | Partial<ContentNode>, key: string, ids: Iterable<string> = this.selection) {
    this.change(() => {
      for (const id of ids) {
        const n = this.scene.get(id);
        if (!n) continue;
        const fits = Object.fromEntries(Object.entries(patch).filter(([k]) => k in n)) as Partial<SceneNode>;
        if (Object.keys(fits).length === 0) continue;
        this.scene.update(id, fits);
        this.refit(id);
      }
    }, `${key}:${[...ids].join()}`);
  }

  setMeta(patch: Partial<SceneMeta>, key: string) {
    this.change(() => this.scene.setMeta(patch), `meta:${key}`);
  }

  /** Recomputes a text box after its content or style changed. */
  refit(id: string) {
    const n = this.scene.get(id);
    if (n?.type === 'text') this.scene.update<TextNode>(id, refitText(n));
  }

  remove(ids: Iterable<string> = this.selection) {
    const doomed = this.scene.topmost(ids);
    if (doomed.length === 0) return;
    const nested = doomed.flatMap((id) => this.scene.subtree(id)).filter((n) => n.type === 'slide').length;
    const all = new Set(doomed);
    this.finishText();
    this.leave((id) => all.has(id));
    this.change(() => {
      for (const id of doomed) this.scene.remove(id);
      this.selection = new Set();
    });
    this.view.setCamera(this.view.cam);
    if (nested > 1) this.notify(`Deleted ${nested} slides, including the ones nested inside. Undo brings them back.`);
  }

  arrange(to: Layer) {
    this.change(() => {
      const byParent = new Map<string, Set<string>>();
      for (const n of this.selected) {
        if (!byParent.has(n.parentId!)) byParent.set(n.parentId!, new Set());
        byParent.get(n.parentId!)!.add(n.id);
      }
      for (const [parent, ids] of byParent) {
        const list = [...this.scene.childrenOf(parent)];
        const mine = list.filter((id) => ids.has(id));
        const rest = list.filter((id) => !ids.has(id));
        if (to === 'front') this.scene.setChildren(parent, [...rest, ...mine]);
        else if (to === 'back') this.scene.setChildren(parent, [...mine, ...rest]);
        else {
          const by = to === 'forward' ? 1 : -1;
          const order = by > 0 ? [...mine].reverse() : mine;
          for (const id of order) {
            const i = list.indexOf(id);
            const other = list[i + by];
            if (other !== undefined && !ids.has(other)) [list[i], list[i + by]] = [other, id];
          }
          this.scene.setChildren(parent, list);
        }
      }
    });
  }

  /** Moves nodes by a screen-space similarity transform. `from` holds their starting poses. */
  transformOnScreen(from: { id: string; parent: Transform; local: Transform }[], m: Transform) {
    for (const f of from) {
      const t = compose(invert(f.parent), compose(m, compose(f.parent, f.local)));
      this.scene.update(f.id, {
        x: t.x,
        y: t.y,
        scale: m.scale === 1 ? f.local.scale : t.scale,
        rot: m.rot === 0 ? f.local.rot : t.rot,
      });
    }
    this.view.invalidate();
  }

  poses(ids: Iterable<string>) {
    return this.scene.topmost(ids).map((id) => {
      const n = this.scene.get(id)!;
      return { id, parent: this.toScreen(n.parentId!), local: { x: n.x, y: n.y, scale: n.scale, rot: n.rot } };
    });
  }

  nudge(dx: number, dy: number) {
    if (this.selection.size === 0) return;
    this.change(() => this.transformOnScreen(this.poses(this.selection), { x: dx, y: dy, scale: 1, rot: 0 }), 'nudge');
  }

  align(how: Align) {
    const parts = this.poses(this.selection);
    if (parts.length < 2) return;
    const angle = parts[0]!.parent.rot;
    const boxes = parts.map((p) => boundsOf(corners(this.scene.get(p.id)!, compose(p.parent, p.local)), angle));
    const all = boundsOf(boxes.flatMap((b) => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]));
    this.change(() => {
      parts.forEach((p, i) => {
        const b = boxes[i]!;
        const d = {
          left: { x: all.x0 - b.x0, y: 0 },
          center: { x: (all.x0 + all.x1 - b.x0 - b.x1) / 2, y: 0 },
          right: { x: all.x1 - b.x1, y: 0 },
          top: { x: 0, y: all.y0 - b.y0 },
          middle: { x: 0, y: (all.y0 + all.y1 - b.y0 - b.y1) / 2 },
          bottom: { x: 0, y: all.y1 - b.y1 },
        }[how];
        this.transformOnScreen([p], { ...rotate(d, angle), scale: 1, rot: 0 });
      });
    });
  }

  distribute(axis: 'x' | 'y') {
    const parts = this.poses(this.selection);
    if (parts.length < 3) return;
    const angle = parts[0]!.parent.rot;
    const [lo, hi] = axis === 'x' ? (['x0', 'x1'] as const) : (['y0', 'y1'] as const);
    const rows = parts
      .map((p) => ({ p, b: boundsOf(corners(this.scene.get(p.id)!, compose(p.parent, p.local)), angle) }))
      .sort((a, b) => a.b[lo] + a.b[hi] - b.b[lo] - b.b[hi]);
    const first = rows[0]!.b;
    const last = rows.at(-1)!.b;
    const filled = rows.reduce((s, r) => s + r.b[hi] - r.b[lo], 0);
    const gap = (last[hi] - first[lo] - filled) / (rows.length - 1);
    let at = first[lo];
    this.change(() => {
      for (const { p, b } of rows) {
        const d = at - b[lo];
        this.transformOnScreen([p], { ...rotate(axis === 'x' ? { x: d, y: 0 } : { x: 0, y: d }, angle), scale: 1, rot: 0 });
        at += b[hi] - b[lo] + gap;
      }
    });
  }

  moveSlide(id: string, toIndex: number) {
    const order = this.scene.slideOrder.filter((s) => s !== id);
    order.splice(toIndex, 0, id);
    if (order.join() !== this.scene.slideOrder.join()) this.change(() => this.scene.setOrder(order));
  }

  // ---- clipboard ------------------------------------------------------------

  copy(): Clip | null {
    const ids = this.scene.topmost(this.selection);
    if (ids.length === 0) return null;
    const { cam } = this.view;
    const fromCam = invert({ x: cam.x, y: cam.y, scale: cam.w, rot: cam.rot });
    const set = new Set(ids);
    // Bottom first, so a paste keeps the stacking order.
    const roots = this.scene.ordered().filter((n) => set.has(n.id));
    this.clip = {
      roots: roots.map((n) => ({ id: n.id, pose: compose(fromCam, this.scene.relative(n.id, cam.anchorId)) })),
      nodes: roots.flatMap((n) => this.scene.subtree(n.id)),
      slides: this.scene.slideOrder.filter((s) => ids.some((id) => this.scene.isWithin(s, id))),
    };
    this.pastes = 0;
    this.pasted = '';
    return this.clip;
  }

  cut(): Clip | null {
    const c = this.copy();
    if (c) this.remove();
    return c;
  }

  get canPaste() {
    return this.clip !== null;
  }

  /** Pastes system clipboard data. Pasting the same data again steps the copies along. */
  pasteFrom(source: string, clip: Clip) {
    if (source !== this.pasted) {
      this.pasted = source;
      this.clip = clip;
      this.pastes = 0;
    }
    this.paste(this.clip);
  }

  /** Pixels to move a pasted copy so it does not hide the original. */
  private pasteOffset(clip: Clip): Point {
    const n = this.pastes;
    const big = clip.roots.length === 1 ? clip.nodes.find((x) => x.id === clip.roots[0]!.id) : undefined;
    if (big?.type === 'slide') return { x: big.w * clip.roots[0]!.pose.scale * this.view.vw * 1.1 * n, y: 0 };
    return { x: 18 * n, y: 18 * n };
  }

  paste(clip: Clip | null = this.clip, inPlace = false) {
    if (!clip) return;
    if (clip !== this.clip) {
      this.clip = clip;
      this.pastes = 0;
    }
    this.pastes++;
    this.finishText();
    const off = inPlace ? { x: 0, y: 0 } : this.pasteOffset(clip);
    const { vw, vh } = this.view;
    const ids = new Map(clip.nodes.map((n) => [n.id, newId(n.type)]));
    const made: string[] = [];
    this.change(() => {
      for (const root of clip.roots) {
        const n = clip.nodes.find((x) => x.id === root.id)!;
        const at = compose({ x: vw / 2 + off.x, y: vh / 2 + off.y, scale: vw, rot: 0 }, root.pose);
        const parent = this.parentAt(at, Math.max(n.w, n.h) * at.scale);
        made.push(ids.get(root.id)!);
        this.scene.insert({ ...n, id: ids.get(n.id)!, parentId: parent, ...compose(invert(this.toScreen(parent)), at) });
      }
      const rootIds = new Set(clip.roots.map((r) => r.id));
      for (const n of clip.nodes) {
        if (!rootIds.has(n.id)) this.scene.insert({ ...n, id: ids.get(n.id)!, parentId: ids.get(n.parentId!)! });
      }
      if (clip.slides.length) this.scene.setOrder([...this.scene.slideOrder, ...clip.slides.map((s) => ids.get(s)!)]);
      this.selection = new Set(made);
    });
    this.tool = 'select';
    this.bump();
  }

  duplicate(inPlace = false) {
    const [clip, pastes] = [this.clip, this.pastes];
    const mine = this.copy();
    if (mine) this.paste(mine, inPlace);
    [this.clip, this.pastes] = [clip, pastes];
  }

  // ---- text -----------------------------------------------------------------

  editText(id: string) {
    const n = this.scene.get(id);
    if (n?.type !== 'text') return;
    const open = () => {
      if (!this.history.isOpen) this.begin();
      this.selection = new Set([id]);
      this.editingId = id;
      this.view.hiddenId = id;
      this.tool = 'select';
      this.bump();
    };
    // Editing six-pixel letters helps nobody, so move in first.
    const px = n.fontSize * this.toScreen(id).scale;
    if (px < 9 || px > 400) this.view.flyToNode(id, 1.8, open);
    else open();
  }

  typeText(text: string) {
    if (!this.editingId) return;
    this.scene.update<TextNode>(this.editingId, { text });
    this.refit(this.editingId);
    this.bump();
  }

  finishText() {
    const id = this.editingId;
    if (!id) return;
    this.editingId = null;
    this.view.hiddenId = null;
    const n = this.scene.get(id);
    if (n?.type === 'text' && n.text.trim() === '') {
      this.scene.remove(id);
      this.selection = new Set();
    }
    this.commit();
    this.bump();
  }

  // ---- moving around --------------------------------------------------------

  flyToSlide(id: string) {
    this.finishText();
    this.selection = new Set();
    this.view.flyToNode(id);
    this.current = id;
    this.bump();
  }

  stepSlide(by: number) {
    const order = this.scene.slideOrder;
    if (order.length === 0) return;
    const i = this.current ? order.indexOf(this.current) : -1;
    this.flyToSlide(order[i < 0 ? (by > 0 ? 0 : order.length - 1) : Math.max(0, Math.min(order.length - 1, i + by))]!);
  }

  /** Camera that shows all the given nodes. */
  private frame(ids: readonly string[]): Camera | null {
    if (ids.length === 1) return poseFor(this.scene, ids[0]!, this.view.aspect, 1.25);
    const { cam, vw, vh } = this.view;
    const pts = ids.flatMap((id) => corners(this.scene.get(id)!, this.scene.relative(id, cam.anchorId)));
    if (pts.length === 0) return null;
    const b = boundsOf(pts, cam.rot);
    const c = rotate({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, cam.rot);
    return { anchorId: cam.anchorId, x: c.x, y: c.y, w: Math.max(b.x1 - b.x0, ((b.y1 - b.y0) * vw) / vh) * 1.12, rot: cam.rot };
  }

  fit(what: 'selection' | 'all') {
    const all = () => this.scene.topmost([...this.scene.nodes.values()].filter((n) => n.type !== 'sector').map((n) => n.id));
    const target = this.frame(what === 'selection' && this.selection.size ? this.scene.topmost(this.selection) : all());
    if (target) this.view.flyTo(target);
  }

  // ---- overlay --------------------------------------------------------------

  get accent() {
    return isDark(this.scene.meta.background) ? '#f0739f' : '#b4235f';
  }

  private drawOverlay(ctx: CanvasRenderingContext2D) {
    const { accent, view } = this;
    const line = (pts: Point[], close = false) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (close) ctx.closePath();
      ctx.stroke();
    };
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 1.5;

    if (this.dropTarget) {
      const n = this.scene.get(this.dropTarget);
      if (n) {
        ctx.lineWidth = 3;
        line(corners(n, this.toScreen(n.id)), true);
        ctx.lineWidth = 1.5;
      }
    }
    const visible = new Set(view.items.map((i: DrawItem) => i.node.id));
    if (this.editingId === null) {
      for (const n of this.selected) if (visible.has(n.id)) line(corners(n, this.toScreen(n.id)), true);
    }
    const handles = this.handles();
    const spin = handles.find((h) => h.id === 'rotate');
    if (spin) {
      const box = this.selectionBox()!;
      line([apply(box.t, { x: 0, y: -box.h / 2 }), spin.at]);
      if (!box.node) {
        ctx.setLineDash([4, 3]);
        line(corners(box, box.t), true);
        ctx.setLineDash([]);
      }
    }
    const rot = this.selected.length === 1 ? this.toScreen(this.selected[0]!.id).rot : 0;
    ctx.fillStyle = '#ffffff';
    for (const h of handles) {
      ctx.save();
      ctx.translate(h.at.x, h.at.y);
      ctx.rotate(rot);
      ctx.beginPath();
      if (h.id === 'rotate' || h.id === 'start' || h.id === 'end') ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      else ctx.rect(-4, -4, 8, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 1;
    for (const g of this.guides) line([g.a, g.b]);
    if (this.marquee) {
      const m = this.marquee;
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = accent;
      ctx.fillRect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0);
      ctx.globalAlpha = 1;
      ctx.strokeRect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0);
    }
    if (this.ink && this.ink.length > 0) {
      ctx.strokeStyle = this.brush.penColor;
      ctx.lineWidth = this.brush.penWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      line(this.ink.length === 1 ? [this.ink[0]!, { x: this.ink[0]!.x + 0.01, y: this.ink[0]!.y }] : this.ink);
    }
    ctx.restore();
  }
}
