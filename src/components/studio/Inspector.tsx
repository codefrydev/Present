'use client';

import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical,
  AlignVerticalSpaceAround, Bold, BringToFront, ChevronDown, ChevronUp, Copy, Italic, SendToBack, TextAlignCenter, TextAlignEnd, TextAlignStart, Trash2, type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ColorField } from '@/components/ui/ColorField';
import { Button, Check, Field, IconButton, NumberInput, RangeInput, SelectInput, TextInput } from '@/components/ui/controls';
import type { Align, Editor, Layer } from '@/editor/editor';
import type { WheelMode } from '@/editor/input';
import type { ContentNode, FontKey, ShapeNode, SlideNode, StrokeNode, TextNode } from '@/engine/types';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-rule px-3.5 py-3.5 last:border-b-0">
      <h2 className="mb-2.5 text-[14px] font-semibold">{title}</h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

const ALIGN: [Align, string, LucideIcon][] = [
  ['left', 'Align left edges', AlignStartVertical], ['center', 'Align centres across', AlignCenterVertical], ['right', 'Align right edges', AlignEndVertical],
  ['top', 'Align top edges', AlignStartHorizontal], ['middle', 'Align centres down', AlignCenterHorizontal], ['bottom', 'Align bottom edges', AlignEndHorizontal],
];
const LAYERS: [Layer, string, string, LucideIcon][] = [
  ['front', 'Bring to front', 'Shift+]', BringToFront], ['forward', 'Bring forward', ']', ChevronUp], ['backward', 'Send backward', '[', ChevronDown], ['back', 'Send to back', 'Shift+[', SendToBack],
];
const FONTS: [FontKey, string][] = [['sans', 'Sans'], ['humanist', 'Humanist'], ['serif', 'Serif'], ['slab', 'Slab'], ['mono', 'Mono']];
const RATIOS: Record<string, number> = { '16:9': 16 / 9, '16:10': 1.6, '4:3': 4 / 3, '1:1': 1, '9:16': 9 / 16 };
const NAMES: Record<ContentNode['type'], string> = { slide: 'Slide', text: 'Text', shape: 'Shape', image: 'Image', stroke: 'Pen stroke' };

const degrees = (rad: number) => {
  const d = ((((rad * 180) / Math.PI) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
};

export function Inspector({ ed, wheel, onWheel }: { ed: Editor; wheel: WheelMode; onWheel: (m: WheelMode) => void }) {
  const sel = ed.selected;
  const one = sel.length === 1 ? sel[0]! : null;
  const slide = one ? (one.type === 'slide' ? one : null) : sel.length === 0 ? (ed.activeSlide ?? null) : null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {ed.tool === 'pen' && <PenSection ed={ed} />}
      {slide && <SlideSection ed={ed} n={slide} />}
      {one?.type === 'text' && <TextSection ed={ed} n={one} />}
      {one?.type === 'shape' && <ShapeSection ed={ed} n={one} />}
      {one?.type === 'stroke' && <StrokeSection ed={ed} n={one} />}
      {one?.type === 'image' && (
        <Section title="Image">
          <TextInput label="Description" value={one.name} onChange={(name) => ed.patch({ name }, 'name')} />
        </Section>
      )}
      {sel.length > 1 && <ManySection ed={ed} sel={sel} />}
      {sel.length > 0 && (
        <Section title={one ? `Arrange ${NAMES[one.type].toLowerCase()}` : 'Arrange'}>
          {one && (
            <NumberInput label="Rotation, degrees" value={degrees(one.rot)} step={1} onChange={(v) => ed.patch({ rot: (v * Math.PI) / 180 }, 'rot')} className="w-28" />
          )}
          <div className="flex gap-1">
            {LAYERS.map(([to, label, keys, icon]) => <IconButton key={to} icon={icon} label={label} keys={keys} onClick={() => ed.arrange(to)} />)}
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => ed.duplicate()}><Copy size={15} aria-hidden />Duplicate</Button>
            <Button tone="danger" className="flex-1" onClick={() => ed.remove()}><Trash2 size={15} aria-hidden />Delete</Button>
          </div>
        </Section>
      )}
      {sel.length === 0 && <DeckSection ed={ed} wheel={wheel} onWheel={onWheel} />}
    </div>
  );
}

