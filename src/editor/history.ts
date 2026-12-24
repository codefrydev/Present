import type { Journal, Scene, SceneMeta } from '@/engine/scene';
import type { SceneNode } from '@/engine/types';

interface Snapshot {
  /** null: the node did not exist. */
  nodes: Map<string, SceneNode | null>;
  children: Map<string, readonly string[] | null>;
  order: readonly string[] | null;
  meta: SceneMeta | null;
}

interface Entry {
  before: Snapshot;
  after: Snapshot;
  key: string | null;
  time: number;
  selection: { before: readonly string[]; after: readonly string[] };
}

/** Runs before nodes vanish, so the camera can move out of them. */
type Leaving = (doomed: (id: string) => boolean) => void;

const LIMIT = 200;
const COALESCE_MS = 900;
const blank = (): Snapshot => ({ nodes: new Map(), children: new Map(), order: null, meta: null });

function same(a: Snapshot, b: Snapshot): boolean {
  if (a.order?.join() !== b.order?.join() || a.meta !== b.meta) return false;
  for (const [id, n] of a.nodes) if (b.nodes.get(id) !== n) return false;
  for (const [id, c] of a.children) if (b.children.get(id)?.join() !== c?.join()) return false;
  return true;
}

/**
 * Undo by recording only what a change touched. Camera moves, selection and the sectors
 * created while navigating are never part of it.
 */
export class History {
  private past: Entry[] = [];
  private future: Entry[] = [];
  private open: { before: Snapshot; key: string | null; selection: readonly string[] } | null = null;

  constructor(private readonly scene: Scene) {}

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  get isOpen() {
    return this.open !== null;
  }

  begin(selection: readonly string[], key: string | null = null) {
    const before = blank();
    this.open = { before, key, selection };
    const { scene } = this;
    const journal: Journal = {
      touchNode: (id) => {
        if (!before.nodes.has(id)) before.nodes.set(id, scene.nodes.get(id) ?? null);
      },
      touchChildren: (id) => {
        if (!before.children.has(id)) before.children.set(id, scene.children.get(id) ?? null);
      },
      touchOrder: () => {
        before.order ??= scene.slideOrder;
      },
      touchMeta: () => {
        before.meta ??= scene.meta;
      },
    };
    scene.journal = journal;
  }

  /** Returns false when nothing changed. */
  commit(selection: readonly string[]): boolean {
    const open = this.open;
    if (!open) return false;
    this.open = null;
    this.scene.journal = null;
    const { before } = open;
    const after = this.capture(before);
    if (same(before, after)) return false;
    const last = this.past.at(-1);
    const now = Date.now();
    this.future = [];
    if (last && open.key !== null && last.key === open.key && now - last.time < COALESCE_MS) {
      // Same control, still being adjusted: extend the previous step.
      for (const [id, n] of before.nodes) if (!last.before.nodes.has(id)) last.before.nodes.set(id, n);
      for (const [id, c] of before.children) if (!last.before.children.has(id)) last.before.children.set(id, c);
      last.before.order ??= before.order;
      last.before.meta ??= before.meta;
      last.after = this.capture(last.before);
      last.time = now;
      last.selection.after = selection;
      return true;
    }
    this.past.push({ before, after, key: open.key, time: now, selection: { before: open.selection, after: selection } });
    if (this.past.length > LIMIT) this.past.shift();
    return true;
  }

  /** Puts everything back as it was at begin(). */
  cancel(leaving: Leaving) {
    const open = this.open;
    if (!open) return;
    this.open = null;
    this.scene.journal = null;
    leaving((id) => open.before.nodes.get(id) === null);
    this.apply(open.before);
  }

  /** `leaving` runs first with the ids that are about to disappear. */
  undo(leaving: Leaving): readonly string[] | null {
    const e = this.past.pop();
    if (!e) return null;
    leaving((id) => e.before.nodes.get(id) === null);
    this.apply(e.before);
    this.future.push(e);
    return e.selection.before;
  }

  redo(leaving: Leaving): readonly string[] | null {
    const e = this.future.pop();
    if (!e) return null;
    leaving((id) => e.after.nodes.get(id) === null);
    this.apply(e.after);
    this.past.push(e);
    e.key = null;
    return e.selection.after;
  }

  private capture(like: Snapshot): Snapshot {
    const { scene } = this;
    return {
      nodes: new Map([...like.nodes.keys()].map((id) => [id, scene.nodes.get(id) ?? null])),
      children: new Map([...like.children.keys()].map((id) => [id, scene.children.get(id) ?? null])),
      order: like.order && scene.slideOrder,
      meta: like.meta && scene.meta,
    };
  }

  private apply(s: Snapshot) {
    const { scene } = this;
    for (const [id, n] of s.nodes) {
      if (n) scene.nodes.set(id, n);
      else scene.nodes.delete(id);
    }
    for (const [id, list] of s.children) {
      if (!list) {
        scene.children.delete(id);
        continue;
      }
      const kept = list.filter((c) => scene.nodes.has(c));
      // Sectors made by zooming since then are not in the snapshot, but the camera may be in one.
      const strays = scene.childrenOf(id).filter((c) => !kept.includes(c) && scene.nodes.get(c)?.type === 'sector' && scene.nodes.get(c)?.parentId === id);
      scene.children.set(id, [...kept, ...strays]);
    }
    if (s.order) scene.slideOrder = s.order;
    if (s.meta) scene.meta = s.meta;
  }
}
