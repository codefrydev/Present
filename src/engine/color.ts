/** Relative luminance of a #rrggbb colour, 0 to 1. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) return 1;
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => {
    const c = parseInt(v!, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const isDark = (hex: string) => luminance(hex) < 0.18;

/** True for 'transparent' and #rrggbb00. */
export const isClear = (color: string) => color === 'transparent' || /^#[0-9a-f]{6}00$/i.test(color);

export const isOpaque = (color: string) => /^#[0-9a-f]{6}(ff)?$/i.test(color);

export function splitAlpha(color: string): { hex: string; alpha: number } {
  if (color === 'transparent') return { hex: '#ffffff', alpha: 0 };
  const m = /^(#[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  return m ? { hex: m[1]!.toLowerCase(), alpha: m[2] ? parseInt(m[2], 16) / 255 : 1 } : { hex: '#000000', alpha: 1 };
}

export function joinAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return a === 255 ? hex : hex + a.toString(16).padStart(2, '0');
}
