import type { Editor, Tool } from './editor';
import type { Input } from './input';

const TOOLS: Record<string, Tool> = { v: 'select', h: 'hand', s: 'slide', t: 'text', p: 'pen', r: 'rect', o: 'ellipse', d: 'diamond', l: 'line', a: 'arrow' };

export const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Runs an editor shortcut. Returns true when the key was used. */
export function handleKey(e: KeyboardEvent, ed: Editor, input: Input, present: () => void): boolean {
  if (typing(e.target) || document.querySelector('dialog[open]')) return false;
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  const onButton = e.target instanceof HTMLElement && e.target.closest('button, a, [role=menuitem]') !== null;

  if (mod) {
    switch (key) {
      case 'z':
        if (e.shiftKey) ed.redo();
        else ed.undo();
        return true;
      case 'y':
        ed.redo();
        return true;
      case 'd':
        ed.duplicate();
        return true;
      case 'a':
        ed.selectAll();
        return true;
      case 'enter':
        present();
        return true;
      default:
        return false;
    }
  }
  if (e.altKey) return false;

  // Matched by position, so Shift does not depend on the keyboard layout.
  if (e.shiftKey && e.code === 'Digit1') return ed.fit('all'), true;
  if (e.shiftKey && e.code === 'Digit2') return ed.fit('selection'), true;
  if (e.code === 'BracketRight') return ed.arrange(e.shiftKey ? 'front' : 'forward'), true;
  if (e.code === 'BracketLeft') return ed.arrange(e.shiftKey ? 'back' : 'backward'), true;

  const { view } = ed;
  const centre = { x: view.vw / 2, y: view.vh / 2 };
  const nudge = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case ' ':
      if (onButton) return false;
      input.holdSpace(true);
      return true;
    case 'Escape':
      if (input.abandon()) return true;
      if (ed.tool !== 'select') ed.setTool('select');
      else ed.select([]);
      return true;
    case 'Delete':
    case 'Backspace':
      ed.remove();
      return true;
    case 'Enter': {
      const n = ed.selected[0];
      if (onButton || ed.selected.length !== 1 || !n) return false;
      if (n.type === 'text') ed.editText(n.id);
      else if (n.type === 'slide') ed.flyToSlide(n.id);
      return true;
    }
    case 'PageDown':
      ed.stepSlide(1);
      return true;
    case 'PageUp':
      ed.stepSlide(-1);
      return true;
    case 'ArrowLeft':
    case 'ArrowRight':
    case 'ArrowUp':
    case 'ArrowDown': {
      if (ed.selection.size === 0) return false;
      const dx = e.key === 'ArrowLeft' ? -nudge : e.key === 'ArrowRight' ? nudge : 0;
      const dy = e.key === 'ArrowUp' ? -nudge : e.key === 'ArrowDown' ? nudge : 0;
      ed.nudge(dx, dy);
      return true;
    }
    case '+':
    case '=':
      view.zoomAt(centre, 1.8);
      return true;
    case '-':
    case '_':
      view.zoomAt(centre, 1 / 1.8);
      return true;
  }
  const tool = !e.shiftKey ? TOOLS[key] : undefined;
  if (!tool) return false;
  ed.setTool(tool);
  return true;
}
