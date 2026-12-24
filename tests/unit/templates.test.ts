import { describe, expect, it } from 'vitest';
import { Scene } from '@/engine/scene';
import { parseDeckFile } from '@/storage/schema';
import { TEMPLATES } from '@/templates';

describe.each(TEMPLATES.map((t) => [t.slug, t] as const))('template %s', (_, t) => {
  it('is a valid deck and builds the same way twice', () => {
    const json = JSON.stringify(t.build());
    expect(() => parseDeckFile(json)).not.toThrow();
    expect(JSON.stringify(t.build())).toBe(json);
  });
});

it('nests the scale deck at the real ratios', () => {
  const s = Scene.from(TEMPLATES[0]!.build().scene);
  expect(s.logScale('earth') - s.logScale('atom')).toBeCloseTo(Math.log10(3e7 / 4e-10), 9);
});
