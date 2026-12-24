export interface AssetImage {
  img: HTMLImageElement;
  w: number;
  h: number;
  ready: boolean;
}

/** Decoded images by asset id. Where the bytes come from is the caller's concern. */
export class AssetCache {
  private readonly map = new Map<string, AssetImage>();
  private readonly listeners = new Set<() => void>();

  /** Calls back each time another image is ready to draw. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** src is a data: or blob: URL. */
  load(id: string, src: string): Promise<AssetImage> {
    const known = this.map.get(id);
    if (known) return known.img.decode().then(() => known, () => known);
    const img = new Image();
    const entry: AssetImage = { img, w: 0, h: 0, ready: false };
    this.map.set(id, entry);
    return new Promise((resolve) => {
      img.onload = () => {
        entry.w = img.naturalWidth;
        entry.h = img.naturalHeight;
        entry.ready = entry.w > 0;
        for (const fn of this.listeners) fn();
        resolve(entry);
      };
      img.onerror = () => resolve(entry);
      img.src = src;
    });
  }

  loadAll(sources: Record<string, string>): Promise<unknown> {
    return Promise.all(Object.entries(sources).map(([id, src]) => this.load(id, src)));
  }

  get(id: string): AssetImage | undefined {
    return this.map.get(id);
  }

  has(id: string): boolean {
    return this.map.has(id);
  }
}
