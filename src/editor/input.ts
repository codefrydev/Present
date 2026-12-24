import { about, angleDelta, apply, clamp, compose, invert, rotate } from '@/engine/transform';
import { pinch, wheelFactor } from '@/engine/player';
import type { Point, ShapeKind, ShapeNode, TextNode, Transform } from '@/engine/types';
import { SLIDE_H, SLIDE_W, type Editor } from './editor';
import { boundsOf, corners, shift, snapBox, touches, type Box } from './geometry';
import { cursorFor, hitHandle, hitTest, type Handle } from './hit';

type Poses = ReturnType<Editor['poses']>;

type Action =
  | { kind: 'pan'; tap: string | null; clear: boolean }
  | { kind: 'move'; parts: Poses; box: Box; angle: number; others: Box[]; tap: string | null }
  | { kind: 'scale'; parts: Poses; corner: Point; pivot: Point; centre: Point }
  | { kind: 'box'; id: string; handle: Handle; t: Transform; local: Transform; w: number; h: number }
  | { kind: 'tip'; id: string; fixed: Point; which: 'start' | 'end' }
  | { kind: 'rotate'; parts: Poses; centre: Point; from: number; rot: number }
  | { kind: 'marquee'; base: ReadonlySet<string> }
  | { kind: 'create'; tool: ShapeKind | 'text' | 'slide'; id: string | null }
  | { kind: 'pen' };

const DRAG_START = 4;
const LONG_PRESS = 450;
const SNAP_REACH = 6;
const QUARTER = Math.PI / 2;
const STEP = Math.PI / 12;

export type WheelMode = 'zoom' | 'pan';

