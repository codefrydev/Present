import type { SceneData } from '@/engine/types';
import { ConflictError, saveDeck } from './db';

export type SaveState = 'saved' | 'pending' | 'saving' | 'conflict' | 'failed';

const DELAY = 700;
const CHANNEL = 'zui-canvas-saves';

/** Saves shortly after each change, and at once when the tab is hidden. */
export class Autosave {
  state: SaveState = 'saved';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  private readonly abort = new AbortController();

  constructor(
    private readonly id: string,
    private rev: number,
    private readonly read: () => { title: string; scene: SceneData },
    private readonly onState: (s: SaveState) => void,
  ) {
    const flush = () => void this.flush();
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush(), { signal: this.abort.signal });
    window.addEventListener('pagehide', flush, { signal: this.abort.signal });
    this.channel?.addEventListener('message', (e: MessageEvent<{ id: string; rev: number }>) => {
      if (e.data.id === this.id && e.data.rev > this.rev) this.set('conflict');
    });
  }

  private set(s: SaveState) {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }

  /** Call after every change to the deck. */
  touch() {
    if (this.state === 'conflict') return;
    this.set('pending');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), DELAY);
  }

  async flush(force = false): Promise<void> {
    clearTimeout(this.timer);
    if (this.running) await this.running;
    if (!force && this.state !== 'pending' && this.state !== 'failed') return;
    this.set('saving');
    this.running = saveDeck(this.id, this.read(), this.rev, force)
      .then((rev) => {
        this.rev = rev;
        this.channel?.postMessage({ id: this.id, rev });
        // A change that arrived mid-save has already moved the state back to pending.
        if (this.state === 'saving') this.set('saved');
      })
      .catch((e: unknown) => this.set(e instanceof ConflictError ? 'conflict' : 'failed'))
      .finally(() => {
        this.running = null;
      });
    await this.running;
  }

  dispose() {
    this.abort.abort();
    void this.flush().finally(() => this.channel?.close());
  }
}
