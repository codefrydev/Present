'use client';

import { Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { logZoom, poseFor, zoomParts } from '@/engine/camera';
import type { View } from '@/engine/view';
import { cx } from '@/lib/cx';
import { IconButton } from './controls';

interface Props {
  view: View;
  /** Changes whenever slides are added, moved or renamed. */
  version: number;
  current: string | null;
  onPick: (slideId: string) => void;
  onFit?: () => void;
  /** Leave out the zoom buttons. */
  bare?: boolean;
  className?: string;
}

const AXIS = 44;
const PAD = 14;

/**
 * Log-scale ruler of the deck's depth. Each slide is marked at the magnification it is seen
 * at; the pointer shows where the camera is.
 */
export function DepthRuler({ view, version, current, onPick, onFit, bare, className }: Props) {
  const body = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const readout = useRef<HTMLOutputElement>(null);
  const range = useRef({ lo: 0, hi: 1, h: 1 });

  // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene changes in place; version says when
  const slides = useMemo(() => view.scene.slideOrder.map((id) => ({ id, title: view.scene.slide(id)?.title ?? '' })), [view, version]);

  useEffect(() => {
    const draw = () => {
      const el = canvas.current;
      const box = body.current;
      if (!el || !box) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (h < 20) return;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const { scene } = view;
      const zoom = view.zoom;
      const levels = slides.map((s) => {
        const pose = poseFor(scene, s.id, view.aspect);
        return pose ? logZoom(scene, pose, view.aspect) : 0;
      });
      let lo = Math.min(zoom, ...levels);
      let hi = Math.max(zoom, ...levels);
      const slack = Math.max(0, 1.6 - (hi - lo)) / 2 + (hi - lo) * 0.03;
      lo -= slack;
      hi += slack;
      range.current = { lo, hi, h };
      const y = (log: number) => PAD + ((log - lo) / (hi - lo)) * (h - PAD * 2);

      const css = getComputedStyle(box);
      const [ink, soft, rule, mark] = ['--c-ink', '--c-ink-2', '--c-rule-2', '--c-mark'].map((v) => css.getPropertyValue(v).trim());
      const ctx = el.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = rule!;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(AXIS + 0.5, PAD / 2);
      ctx.lineTo(AXIS + 0.5, h - PAD / 2);

      // Decades, with 2 to 9 between them while there is room.
      const perDecade = (h - PAD * 2) / (hi - lo);
      const every = Math.max(1, Math.ceil(22 / perDecade));
      const plain = `11px ${css.fontFamily}`;
      const small = `8.5px ${css.fontFamily}`;
      ctx.font = plain;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = soft!;
      for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) {
        if (perDecade > 46) {
          for (let m = 2; m < 10; m++) {
            const yy = Math.round(y(k + Math.log10(m))) + 0.5;
            if (yy > PAD / 2 && yy < h - PAD / 2) {
              ctx.moveTo(AXIS - (m === 5 ? 6 : 3), yy);
              ctx.lineTo(AXIS, yy);
            }
          }
        }
        const yy = Math.round(y(k)) + 0.5;
        if (yy < PAD / 2 || yy > h - PAD / 2) continue;
        ctx.moveTo(AXIS - 8, yy);
        ctx.lineTo(AXIS, yy);
        if (((k % every) + every) % every !== 0 || Math.abs(yy - y(zoom)) <= 9) continue;
        const { text, exp } = zoomParts(k);
        let x = AXIS - 11;
        if (exp) {
          ctx.font = small;
          ctx.fillText(exp, x, yy - 4);
          x -= ctx.measureText(exp).width + 0.5;
          ctx.font = plain;
        }
        ctx.fillText(text, x, yy);
      }
      ctx.stroke();

      // Slide marks, pushed apart where slides share a depth, tied to the axis by leaders.
      const gap = Math.min(20, (h - PAD * 2) / Math.max(1, levels.length));
      const spots = levels.map((l, i) => ({ i, at: y(l), y: y(l) })).sort((a, b) => a.at - b.at || a.i - b.i);
      spots.forEach((s, k) => k && (s.y = Math.max(s.y, spots[k - 1]!.y + gap)));
      for (let k = spots.length - 1, floor = h - 10; k >= 0; k--, floor = spots[k + 1]!.y - gap) spots[k]!.y = Math.min(spots[k]!.y, floor);
      const buttons = box.querySelectorAll<HTMLElement>('[data-mark]');
      for (const s of spots) {
        const b = buttons[s.i];
        if (b) {
          b.style.transform = `translateY(${(s.y - gap / 2).toFixed(1)}px)`;
          b.style.height = `${gap}px`;
          b.style.visibility = 'visible';
        }
        const on = slides[s.i]!.id === current;
        ctx.beginPath();
        ctx.strokeStyle = on ? mark! : rule!;
        ctx.lineWidth = on ? 1.5 : 1;
        ctx.moveTo(AXIS, s.at);
        ctx.lineTo(AXIS + 9, s.y);
        ctx.stroke();
      }

      const at = y(zoom);
      ctx.fillStyle = ink!;
      ctx.beginPath();
      ctx.moveTo(AXIS + 1, at);
      ctx.lineTo(AXIS - 12, at - 6);
      ctx.lineTo(AXIS - 12, at + 6);
      ctx.fill();
      if (readout.current) {
        const { text, exp, tail } = zoomParts(zoom);
        const [base, sup, end] = readout.current.children;
        base!.textContent = text;
        sup!.textContent = exp;
        end!.textContent = tail;
      }
    };
    draw();
    const off = view.onFrame(draw);
    const ro = new ResizeObserver(draw);
    if (body.current) ro.observe(body.current);
    window.addEventListener('zui-theme', draw);
    return () => {
      off();
      ro.disconnect();
      window.removeEventListener('zui-theme', draw);
    };
  }, [view, slides, current]);

  const scrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') {
      if ((e.target as HTMLElement).closest('[data-mark]')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { lo, hi, h } = range.current;
    const p = (e.clientY - e.currentTarget.getBoundingClientRect().top - PAD) / (h - PAD * 2);
    const target = lo + Math.min(1, Math.max(0, p)) * (hi - lo);
    view.zoomAt({ x: view.vw / 2, y: view.vh / 2 }, 10 ** (target - view.zoom));
  };
  const zoomBy = (f: number) => view.zoomAt({ x: view.vw / 2, y: view.vh / 2 }, f);

  return (
    <div role="group" aria-label="Depth ruler" className={cx('flex w-[76px] shrink-0 flex-col border-l border-rule bg-panel text-ink select-none', className)}>
      <output ref={readout} aria-label="Magnification" className="block h-9 truncate border-b border-rule px-1 text-center text-[14px] leading-9 tabular-nums"><span /><sup className="text-[10px] leading-none" /><span /></output>
      <div ref={body} onPointerDown={scrub} onPointerMove={scrub} className="relative min-h-0 flex-1 cursor-ns-resize touch-none">
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            data-mark
            title={s.title}
            aria-label={`Fly to slide ${i + 1}: ${s.title}`}
            aria-current={s.id === current ? 'true' : undefined}
            onClick={() => onPick(s.id)}
            className="invisible absolute top-0 right-0 flex w-[24px] items-center justify-center focus-visible:-outline-offset-1"
          >
            <span className={cx('w-[21px] rounded-sm text-center font-mono text-[11px] leading-[16px]', s.id === current ? 'bg-mark text-mark-ink' : 'text-ink hover:bg-sunk')}>{i + 1}</span>
          </button>
        ))}
      </div>
      {!bare && (
        <div className="flex flex-col items-center border-t border-rule py-1">
          <IconButton icon={Plus} label="Zoom in" keys="+" onClick={() => zoomBy(1.8)} />
          <IconButton icon={Minus} label="Zoom out" keys="−" onClick={() => zoomBy(1 / 1.8)} />
          {onFit && <IconButton icon={Maximize} label="Show everything" keys="Shift+1" size={16} onClick={onFit} />}
        </div>
      )}
    </div>
  );
}
