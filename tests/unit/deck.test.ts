import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { boundsOf, simplify, snapBox } from '@/editor/geometry';
import { History } from '@/editor/history';
import { rehome, settleCamera } from '@/engine/camera';
import type { Scene } from '@/engine/scene';
import type { Camera, ShapeNode } from '@/engine/types';
import { ConflictError, createDeck, deleteDeck, duplicateDeck, getAssets, listDecks, loadDeck, putAsset, renameDeck, saveDeck, sweepAssets } from '@/storage/db';
import { parseDeckFile } from '@/storage/schema';
import { nested, rect, text } from './helpers';

const NOBODY: readonly string[] = [];
const state = (s: Scene) => JSON.stringify(s.toData());

describe('history', () => {
  it('walks back and forward through every kind of change', () => {
    const s = nested();
    const h = new History(s);
    const states = [state(s)];
    const step = (fn: () => void) => {
      h.begin(NOBODY);
      fn();
      expect(h.commit(NOBODY)).toBe(true);
      states.push(state(s));
    };
    step(() => s.insert(rect('r', 'a')));
    step(() => s.update<ShapeNode>('r', { x: 50, fill: '#ff0000' }));
    step(() => s.reparent('r', 'c'));
    step(() => s.setOrder(['d', 'a', 'b', 'c']));
    step(() => s.setMeta({ background: '#000000' }));
    step(() => s.remove('b'));
    for (let i = states.length - 2; i >= 0; i--) {
      h.undo(() => {});
      expect(state(s)).toBe(states[i]);
    }
    expect(h.canUndo).toBe(false);
    for (let i = 1; i < states.length; i++) {
      h.redo(() => {});
      expect(state(s)).toBe(states[i]);
    }
    expect(h.canRedo).toBe(false);
  });

  it('merges a burst of edits from one control into one step', () => {
    const s = nested();
    const h = new History(s);
    const before = state(s);
    for (let i = 1; i <= 5; i++) {
      h.begin(NOBODY, 'x:a');
      s.update('a', { x: i });
      h.commit(NOBODY);
    }
    h.undo(() => {});
    expect(state(s)).toBe(before);
    expect(h.canUndo).toBe(false);
    h.redo(() => {});
    expect(s.get('a')!.x).toBe(5);
  });

  it('records nothing when nothing changed', () => {
    const s = nested();
    const h = new History(s);
    h.begin(NOBODY);
    s.insert(rect('r', 'a'));
    s.remove('r');
    expect(h.commit(NOBODY)).toBe(false);
    expect(h.canUndo).toBe(false);
  });

  it('cancels a half-finished change', () => {
    const s = nested();
    const h = new History(s);
    const before = state(s);
    h.begin(NOBODY);
    s.insert(rect('r', 'd'));
    s.remove('b');
    h.cancel(() => {});
    expect(state(s)).toBe(before);
  });

  it('keeps the camera where it is when undoing while zoomed into empty space', () => {
    const s = nested();
    const h = new History(s);
    h.begin(NOBODY);
    s.insert(rect('r', 'root', { x: 5000 }));
    h.commit(NOBODY);
    // Dive to a spot the undone change knows nothing about.
    let cam: Camera = { anchorId: 'root', x: 4000, y: 4000, w: 100, rot: 0 };
    for (let i = 0; i < 30; i++) cam = settleCamera(s, { ...cam, w: cam.w / 4 });
    const deep = s.logScale(cam.anchorId);
    h.undo((doomed) => (cam = rehome(s, cam, doomed)));
    expect(s.get('r')).toBeUndefined();
    expect(s.nodes.has(cam.anchorId)).toBe(true);
    expect(s.logScale(cam.anchorId)).toBeCloseTo(deep, 9);
    // Every frame on the way up is still linked from its parent.
    for (const n of s.lineage(cam.anchorId)) if (n.parentId) expect(s.childrenOf(n.parentId)).toContain(n.id);
  });

  it('moves the camera out of an object that undo removes', () => {
    const s = nested();
    const h = new History(s);
    h.begin(NOBODY);
    s.insert({ ...s.slide('d')!, id: 'e', parentId: 'd', scale: 0.1 });
    h.commit(NOBODY);
    let cam: Camera = { anchorId: 'e', x: 0, y: 0, w: 100, rot: 0 };
    h.undo((doomed) => (cam = rehome(s, cam, doomed)));
    expect(cam.anchorId).toBe('d');
  });
});

