'use client';

import { useEffect, useRef } from 'react';
import type { Editor } from '@/editor/editor';
import { FONT_STACKS } from '@/engine/text';

/** A text box laid exactly over the text being edited, at the same size, angle and wrap. */
export function TextOverlay({ ed }: { ed: Editor }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = ed.editingId;
  const node = id ? ed.scene.get(id) : undefined;
  const text = node?.type === 'text' ? node : undefined;

  useEffect(() => {
    const el = ref.current;
    if (!el || !id) return;
    const place = () => {
      const n = ed.scene.get(id);
      if (n?.type !== 'text') return;
      const t = ed.toScreen(id);
      // A hair of extra width keeps the browser from wrapping a line that only just fits.
      const w = n.w + n.fontSize * (n.wrap ? 0.02 : 0.6);
      const dx = n.wrap || n.align === 'center' ? 0 : ((n.align === 'left' ? 1 : -1) * (w - n.w)) / 2;
      el.style.width = `${w}px`;
      el.style.height = `${n.h}px`;
      el.style.transform = `translate(${t.x}px, ${t.y}px) rotate(${t.rot}rad) scale(${t.scale}) translate(-50%, -50%) translateX(${dx}px)`;
    };
    place();
    el.focus({ preventScroll: true });
    el.select();
    const offFrame = ed.view.onFrame(place);
    const offState = ed.subscribe(place);
    return () => {
      offFrame();
      offState();
    };
  }, [ed, id]);

  if (!text) return null;
  return (
    <textarea
      ref={ref}
      aria-label="Slide text"
      value={text.text}
      spellCheck
      onChange={(e) => ed.typeText(e.target.value)}
      onBlur={() => ed.finishText()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          ed.finishText();
        }
      }}
      className="absolute top-0 left-0 z-10 m-0 block resize-none overflow-hidden border-0 bg-transparent p-0 outline-none select-text"
      style={{
        fontFamily: FONT_STACKS[text.font],
        fontSize: text.fontSize,
        fontWeight: text.bold ? 700 : 400,
        fontStyle: text.italic ? 'italic' : 'normal',
        lineHeight: text.lineHeight,
        textAlign: text.align,
        color: text.color,
        caretColor: ed.accent,
        whiteSpace: text.wrap ? 'pre-wrap' : 'pre',
        overflowWrap: 'anywhere',
        transformOrigin: '0 0',
      }}
    />
  );
}
