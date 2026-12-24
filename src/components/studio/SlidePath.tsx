'use client';

import { ChevronDown, Ellipsis, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, IconButton, Menu, MenuItem } from '@/components/ui/controls';
import { Zoom } from '@/components/ui/Zoom';
import type { Editor } from '@/editor/editor';
import { logZoom, poseFor } from '@/engine/camera';
import { cx } from '@/lib/cx';
import { StillCanvas } from './StillCanvas';

/** The slides in presenting order. Indents show nesting. */
export function SlidePath({ ed, onDone }: { ed: Editor; onDone?: () => void }) {
  const { scene, view } = ed;
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ id: string; to: number } | null>(null);
  const order = scene.slideOrder;
  const activeId = ed.activeSlide?.id ?? null;

  useEffect(() => {
    if (activeId) list.current?.querySelector(`[data-slide="${CSS.escape(activeId)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const press = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('[data-menu]')) return;
    const el = e.currentTarget;
    const y0 = e.clientY;
    let to = -1;
    const move = (m: PointerEvent) => {
      if (to < 0 && Math.abs(m.clientY - y0) < 6) return;
      if (to < 0) el.setPointerCapture(m.pointerId);
      const rows = [...(list.current?.children ?? [])];
      to = rows.filter((r) => {
        const b = r.getBoundingClientRect();
        return (r as HTMLElement).dataset.slide !== id && m.clientY > b.top + b.height / 2;
      }).length;
      setDrag({ id, to });
    };
    const stop = (m: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', stop);
      el.removeEventListener('pointercancel', stop);
      setDrag(null);
      if (m.type === 'pointerup' && to >= 0) {
        ed.moveSlide(id, to);
        // The click that follows a drag should not also fly to the slide.
        el.addEventListener('click', (c) => c.stopPropagation(), { capture: true, once: true });
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  };

  const others = drag ? order.filter((s) => s !== drag.id) : order;
  const before = drag ? others[drag.to] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol ref={list} aria-label="Slides" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
        {order.map((id, i) => {
          const s = scene.slide(id);
          if (!s) return null;
          const pose = poseFor(scene, id, view.aspect);
          const on = id === activeId;
          const title = s.title || 'Untitled slide';
          return (
            <li
              key={id}
              data-slide={id}
              className={cx(
                'group relative flex items-center border-l-3 pr-1',
                on ? 'border-mark bg-mark-wash' : 'border-transparent hover:bg-sunk',
                drag?.id === id && 'opacity-40',
                before === id && 'before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:bg-mark',
                drag && !before && others.at(-1) === id && 'after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-mark',
              )}
            >
              <button
                type="button"
                aria-current={on ? 'true' : undefined}
                onPointerDown={(e) => press(e, id)}
                onClick={() => {
                  ed.flyToSlide(id);
                  onDone?.();
                }}
                className="flex min-w-0 flex-1 touch-pan-y items-center gap-2.5 py-1.5 pl-2 text-left focus-visible:-outline-offset-2"
                style={{ paddingLeft: 8 + Math.min(4, scene.depth(id)) * 9 }}
              >
                <StillCanvas scene={scene} slideId={id} assets={view.assets} version={ed.revision} width={72} className="w-[72px] shrink-0 border border-rule-2" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13.5px] leading-tight">{i + 1}. {title}</span>
                  <span className="text-[12.5px] text-ink-2">{pose && <Zoom log={logZoom(scene, pose, view.aspect)} />}</span>
                </span>
              </button>
              <div data-menu className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                <Menu
                  label={`Actions for ${title}`}
                  align="right"
                  up={i > 3 && i > order.length - 4}
                  trigger={(p) => <IconButton icon={Ellipsis} label={`Actions for ${title}`} size={16} className="size-8" {...p} />}
                >
                  <MenuItem disabled={i === 0} onClick={() => ed.moveSlide(id, i - 1)}>Move up</MenuItem>
                  <MenuItem disabled={i === order.length - 1} onClick={() => ed.moveSlide(id, i + 1)}>Move down</MenuItem>
                  <MenuItem onClick={() => { ed.select([id]); ed.duplicate(); }}>Duplicate</MenuItem>
                  <MenuItem onClick={() => ed.remove([id])}>Delete</MenuItem>
                </Menu>
              </div>
            </li>
          );
        })}
        {order.length === 0 && <li className="px-4 py-6 text-[14px] text-ink-2">No slides yet. Add one to start the path.</li>}
      </ol>
      <div className="flex gap-px border-t border-rule p-2">
        <Button className="flex-1 rounded-r-none" onClick={() => ed.addSlide('after')}><Plus size={16} aria-hidden />Add slide</Button>
        <Menu
          label="Where to add a slide"
          align="right"
          up
          trigger={(p) => <Button aria-label="Choose where to add a slide" className="w-9 rounded-l-none border-l-0 px-0" {...p}><ChevronDown size={16} aria-hidden /></Button>}
        >
          <MenuItem onClick={() => ed.addSlide('after')} detail="Same size, next to it">After this slide</MenuItem>
          <MenuItem onClick={() => ed.addSlide('inside')} disabled={!ed.activeSlide} detail="A fifth of the size, nested">Inside this slide</MenuItem>
          <MenuItem onClick={() => ed.addSlide('view')} detail="Frames what is on screen now">From the current view</MenuItem>
        </Menu>
      </div>
    </div>
  );
}