function SlideSection({ ed, n }: { ed: Editor; n: SlideNode }) {
  const ratio = Object.entries(RATIOS).find(([, r]) => Math.abs(n.w / n.h - r) < 0.01)?.[0] ?? 'custom';
  const patch = (p: Partial<SlideNode>, key: string) => ed.patch(p, key, [n.id]);
  return (
    <Section title={`Slide ${ed.scene.slideOrder.indexOf(n.id) + 1}`}>
      <TextInput label="Title" value={n.title} onChange={(title) => patch({ title }, 'title')} />
      <Field label="Speaker notes">
        {(id) => (
          <textarea id={id} value={n.notes} rows={4} onChange={(e) => patch({ notes: e.target.value }, 'notes')} placeholder="Only you see these while presenting" className="w-full resize-y rounded-md border border-rule-2 bg-panel px-2.5 py-2 text-[14px] leading-snug placeholder:text-ink-2 hover:border-ink" />
        )}
      </Field>
      <ColorField label="Background" alpha value={n.fill} onChange={(fill) => patch({ fill }, 'fill')} />
      <ColorField label="Border" alpha value={n.stroke} onChange={(stroke) => patch({ stroke }, 'stroke')} />
      <SelectInput
        label="Shape"
        value={ratio}
        options={[...Object.keys(RATIOS).map((r): [string, string] => [r, r]), ...(ratio === 'custom' ? [['custom', 'Custom'] as [string, string]] : [])]}
        onChange={(r) => RATIOS[r] && patch({ h: Math.round(n.w / RATIOS[r]) }, 'ratio')}
      />
    </Section>
  );
}

function TextSection({ ed, n }: { ed: Editor; n: TextNode }) {
  const patch = (p: Partial<TextNode>, key: string) => {
    ed.patch(p, key);
    if (p.font) ed.setBrush({ font: p.font });
    if (p.color) ed.setBrush({ color: p.color });
  };
  const aligns: [TextNode['align'], string, LucideIcon][] = [['left', 'Left', TextAlignStart], ['center', 'Centre', TextAlignCenter], ['right', 'Right', TextAlignEnd]];
  return (
    <Section title="Text">
      <div className="grid grid-cols-2 gap-2">
        <SelectInput label="Font" value={n.font} options={FONTS} onChange={(font) => patch({ font }, 'font')} />
        <NumberInput label="Size" value={n.fontSize} min={1} max={2000} onChange={(fontSize) => patch({ fontSize }, 'size')} />
      </div>
      <div className="flex gap-1">
        <IconButton icon={Bold} label="Bold" active={n.bold} onClick={() => patch({ bold: !n.bold }, 'bold')} />
        <IconButton icon={Italic} label="Italic" active={n.italic} onClick={() => patch({ italic: !n.italic }, 'italic')} />
        <span className="mx-1 w-px self-stretch bg-rule" />
        {aligns.map(([a, label, icon]) => <IconButton key={a} icon={icon} label={label} active={n.align === a} onClick={() => patch({ align: a }, 'align')} />)}
      </div>
      <NumberInput label="Line height" value={n.lineHeight} step={0.05} min={0.6} max={3} digits={2} onChange={(lineHeight) => patch({ lineHeight }, 'lh')} className="w-28" />
      <Check label="Wrap at box width" checked={n.wrap} onChange={(wrap) => patch({ wrap }, 'wrap')} />
      <ColorField label="Colour" value={n.color} onChange={(color) => patch({ color }, 'color')} />
    </Section>
  );
}

function ShapeSection({ ed, n }: { ed: Editor; n: ShapeNode }) {
  const open = n.shape === 'line' || n.shape === 'arrow';
  const patch = (p: Partial<ShapeNode>, key: string) => {
    ed.patch(p, key);
    // The next shape starts out looking like this one. A line has no fill to pass on.
    const { fill, stroke, dash, radius } = p;
    const next = { ...(fill && !open && { fill }), ...(stroke && { stroke }), ...(dash && { dash }), ...(radius !== undefined && { radius }) };
    if (Object.keys(next).length) ed.setBrush(next);
  };
  const names: Record<ShapeNode['shape'], string> = { rect: 'Rectangle', ellipse: 'Ellipse', pill: 'Pill', diamond: 'Diamond', line: 'Line', arrow: 'Arrow' };
  const swaps = (open ? ['line', 'arrow'] : ['rect', 'ellipse', 'pill', 'diamond']) as ShapeNode['shape'][];
  return (
    <Section title={names[n.shape]}>
      <SelectInput label="Kind" value={n.shape} options={swaps.map((s) => [s, names[s]])} onChange={(shape) => patch({ shape }, 'shape')} />
      {!open && <ColorField label="Fill" alpha value={n.fill} onChange={(fill) => patch({ fill }, 'fill')} />}
      <ColorField label={open ? 'Colour' : 'Outline'} alpha={!open} value={n.stroke} onChange={(stroke) => patch({ stroke }, 'stroke')} />
      <div className="grid grid-cols-2 gap-2">
        <NumberInput label={open ? 'Thickness' : 'Outline width'} value={n.strokeWidth} min={open ? 0.1 : 0} max={400} digits={2} onChange={(strokeWidth) => patch({ strokeWidth }, 'sw')} />
        <SelectInput label="Style" value={n.dash} options={[['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']]} onChange={(dash) => patch({ dash }, 'dash')} />
      </div>
      {n.shape === 'rect' && <NumberInput label="Corner radius" value={n.radius} min={0} max={5000} onChange={(radius) => patch({ radius }, 'radius')} className="w-28" />}
    </Section>
  );
}

