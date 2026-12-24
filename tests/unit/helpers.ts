import { Scene } from '@/engine/scene';
import type { ShapeNode, SlideNode, TextNode } from '@/engine/types';

export const slide = (id: string, parentId: string, o: Partial<SlideNode> = {}): SlideNode => ({
  id, parentId, type: 'slide', title: id, notes: '', x: 0, y: 0, w: 1000, h: 625, scale: 1, rot: 0,
  fill: '#ffffff', stroke: '#cccccc', strokeWidth: 2, ...o,
});
export const rect = (id: string, parentId: string, o: Partial<ShapeNode> = {}): ShapeNode => ({
  id, parentId, type: 'shape', shape: 'rect', x: 0, y: 0, w: 100, h: 60, scale: 1, rot: 0,
  fill: '#336699', stroke: '#000000', strokeWidth: 1, dash: 'solid', radius: 0, ...o,
});
export const text = (id: string, parentId: string, o: Partial<TextNode> = {}): TextNode => ({
  id, parentId, type: 'text', text: 'Hello', x: 0, y: 0, w: 200, h: 40, scale: 1, rot: 0, fontSize: 30, font: 'sans',
  bold: false, italic: false, align: 'left', color: '#000000', lineHeight: 1.2, wrap: false, ...o,
});

/** root > a > b > c, each much smaller than its parent, plus a rotated sibling d. */
export function nested(scale = 0.01): Scene {
  const s = Scene.empty();
  s.insert(slide('a', 'root'));
  s.insert(slide('b', 'a', { x: 210, y: -90, scale, rot: 0.3 }));
  s.insert(slide('c', 'b', { x: -120, y: 40, scale, rot: -1.1 }));
  s.insert(slide('d', 'a', { x: -300, y: 120, scale: 0.2, rot: 6 }));
  s.setOrder(['a', 'b', 'c', 'd']);
  return s;
}