/** Mouse, pen and touch on the editor canvas. */
export class Input {
  wheelMode: WheelMode = 'zoom';
  private readonly abort = new AbortController();
  private readonly pointers = new Map<number, Point>();
  private action: Action | null = null;
  private start: Point = { x: 0, y: 0 };
  private last: Point = { x: 0, y: 0 };
  private moved = false;
  private pinching = false;
  private spaceHeld = false;
  private press: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly ed: Editor, private readonly canvas: HTMLCanvasElement) {
    const signal = this.abort.signal;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown, { signal });
    canvas.addEventListener('pointermove', this.onMove, { signal });
    canvas.addEventListener('pointerup', this.onUp, { signal });
    canvas.addEventListener('pointercancel', this.onCancel, { signal });
    canvas.addEventListener('dblclick', this.onDouble, { signal });
    canvas.addEventListener('wheel', this.onWheel, { signal, passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }

  destroy() {
    this.abort.abort();
    clearTimeout(this.press);
  }

  setWheelMode(mode: WheelMode) {
    this.wheelMode = mode;
  }

  holdSpace(on: boolean) {
    this.spaceHeld = on;
    if (!this.action) this.canvas.style.cursor = on ? 'grab' : this.idleCursor();
  }

  private local(e: MouseEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private idleCursor() {
    const { tool } = this.ed;
    return tool === 'select' ? 'default' : tool === 'hand' ? 'grab' : tool === 'text' ? 'text' : 'crosshair';
  }

  // ---- down -----------------------------------------------------------------

  private readonly onDown = (e: PointerEvent) => {
    const { ed } = this;
    if (e.button === 2) return;
    // Focus leaves the text box or an inspector field, which commits what was typed there.
    (document.activeElement as HTMLElement | null)?.blur?.();
    ed.finishText();
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size > 1) {
      this.abandon();
      this.pinching = true;
      return;
    }
    ed.view.halt();
    this.start = this.last = p;
    this.moved = false;
    const touch = e.pointerType === 'touch';
    this.action = this.choose(e, p, touch);
    if (this.action.kind === 'pan') this.canvas.style.cursor = 'grabbing';
    if (touch && ed.tool === 'select') this.press = setTimeout(() => this.longPress(p), LONG_PRESS);
  };

  private choose(e: PointerEvent, p: Point, touch: boolean): Action {
    const { ed } = this;
    const { view, tool } = ed;
    if (e.button === 1 || this.spaceHeld || tool === 'hand') return { kind: 'pan', tap: null, clear: false };
    if (tool === 'pen') {
      ed.ink = [p];
      view.invalidate();
      return { kind: 'pen' };
    }
    if (tool !== 'select') return { kind: 'create', tool, id: null };

    const handle = hitHandle(ed.handles(), p, touch ? 22 : 10);
    if (handle) return this.grab(handle, p);

    const hit = hitTest(view.items, p, view.vw, view.vh, touch ? 14 : 5);
    const id = hit?.item.node.id ?? null;
    if (ed.picking) return { kind: 'pan', tap: hit?.part === 'body' ? id : null, clear: hit?.part !== 'body' };
    if (!hit || !id || hit.part === 'ground') {
      if (e.shiftKey) return { kind: 'marquee', base: ed.selection };
      return { kind: 'pan', tap: id, clear: true };
    }
    if (e.shiftKey) {
      ed.toggle(id);
      if (!ed.selection.has(id)) return { kind: 'pan', tap: null, clear: false };
    } else if (!ed.selection.has(id)) {
      // With a finger, dragging over an object pans. Tap it first to move it.
      if (touch) return { kind: 'pan', tap: id, clear: false };
      ed.select([id]);
    }
    if (e.altKey) ed.duplicate(true);
    return this.lift(ed.selection.size > 1 && !e.shiftKey && !e.altKey ? id : null);
  }

  private lift(tap: string | null): Action {
    const { ed } = this;
    const parts = ed.poses(ed.selection);
    const angle = parts[0]?.parent.rot ?? 0;
    const pts = parts.flatMap((s) => corners(ed.scene.get(s.id)!, compose(s.parent, s.local)));
    const others = ed.view.items
      .filter((i) => i.node.type !== 'stroke' && Math.abs(Math.sin(2 * (i.t.rot - angle))) < 1e-3 && Math.max(i.sw, i.sh) > 8)
      .filter((i) => !parts.some((s) => ed.scene.isWithin(i.node.id, s.id)))
      .slice(-250)
      .map((i) => boundsOf(corners(i.node, i.t), angle));
    return { kind: 'move', parts, box: boundsOf(pts, angle), angle, others, tap };
  }

  private grab(handle: Handle, p: Point): Action {
    const { ed } = this;
    const box = ed.selectionBox()!;
    const parts = ed.poses(ed.selection);
    const centre = { x: box.t.x, y: box.t.y };
    if (handle.id === 'rotate') {
      return { kind: 'rotate', parts, centre, from: Math.atan2(p.y - centre.y, p.x - centre.x), rot: box.t.rot };
    }
    const n = box.node;
    if (n && (handle.id === 'start' || handle.id === 'end')) {
      const side = handle.id === 'start' ? 1 : -1;
      return { kind: 'tip', id: n.id, which: handle.id, fixed: apply(box.t, { x: (side * n.w) / 2, y: 0 }) };
    }
    const free = n && (n.type === 'shape' || (n.type === 'text' && handle.dir.y === 0));
    if (n && free) return { kind: 'box', id: n.id, handle, t: box.t, local: { x: n.x, y: n.y, scale: n.scale, rot: n.rot }, w: n.w, h: n.h };
    return { kind: 'scale', parts, corner: handle.at, pivot: apply(box.t, { x: (-handle.dir.x * box.w) / 2, y: (-handle.dir.y * box.h) / 2 }), centre };
  }

  // ---- move -----------------------------------------------------------------

  private readonly onMove = (e: PointerEvent) => {
    const p = this.local(e);
    const prev = this.pointers.get(e.pointerId);
    if (!prev) {
      this.hover(p);
      return;
    }
    if (this.pinching) {
      if (this.pointers.size === 2) {
        const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
        pinch(this.ed.view, prev, p, other);
      }
      this.pointers.set(e.pointerId, p);
      return;
    }
    this.pointers.set(e.pointerId, p);
    const a = this.action;
    if (!a) return;
    if (!this.moved) {
      if (Math.hypot(p.x - this.start.x, p.y - this.start.y) < DRAG_START) return;
      this.moved = true;
      clearTimeout(this.press);
      if (a.kind !== 'pan' && a.kind !== 'pen' && a.kind !== 'marquee') this.ed.begin();
    }
    this.drag(a, p, e);
    this.last = p;
  };

  private hover(p: Point) {
    const { ed } = this;
    let cursor = this.idleCursor();
    if (this.spaceHeld) cursor = 'grab';
    else if (ed.tool === 'select') {
      const h = hitHandle(ed.handles(), p, 10);
      if (h) cursor = cursorFor(h, ed.selectionBox()?.t.rot ?? 0);
      else if (hitTest(ed.view.items, p, ed.view.vw, ed.view.vh, 5)?.part === 'body') cursor = 'move';
    }
    this.canvas.style.cursor = cursor;
  }

  private drag(a: Action, p: Point, e: PointerEvent) {
    const { ed } = this;
    const { scene, view } = ed;
    switch (a.kind) {
      case 'pan':
        view.panBy(p.x - this.last.x, p.y - this.last.y);
        break;
      case 'pen': {
        const points = e.getCoalescedEvents?.() ?? [];
        for (const c of points.length ? points : [e]) ed.ink?.push(this.local(c));
        view.invalidate();
        break;
      }
      case 'marquee': {
        const box = boundsOf([this.start, p]);
        ed.marquee = box;
        // Touching is enough for objects. A slide has to be enclosed, or crossing its edge to
        // reach something on it would pick the slide instead.
        const hits = view.items.filter((i) => {
          const b = boundsOf(corners(i.node, i.t));
          const inside = b.x0 >= box.x0 && b.x1 <= box.x1 && b.y0 >= box.y0 && b.y1 <= box.y1;
          return i.node.type === 'slide' ? inside : touches(b, box);
        });
        ed.select(scene.topmost([...a.base, ...hits.map((i) => i.node.id)]));
        break;
      }
      case 'move': {
        let d = { x: p.x - this.start.x, y: p.y - this.start.y };
        if (e.shiftKey) {
          const q = rotate(d, -a.angle);
          d = rotate(Math.abs(q.x) > Math.abs(q.y) ? { x: q.x, y: 0 } : { x: 0, y: q.y }, a.angle);
        }
        ed.guides = [];
        if (!e.ctrlKey && !e.metaKey) {
          const q = rotate(d, -a.angle);
          const s = snapBox(shift(a.box, q.x, q.y), a.others, SNAP_REACH);
          d = rotate({ x: q.x + s.dx, y: q.y + s.dy }, a.angle);
          ed.guides = s.guides.map((g) => ({ a: rotate(g.a, a.angle), b: rotate(g.b, a.angle) }));
        }
        ed.transformOnScreen(a.parts, { ...d, scale: 1, rot: 0 });
        const moving = new Set(a.parts.map((s) => s.id));
        const home = a.parts.map((s) => ed.adopter(s.id, moving)).find((x) => x !== null);
        ed.dropTarget = home && scene.get(home)?.type === 'slide' ? home : null;
        break;
      }
      case 'scale': {
        const pivot = e.altKey ? a.centre : a.pivot;
        const v = { x: a.corner.x - pivot.x, y: a.corner.y - pivot.y };
        const q = { x: a.corner.x + p.x - this.start.x - pivot.x, y: a.corner.y + p.y - this.start.y - pivot.y };
        const len = v.x * v.x + v.y * v.y;
        ed.transformOnScreen(a.parts, about(pivot, Math.max(6 / Math.sqrt(len), (q.x * v.x + q.y * v.y) / len), 0));
        break;
      }
      case 'box':
        this.stretch(a, p, e);
        break;
      case 'tip': {
        let to = p;
        if (e.shiftKey) {
          const r = Math.hypot(p.x - a.fixed.x, p.y - a.fixed.y);
          const ang = Math.round(Math.atan2(p.y - a.fixed.y, p.x - a.fixed.x) / STEP) * STEP;
          to = { x: a.fixed.x + r * Math.cos(ang), y: a.fixed.y + r * Math.sin(ang) };
        }
        this.setTips(a.id, a.which === 'start' ? to : a.fixed, a.which === 'start' ? a.fixed : to);
        break;
      }
      case 'rotate': {
        let turn = angleDelta(a.from, Math.atan2(p.y - a.centre.y, p.x - a.centre.x));
        const abs = a.rot + turn;
        const upright = Math.round(abs / QUARTER) * QUARTER;
        if (e.shiftKey) turn += Math.round(abs / STEP) * STEP - abs;
        else if (Math.abs(abs - upright) < 0.035) turn += upright - abs;
        ed.transformOnScreen(a.parts, about(a.centre, 1, turn));
        break;
      }
      case 'create':
        this.sketch(a, p, e);
        break;
    }
  }

  /** Drags an edge or corner while the opposite one stays put. */
  private stretch(a: Extract<Action, { kind: 'box' }>, p: Point, e: PointerEvent) {
    const { ed } = this;
    const q = rotate({ x: p.x - this.start.x, y: p.y - this.start.y }, -a.t.rot);
    const { dir } = a.handle;
    const k = e.altKey ? 2 : 1;
    const min = 4 / a.t.scale;
    let w = Math.max(min, a.w + (dir.x * q.x * k) / a.t.scale);
    let h = Math.max(min, a.h + (dir.y * q.y * k) / a.t.scale);
    if (e.shiftKey && dir.x !== 0 && dir.y !== 0) {
      const f = Math.max(w / a.w, h / a.h);
      [w, h] = [a.w * f, a.h * f];
    }
    const move = e.altKey ? { x: 0, y: 0 } : { x: (dir.x * (w - a.w)) / 2, y: (dir.y * (h - a.h)) / 2 };
    const c = apply(a.local, move);
    const isText = ed.scene.get(a.id)?.type === 'text';
    ed.scene.update<ShapeNode | TextNode>(a.id, isText ? { x: c.x, y: c.y, w: Math.max(w, 20), h: a.h, wrap: true } : { x: c.x, y: c.y, w, h });
    if (isText) ed.refit(a.id);
    ed.view.invalidate();
  }

  private setTips(id: string, a: Point, b: Point) {
    const { ed } = this;
    const n = ed.scene.get(id);
    if (!n?.parentId) return;
    const parent = ed.toScreen(n.parentId);
    const at = compose(invert(parent), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, scale: 1, rot: Math.atan2(b.y - a.y, b.x - a.x) });
    const w = Math.max(2, Math.hypot(b.x - a.x, b.y - a.y)) / (parent.scale * n.scale);
    ed.scene.update(id, { x: at.x, y: at.y, rot: at.rot, w });
    ed.view.invalidate();
  }

  private sketch(a: Extract<Action, { kind: 'create' }>, p: Point, e: PointerEvent) {
    const { ed } = this;
    const s = this.start;
    if (a.tool === 'line' || a.tool === 'arrow') {
      let to = p;
      if (e.shiftKey) {
        const ang = Math.round(Math.atan2(p.y - s.y, p.x - s.x) / STEP) * STEP;
        const r = Math.hypot(p.x - s.x, p.y - s.y);
        to = { x: s.x + r * Math.cos(ang), y: s.y + r * Math.sin(ang) };
      }
      a.id ??= ed.addNode(ed.newShape(a.tool, 10, 20), { x: s.x, y: s.y, scale: 1, rot: 0 });
      this.setTips(a.id, s, to);
      return;
    }
    let w = Math.max(4, Math.abs(p.x - s.x));
    let h = Math.max(4, Math.abs(p.y - s.y));
    if (a.tool === 'slide') h = (w = Math.max(w, (h * SLIDE_W) / SLIDE_H)) * (SLIDE_H / SLIDE_W);
    else if (a.tool !== 'text' && e.shiftKey) w = h = Math.max(w, h);
    if (a.tool === 'text') [w, h] = [Math.max(w, 40), 34];
    const down = a.tool === 'text' || p.y >= s.y ? 1 : -1;
    const c = { x: s.x + ((p.x < s.x ? -1 : 1) * w) / 2, y: s.y + (down * h) / 2 };
    if (!a.id) {
      if (a.tool === 'slide') a.id = ed.addSlideAt({ ...c, scale: w / SLIDE_W, rot: 0 });
      else if (a.tool === 'text') a.id = ed.addNode<TextNode>(ed.newText('', w, true), { ...c, scale: 1, rot: 0 });
      else a.id = ed.addNode(ed.newShape(a.tool, w, h), { ...c, scale: 1, rot: 0 });
    }
    const n = ed.scene.get(a.id)!;
    const parent = ed.toScreen(n.parentId!);
    const at = compose(invert(parent), { ...c, scale: 1, rot: 0 });
    ed.scene.update(a.id, a.tool === 'slide' ? { x: at.x, y: at.y, scale: w / SLIDE_W / parent.scale } : { x: at.x, y: at.y, w, h });
    ed.view.invalidate();
  }

  // ---- up -------------------------------------------------------------------

  private readonly onUp = (e: PointerEvent) => {
    clearTimeout(this.press);
    this.pointers.delete(e.pointerId);
    if (this.pinching) {
      if (this.pointers.size === 0) this.pinching = false;
      return;
    }
    const a = this.action;
    this.action = null;
    if (a) this.finish(a, this.local(e));
    this.canvas.style.cursor = this.idleCursor();
  };

  private finish(a: Action, p: Point) {
    const { ed } = this;
    const { scene } = ed;
    ed.guides = [];
    ed.marquee = null;
    ed.dropTarget = null;
    switch (a.kind) {
      case 'pan':
        if (this.moved) break;
        if (ed.picking) {
          if (a.tap) ed.toggle(a.tap);
          else if (a.clear) ed.select([]);
        } else if (a.tap) ed.select([a.tap]);
        else if (a.clear) ed.select([]);
        break;
      case 'pen': {
        const ink = ed.ink;
        ed.ink = null;
        if (ink?.length) ed.addInk(ink);
        break;
      }
      case 'move':
        if (this.moved) {
          const moving = new Set(a.parts.map((s) => s.id));
          for (const s of a.parts) {
            const home = ed.adopter(s.id, moving);
            if (home) scene.reparent(s.id, home);
          }
          ed.commit();
        } else if (a.tap) ed.select([a.tap]);
        break;
      case 'create': {
        if (!this.moved) {
          ed.begin();
          this.stamp(a, p);
        }
        const id = a.id!;
        ed.selection = new Set([id]);
        ed.tool = 'select';
        if (a.tool === 'text') ed.editText(id);
        else ed.commit();
        break;
      }
      default:
        ed.commit();
    }
    ed.bump();
  }

  /** A click with a drawing tool: place something of a sensible size. */
  private stamp(a: Extract<Action, { kind: 'create' }>, p: Point) {
    const { ed } = this;
    const { vw } = ed.view;
    if (a.tool === 'slide') a.id = ed.addSlideAt({ ...p, scale: (vw * 0.35) / SLIDE_W, rot: 0 });
    else if (a.tool === 'text') a.id = ed.addNode<TextNode>(ed.newText('', 14, false), { x: p.x + 7, y: p.y, scale: 1, rot: 0 });
    else {
      const [w, h] = { rect: [180, 110], ellipse: [140, 140], pill: [180, 60], diamond: [150, 150], line: [200, 20], arrow: [200, 20] }[a.tool] as [number, number];
      a.id = ed.addNode(ed.newShape(a.tool, w, h), { ...p, scale: 1, rot: 0 });
    }
  }

  private longPress(p: Point) {
    const { ed } = this;
    if (this.moved || this.pointers.size !== 1) return;
    const hit = hitTest(ed.view.items, p, ed.view.vw, ed.view.vh, 14);
    if (hit?.part !== 'body') return;
    this.action = null;
    ed.selection = new Set([...ed.selection, hit.item.node.id]);
    ed.picking = true;
    navigator.vibrate?.(10);
    ed.bump();
  }

  private readonly onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.pinching = false;
    this.abandon();
  };

  /** Drops what the pointer was doing and puts things back. Returns false if it was idle. */
  abandon(): boolean {
    clearTimeout(this.press);
    const { ed } = this;
    const busy = this.action !== null && this.action.kind !== 'pan';
    this.action = null;
    ed.ink = null;
    ed.guides = [];
    ed.marquee = null;
    ed.dropTarget = null;
    if (busy) ed.cancel();
    ed.bump();
    return busy;
  }

  private readonly onDouble = (e: MouseEvent) => {
    const { ed } = this;
    if (ed.tool !== 'select') return;
    const hit = hitTest(ed.view.items, this.local(e), ed.view.vw, ed.view.vh, 5);
    if (!hit) return;
    if (hit.item.node.type === 'text') ed.editText(hit.item.node.id);
    else if (hit.item.node.type === 'slide') ed.flyToSlide(hit.item.node.id);
  };

  private readonly onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (this.action && this.action.kind !== 'pan') return;
    const { view } = this.ed;
    const zooming = e.ctrlKey || e.metaKey || (this.wheelMode === 'zoom') !== e.shiftKey;
    if (zooming) {
      // Shift turns a vertical wheel into a horizontal one on some systems.
      const dy = e.deltaY || (e.shiftKey ? e.deltaX : 0);
      view.zoomAt(this.local(e), dy === e.deltaY ? wheelFactor(e) : Math.exp(-clamp(dy, -300, 300) * 0.0022));
    } else {
      view.panBy(-e.deltaX, -e.deltaY);
    }
  };
}