function StrokeSection({ ed, n }: { ed: Editor; n: StrokeNode }) {
  return (
    <Section title="Pen stroke">
      <ColorField label="Colour" value={n.stroke} onChange={(stroke) => ed.patch({ stroke }, 'stroke')} />
      <NumberInput label="Thickness" value={n.strokeWidth} min={0.1} max={400} digits={2} onChange={(strokeWidth) => ed.patch({ strokeWidth }, 'sw')} className="w-28" />
    </Section>
  );
}

function PenSection({ ed }: { ed: Editor }) {
  return (
    <Section title="Pen">
      <ColorField label="Colour" value={ed.brush.penColor} onChange={(penColor) => ed.setBrush({ penColor })} />
      <RangeInput label="Thickness on screen" min={1} max={40} step={1} value={ed.brush.penWidth} onChange={(penWidth) => ed.setBrush({ penWidth })} format={(v) => `${v} px`} />
    </Section>
  );
}

function ManySection({ ed, sel }: { ed: Editor; sel: ContentNode[] }) {
  const inks = sel.filter((n) => 'stroke' in n);
  const texts = sel.filter((n) => n.type === 'text');
  const fills = sel.filter((n) => 'fill' in n);
  return (
    <Section title={`${sel.length} objects`}>
      <div className="flex flex-wrap gap-1">
        {ALIGN.map(([how, label, icon]) => <IconButton key={how} icon={icon} label={label} onClick={() => ed.align(how)} />)}
        <IconButton icon={AlignHorizontalSpaceAround} label="Space evenly across" disabled={sel.length < 3} onClick={() => ed.distribute('x')} />
        <IconButton icon={AlignVerticalSpaceAround} label="Space evenly down" disabled={sel.length < 3} onClick={() => ed.distribute('y')} />
      </div>
      {fills.length > 0 && <ColorField label="Fill" alpha value={(fills[0] as ShapeNode).fill} onChange={(fill) => ed.patch({ fill }, 'fill')} />}
      {inks.length > 0 && <ColorField label="Outline" alpha value={(inks[0] as ShapeNode).stroke} onChange={(stroke) => ed.patch({ stroke }, 'stroke')} />}
      {texts.length > 0 && <ColorField label="Text colour" value={(texts[0] as TextNode).color} onChange={(color) => ed.patch({ color }, 'color')} />}
    </Section>
  );
}

function DeckSection({ ed, wheel, onWheel }: { ed: Editor; wheel: WheelMode; onWheel: (m: WheelMode) => void }) {
  const { meta } = ed.scene;
  return (
    <Section title="Deck">
      <ColorField label="Canvas" value={meta.background} onChange={(background) => ed.setMeta({ background }, 'bg')} />
      <Check label="Show grid" checked={meta.grid} onChange={(grid) => ed.setMeta({ grid }, 'grid')} />
      <RangeInput label="Flight time" min={0.5} max={2.5} step={0.1} value={meta.flight.pace} onChange={(pace) => ed.setMeta({ flight: { ...meta.flight, pace } }, 'pace')} format={(v) => `${v.toFixed(1)}×`} />
      <RangeInput label="Flight height" min={0.8} max={2.2} step={0.05} value={meta.flight.arc} onChange={(arc) => ed.setMeta({ flight: { ...meta.flight, arc } }, 'arc')} format={(v) => (v < 1.2 ? 'Low' : v < 1.7 ? 'Medium' : 'High')} />
      <SelectInput label="Scrolling on this device" value={wheel} options={[['zoom', 'Zooms'], ['pan', 'Pans']]} onChange={onWheel} />
    </Section>
  );
}
