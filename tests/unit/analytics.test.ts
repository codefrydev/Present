import { describe, expect, it } from 'vitest';
import { safePage } from '@/lib/analytics';

const at = (path: string) => safePage(`https://codefrydev.in${path}`);

describe('what analytics is told about a page', () => {
  it('leaves out deck ids and slide numbers', () => {
    expect(at('/studio/?deck=my1secret')).toEqual({ page_location: 'https://codefrydev.in/studio/', page_title: 'Studio' });
    expect(at('/present/?deck=my1secret&slide=3&role=speaker').page_location).toBe('https://codefrydev.in/present/');
  });
  it('keeps campaign tags and nothing else', () => {
    expect(at('/?utm_source=news&email=a@b.c&utm_medium=mail#x').page_location).toBe('https://codefrydev.in/?utm_source=news&utm_medium=mail');
  });
  it('names pages itself', () => {
    expect(at('/templates/plant-cell/').page_title).toBe('Template: plant-cell');
    expect(at('/nowhere/').page_title).toBe('Not found');
  });
});
