import { IDENTITY, compose, invert } from './transform';
import type { FlightSettings, SceneData, SceneNode, SectorNode, SlideNode, Transform } from './types';

let counter = 0;
export function newId(prefix: string): string {
  counter = (counter + 1) % 46656;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36).padStart(3, '0')}${Math.floor(Math.random() * 46656).toString(36)}`;
}

export const SECTOR_SIZE = 1000;
export const SECTOR_SCALE = 0.01;

export function makeSector(id: string, parentId: string | null, at: Transform = IDENTITY): SectorNode {
  return { id, type: 'sector', parentId, w: SECTOR_SIZE, h: SECTOR_SIZE, x: at.x, y: at.y, scale: at.scale, rot: at.rot };
}

export interface SceneMeta {
  background: string;
  grid: boolean;
  flight: FlightSettings;
}

/** Records the state of everything a change is about to touch, so it can be undone. */
export interface Journal {
  touchNode(id: string): void;
  touchChildren(id: string): void;
  touchOrder(): void;
  touchMeta(): void;
}

const NO_CHILDREN: readonly string[] = [];

/**
 * Nodes are replaced rather than mutated, so an old reference is a valid snapshot.
 */
export class Scene {
  readonly nodes = new Map<string, SceneNode>();
  readonly children = new Map<string, readonly string[]>();
  rootId = 'root';
  /** log10 of the current root's scale relative to the first root. */
  rootLogScale = 0;
  slideOrder: readonly string[] = [];
  meta: SceneMeta = { background: '#f7f9f8', grid: true, flight: { arc: Math.SQRT2, pace: 1 } };
  journal: Journal | null = null;
  /** Sectors that have ever held content. Undo may need them, so they are never pruned. */
  private readonly keep = new Set<string>();

  static empty(): Scene {
    const s = new Scene();
    s.nodes.set('root', makeSector('root', null));
    s.children.set('root', NO_CHILDREN);
    return s;
  }

  static from(data: SceneData): Scene {
    const s = new Scene();
    s.rootId = data.rootId;
    s.rootLogScale = data.rootLogScale;
    s.meta = { background: data.background, grid: data.grid, flight: { ...data.flight } };
    const kids = new Map<string, string[]>();
    for (const n of data.nodes) {
      s.nodes.set(n.id, n);
      kids.set(n.id, []);
    }
    for (const n of data.nodes) {
      if (!n.parentId) continue;
      kids.get(n.parentId)?.push(n.id);
      s.keep.add(n.parentId);
    }
    for (const [id, list] of kids) s.children.set(id, list);
    s.slideOrder = data.slideOrder.filter((id) => s.nodes.get(id)?.type === 'slide');
    return s;
  }

  /** Canonical copy without the empty sectors that navigation leaves behind. */
  toData(): SceneData {
    const hasContent = new Map<string, boolean>();
    const check = (id: string): boolean => {
      const n = this.nodes.get(id);
      let any = n !== undefined && n.type !== 'sector';
      for (const c of this.childrenOf(id)) if (check(c)) any = true;
      hasContent.set(id, any);
      return any;
    };
    check(this.rootId);

    let rootId = this.rootId;
    let rootLogScale = this.rootLogScale;
    for (;;) {
      const live = this.childrenOf(rootId).filter((c) => hasContent.get(c));
      const only = live.length === 1 ? this.nodes.get(live[0]!) : undefined;
      if (only?.type !== 'sector') break;
      rootId = only.id;
      rootLogScale += Math.log10(only.scale);
    }

    const nodes: SceneNode[] = [];
    const walk = (id: string) => {
      const n = this.nodes.get(id);
      if (!n) return;
      nodes.push(id === rootId ? makeSector(id, null) : n);
      for (const c of this.childrenOf(id)) if (hasContent.get(c)) walk(c);
    };
    walk(rootId);
    return { rootId, rootLogScale, nodes, slideOrder: [...this.slideOrder], ...this.meta, flight: { ...this.meta.flight } };
  }

  get(id: string | null | undefined): SceneNode | undefined {
    return id ? this.nodes.get(id) : undefined;
  }

  slide(id: string | null | undefined): SlideNode | undefined {
    const n = this.get(id);
    return n?.type === 'slide' ? n : undefined;
  }

  childrenOf(id: string): readonly string[] {
    return this.children.get(id) ?? NO_CHILDREN;
  }

  hasContent(): boolean {
    for (const n of this.nodes.values()) if (n.type !== 'sector') return true;
    return false;
  }

  // ---- mutation -----------------------------------------------------------

  update<T extends SceneNode>(id: string, patch: Partial<T>): void {
    const n = this.nodes.get(id);
    if (!n) return;
    this.journal?.touchNode(id);
    this.nodes.set(id, { ...n, ...patch } as SceneNode);
  }

  insert(node: SceneNode, index = Infinity): void {
    const parentId = node.parentId;
    if (!parentId || !this.nodes.has(parentId)) throw new Error(`Missing parent for ${node.id}`);
    this.journal?.touchNode(node.id);
    this.journal?.touchChildren(node.id);
    this.journal?.touchChildren(parentId);
    this.nodes.set(node.id, node);
    if (!this.children.has(node.id)) this.children.set(node.id, NO_CHILDREN);
    const list = [...this.childrenOf(parentId)];
    list.splice(Math.min(index, list.length), 0, node.id);
    this.children.set(parentId, list);
    if (node.type !== 'sector') this.markKept(parentId);
  }

  remove(id: string): void {
    const n = this.nodes.get(id);
    if (!n || id === this.rootId) return;
    for (const c of [...this.childrenOf(id)]) this.remove(c);
    this.journal?.touchNode(id);
    this.journal?.touchChildren(id);
    if (n.parentId) {
      this.journal?.touchChildren(n.parentId);
      this.children.set(n.parentId, this.childrenOf(n.parentId).filter((c) => c !== id));
    }
    if (this.slideOrder.includes(id)) this.setOrder(this.slideOrder.filter((s) => s !== id));
    this.children.delete(id);
    this.nodes.delete(id);
  }

  /** Moves a node to another parent, on top, without moving it on screen. */
  reparent(id: string, parentId: string): void {
    const n = this.nodes.get(id);
    if (!n?.parentId || n.parentId === parentId || this.isWithin(parentId, id)) return;
    const t = compose(this.relative(n.parentId, parentId), n);
    this.journal?.touchChildren(n.parentId);
    this.journal?.touchChildren(parentId);
    this.children.set(n.parentId, this.childrenOf(n.parentId).filter((c) => c !== id));
    this.children.set(parentId, [...this.childrenOf(parentId), id]);
    this.update(id, { parentId, ...t });
    this.markKept(parentId);
  }

  setChildren(id: string, list: readonly string[]): void {
    this.journal?.touchChildren(id);
    this.children.set(id, list);
  }

  setOrder(order: readonly string[]): void {
    this.journal?.touchOrder();
    this.slideOrder = order;
  }

  setMeta(patch: Partial<SceneMeta>): void {
    this.journal?.touchMeta();
    this.meta = { ...this.meta, ...patch };
  }

  private markKept(id: string): void {
    for (let cur: string | null = id; cur && !this.keep.has(cur); cur = this.nodes.get(cur)?.parentId ?? null) this.keep.add(cur);
  }

  // ---- camera frames (never recorded for undo) ----------------------------

  addSector(parentId: string, at: Transform): string {
    const id = newId('sec');
    this.nodes.set(id, makeSector(id, parentId, at));
    this.children.set(id, NO_CHILDREN);
    this.children.set(parentId, [...this.childrenOf(parentId), id]);
    return id;
  }

  /** Puts a new, 100 times larger root above the current one. */
  wrapRoot(): string {
    const old = this.rootId;
    const id = newId('root');
    this.nodes.set(id, makeSector(id, null));
    this.nodes.set(old, makeSector(old, id, { x: 0, y: 0, scale: SECTOR_SCALE, rot: 0 }));
    this.children.set(id, [old]);
    this.rootId = id;
    this.rootLogScale -= Math.log10(SECTOR_SCALE);
    if (this.keep.has(old)) this.keep.add(id);
    return id;
  }

  pruneSector(id: string): void {
    const n = this.nodes.get(id);
    if (n?.type !== 'sector' || !n.parentId || this.keep.has(id) || this.childrenOf(id).length > 0) return;
    this.children.set(n.parentId, this.childrenOf(n.parentId).filter((c) => c !== id));
    this.children.delete(id);
    this.nodes.delete(id);
  }

  // ---- queries ------------------------------------------------------------

  /** The node itself, then each ancestor up to the root. */
  *lineage(id: string): Generator<SceneNode> {
    let n = this.nodes.get(id);
    while (n) {
      yield n;
      n = n.parentId ? this.nodes.get(n.parentId) : undefined;
    }
  }

  isWithin(id: string, ancestorId: string): boolean {
    for (const n of this.lineage(id)) if (n.id === ancestorId) return true;
    return false;
  }

  commonAncestor(a: string, b: string): string {
    const seen = new Set<string>();
    for (const n of this.lineage(a)) seen.add(n.id);
    for (const n of this.lineage(b)) if (seen.has(n.id)) return n.id;
    return this.rootId;
  }

  /** How many slides enclose this node. */
  depth(id: string): number {
    let d = 0;
    for (const n of this.lineage(id)) if (n.type === 'slide' && n.id !== id) d++;
    return d;
  }

  /** log10 of a node's local unit, measured in first-root units. */
  logScale(id: string): number {
    let log = this.rootLogScale;
    for (const n of this.lineage(id)) if (n.parentId) log += Math.log10(n.scale);
    return log;
  }

  /** Transform from a node's local space into an ancestor's local space. */
  toAncestor(id: string, ancestorId: string): Transform {
    let t: Transform = IDENTITY;
    for (const n of this.lineage(id)) {
      if (n.id === ancestorId) break;
      t = compose(n, t);
    }
    return t;
  }

  /** Transform from one node's local space into another's. */
  relative(fromId: string, toId: string): Transform {
    if (fromId === toId) return IDENTITY;
    const lca = this.commonAncestor(fromId, toId);
    const from = this.toAncestor(fromId, lca);
    return toId === lca ? from : compose(invert(this.toAncestor(toId, lca)), from);
  }

  /** Drops nodes whose ancestor is also in the list. */
  topmost(ids: Iterable<string>): string[] {
    const set = new Set(ids);
    return [...set].filter((id) => {
      for (const n of this.lineage(id)) if (n.id !== id && set.has(n.id)) return false;
      return this.nodes.has(id);
    });
  }

  subtree(id: string): SceneNode[] {
    const out: SceneNode[] = [];
    const walk = (i: string) => {
      const n = this.nodes.get(i);
      if (!n) return;
      out.push(n);
      this.childrenOf(i).forEach(walk);
    };
    walk(id);
    return out;
  }

  /** All nodes in stacking order, bottom first. */
  ordered(): SceneNode[] {
    return this.subtree(this.rootId);
  }
}
