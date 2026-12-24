import type { DeckFile } from '@/storage/schema';
import { architectureDeck } from './architecture';
import { DeckBuilder, INK, SOFT } from './build';
import { cellDeck } from './cell';
import { scaleDeck } from './scale';
import { walkthroughDeck } from './walkthrough';

export interface Template {
  slug: string;
  name: string;
  /** One line for the gallery. */
  summary: string;
  /** What to notice or change. */
  about: string;
  build: () => DeckFile;
}

function blankDeck(): DeckFile {
  const d = new DeckBuilder('Untitled deck', '#eef2f1');
  d.slide('s1', 'root', 'Slide 1');
  d.text('s1', -720, -120, 1440, 'Title', { fontSize: 120, bold: true, color: INK, lineHeight: 1.1 });
  d.text('s1', -720, 40, 1440, 'Double-click to edit', { fontSize: 48, color: SOFT });
  return d.build();
}

export const TEMPLATES: Template[] = [
  {
    slug: 'scale',
    name: 'From the Earth to an atom',
    summary: 'Eight objects nested at their true relative sizes, across 17 powers of ten.',
    about: 'Every slide sits inside the one before, scaled by the real ratio between them. Use it to see how deep nesting feels, or replace the objects with your own.',
    build: scaleDeck,
  },
  {
    slug: 'architecture',
    name: 'Architecture review',
    summary: 'A system diagram you open up box by box, down to one database table.',
    about: 'The Orders box on the first slide contains the second slide, which contains the third. Rename the boxes and keep the structure.',
    build: architectureDeck,
  },
  {
    slug: 'walkthrough',
    name: 'Product walkthrough',
    summary: 'One large mock-up, with slides laid over it as windows.',
    about: 'The slides after the first have no fill, so they act as frames on the drawing underneath. Swap the mock-up for a screenshot of your own product.',
    build: walkthroughDeck,
  },
  {
    slug: 'plant-cell',
    name: 'Plant cell lesson',
    summary: 'A labelled cell for class, with close-ups and a closing check.',
    about: 'Pupils keep their bearings because each close-up is found inside the full drawing. Speaker notes suggest what to ask.',
    build: cellDeck,
  },
  {
    slug: 'blank',
    name: 'Blank',
    summary: 'One empty slide.',
    about: 'A single 16:9 slide on an empty canvas.',
    build: blankDeck,
  },
];

export const findTemplate = (slug: string | null | undefined) => TEMPLATES.find((t) => t.slug === slug);