describe('deck files', () => {
  const file = (change: (d: { scene: ReturnType<Scene['toData']>; [k: string]: unknown }) => void = () => {}) => {
    const s = nested();
    s.insert(text('t', 'b'));
    const d = { format: 'zui-canvas', version: 1, title: 'Test', scene: s.toData(), assets: {} };
    change(d);
    return JSON.stringify(d);
  };
  it('accepts what the app writes', () => {
    const d = parseDeckFile(file());
    expect(d.title).toBe('Test');
    expect(d.scene).toEqual(JSON.parse(file()).scene);
  });
  it.each([
    ['text that is not JSON', 'nope', /not valid JSON/],
    ['some other JSON', '{"nodes":[]}', /not a ZUI Canvas deck/],
    ['a newer version', file((d) => (d.version = 2)), /newer version/],
    ['no nodes', file((d) => (d.scene.nodes = [])), /damaged/],
    ['a zero scale', file((d) => (d.scene.nodes[2] = { ...d.scene.nodes[2]!, scale: 0 })), /damaged/],
    ['an orphan', file((d) => (d.scene.nodes[2] = { ...d.scene.nodes[2]!, parentId: 'ghost' })), /not attached/],
    ['a loop', file((d) => (d.scene.nodes[1] = { ...d.scene.nodes[1]!, parentId: 'c' })), /not attached/],
    ['a duplicate id', file((d) => d.scene.nodes.push(d.scene.nodes[2]!)), /share the id/],
    ['a bad path entry', file((d) => d.scene.slideOrder.push('t')), /not a slide/],
    ['a missing image', file((d) => d.scene.nodes.push({ id: 'i', type: 'image', parentId: 'a', x: 0, y: 0, w: 1, h: 1, scale: 1, rot: 0, assetId: 'gone', name: '' })), /image is missing/],
    ['a remote image', file((d) => (d.assets = { z: { name: 'z', src: 'https://example.com/a.png' } })), /damaged/],
  ])('refuses %s', (_, json, message) => {
    expect(() => parseDeckFile(json)).toThrow(message);
  });
});

describe('deck storage', () => {
  it('saves, lists, renames, copies and deletes', async () => {
    const d = await createDeck('One', nested().toData());
    expect((await loadDeck(d.id))?.scene.slideOrder).toHaveLength(4);
    const rev = await saveDeck(d.id, { title: 'One b', scene: d.scene }, 1);
    expect(rev).toBe(2);
    await renameDeck(d.id, 'Uno');
    const copy = await duplicateDeck(d.id);
    expect((await listDecks()).map((m) => m.title).sort()).toEqual(['Uno', 'Uno copy']);
    await deleteDeck(d.id);
    await deleteDeck(copy!.id);
    expect(await listDecks()).toEqual([]);
  });
  it('refuses to overwrite a newer save from another tab', async () => {
    const d = await createDeck('Two', nested().toData());
    await saveDeck(d.id, { title: 'tab A', scene: d.scene }, 1);
    await expect(saveDeck(d.id, { title: 'tab B', scene: d.scene }, 1)).rejects.toBeInstanceOf(ConflictError);
    expect((await loadDeck(d.id))?.title).toBe('tab A');
    expect(await saveDeck(d.id, { title: 'tab B', scene: d.scene }, 1, true)).toBe(3);
    await deleteDeck(d.id);
  });
  it('stores an image once and sweeps it when unused', async () => {
    const a = await putAsset(new Blob(['same'], { type: 'image/png' }), 'a');
    const b = await putAsset(new Blob(['same'], { type: 'image/png' }), 'b');
    expect(b.id).toBe(a.id);
    const s = nested();
    s.insert({ id: 'i', type: 'image', parentId: 'a', x: 0, y: 0, w: 9, h: 9, scale: 1, rot: 0, assetId: a.id, name: 'a' });
    const d = await createDeck('Pic', s.toData());
    expect(await sweepAssets(-1)).toBe(0);
    await deleteDeck(d.id);
    expect(await sweepAssets(-1)).toBe(1);
    expect(await getAssets([a.id])).toEqual([]);
  });
});

describe('drawing helpers', () => {
  it('snaps edges and centres within reach', () => {
    const r = snapBox({ x0: 103, y0: 40, x1: 203, y1: 90 }, [{ x0: 100, y0: 200, x1: 300, y1: 260 }], 6);
    expect(r.dx).toBe(-3);
    expect(r.dy).toBe(0);
    expect(r.guides.length).toBeGreaterThan(0);
  });
  it('simplifies a straight line to its ends and keeps corners', () => {
    const row = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 0 }));
    expect(simplify(row, 0.5)).toHaveLength(2);
    expect(simplify([...row, ...row.map((p) => ({ x: 49, y: p.x }))], 0.5)).toHaveLength(3);
    expect(boundsOf(row)).toEqual({ x0: 0, y0: 0, x1: 49, y1: 0 });
  });
});
