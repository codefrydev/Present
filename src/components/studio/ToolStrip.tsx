'use client';

import { Circle, Diamond, Frame, Hand, ImagePlus, Minus, MousePointer2, MoveUpRight, PenLine, Square, Type, createLucideIcon, type LucideIcon } from 'lucide-react';
import { Fragment } from 'react';
import { IconButton } from '@/components/ui/controls';
import type { Editor, Tool } from '@/editor/editor';

const PillIcon = createLucideIcon('pill-shape', [['rect', { x: '2', y: '7', width: '20', height: '10', rx: '5', key: 'r' }]]);

const GROUPS: [Tool, string, string | undefined, LucideIcon][][] = [
  [['select', 'Select', 'V', MousePointer2], ['hand', 'Hand', 'H', Hand]],
  [['slide', 'Draw a slide', 'S', Frame], ['text', 'Text', 'T', Type], ['pen', 'Pen', 'P', PenLine]],
  [['rect', 'Rectangle', 'R', Square], ['ellipse', 'Ellipse', 'O', Circle], ['diamond', 'Diamond', 'D', Diamond], ['pill', 'Pill', undefined, PillIcon], ['line', 'Line', 'L', Minus], ['arrow', 'Arrow', 'A', MoveUpRight]],
];

export function ToolStrip({ ed, onImage }: { ed: Editor; onImage: () => void }) {
  return (
    <div role="toolbar" aria-label="Tools" className="flex shrink-0 gap-0.5 p-1 max-[899px]:overflow-x-auto max-[899px]:overscroll-contain min-[900px]:w-[46px] min-[900px]:flex-col min-[900px]:items-center min-[900px]:overflow-y-auto min-[900px]:border-r min-[900px]:border-rule min-[900px]:bg-panel">
      {GROUPS.map((group, i) => (
        <Fragment key={group[0]![0]}>
          {i > 0 && <span className="shrink-0 bg-rule max-[899px]:mx-1 max-[899px]:w-px min-[900px]:my-1 min-[900px]:h-px min-[900px]:w-6" />}
          {group.map(([tool, label, keys, icon]) => (
            <IconButton key={tool} icon={icon} label={label} keys={keys} active={ed.tool === tool} onClick={() => ed.setTool(ed.tool === tool ? 'select' : tool)} />
          ))}
          {i === 1 && <IconButton icon={ImagePlus} label="Insert image" onClick={onImage} />}
        </Fragment>
      ))}
    </div>
  );
}
