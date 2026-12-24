import type { FontKey, TextNode } from './types';

/** Installed fonts only, so an exported deck looks the same without bundling any. */
export const FONT_STACKS: Record<FontKey, string> = {
  sans: '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif',
  humanist: '"Gill Sans", "Gill Sans MT", Optima, Candara, "Noto Sans", sans-serif',
  serif: 'Georgia, "Times New Roman", "Liberation Serif", serif',
  slab: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", serif',
  mono: 'Menlo, Consolas, "Liberation Mono", monospace',
};

type FontSpec = Pick<TextNode, 'font' | 'bold' | 'italic'>;
export type TextSpec = FontSpec & Pick<TextNode, 'text' | 'fontSize' | 'lineHeight' | 'wrap' | 'w'>;

export const fontCss = (n: FontSpec, px: number) =>
  `${n.italic ? 'italic ' : ''}${n.bold ? 700 : 400} ${px}px ${FONT_STACKS[n.font]}`;

const REF = 100;
let measureCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

function measurer() {
  if (!measureCtx) {
    measureCtx =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(1, 1).getContext('2d')
        : (globalThis.document?.createElement('canvas').getContext('2d') ?? null);
  }
  return measureCtx;
}

/** Width of a run at the node's font size. Falls back to an estimate outside the browser. */
function widthOf(run: string, spec: TextSpec): number {
  const ctx = measurer();
  if (!ctx) return run.length * spec.fontSize * (spec.font === 'mono' ? 0.6 : spec.bold ? 0.56 : 0.51);
  ctx.font = fontCss(spec, REF);
  return (ctx.measureText(run).width / REF) * spec.fontSize;
}

export interface TextLayout {
  lines: string[];
  widths: number[];
  /** Widest line, or the wrap width. */
  w: number;
  h: number;
}

const cache = new Map<string, TextLayout>();

export function layoutText(spec: TextSpec): TextLayout {
  const key = `${spec.font}|${spec.bold}|${spec.italic}|${spec.fontSize}|${spec.lineHeight}|${spec.wrap ? spec.w : '-'}|${spec.text}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const lines: string[] = [];
  for (const para of spec.text.split('\n')) {
    if (!spec.wrap) {
      lines.push(para);
      continue;
    }
    let line = '';
    // Break after spaces and hyphens, like the browser's own text box. A no-break space holds.
    for (const word of para.match(/[^ \t-]*(?:-+|[ \t]+|$)/g) ?? ['']) {
      if (!word) continue;
      if (line && widthOf((line + word).trimEnd(), spec) > spec.w) {
        lines.push(line.trimEnd());
        line = '';
      }
      line += word;
      while (line.trimEnd().length > 1 && widthOf(line.trimEnd(), spec) > spec.w) {
        let cut = line.length - 1;
        while (cut > 1 && widthOf(line.slice(0, cut), spec) > spec.w) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line.trimEnd());
  }
  const widths = lines.map((l) => widthOf(l, spec));
  const layout: TextLayout = {
    lines,
    widths,
    w: spec.wrap ? spec.w : Math.max(spec.fontSize * 0.5, ...widths),
    h: lines.length * spec.fontSize * spec.lineHeight,
  };
  if (cache.size > 2000) cache.clear();
  cache.set(key, layout);
  return layout;
}

/**
 * New box for a text node after its content or style changed. The top edge stays put, and
 * so does the edge or centre the text is aligned to.
 */
export function refitText(n: TextNode): Pick<TextNode, 'x' | 'y' | 'w' | 'h'> {
  const { w, h } = layoutText(n);
  const dw = w - n.w;
  const dh = h - n.h;
  const ox = n.align === 'left' ? dw / 2 : n.align === 'right' ? -dw / 2 : 0;
  const oy = dh / 2;
  const c = Math.cos(n.rot) * n.scale;
  const s = Math.sin(n.rot) * n.scale;
  return { x: n.x + ox * c - oy * s, y: n.y + ox * s + oy * c, w, h };
}
