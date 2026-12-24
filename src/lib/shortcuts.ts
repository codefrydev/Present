/** Shown in the docs and in button tooltips. "Mod" is Cmd on a Mac and Ctrl elsewhere. */
export const SHORTCUTS: { group: string; keys: [string, string][] }[] = [
  {
    group: 'Moving around',
    keys: [
      ['Scroll', 'Zoom at the pointer'],
      ['Shift + scroll', 'Pan'],
      ['Space + drag', 'Pan from anywhere'],
      ['Page Down / Page Up', 'Fly to the next or previous slide'],
      ['+ / −', 'Zoom in or out'],
      ['Shift + 1', 'Show everything'],
      ['Shift + 2', 'Show the selection'],
    ],
  },
  {
    group: 'Tools',
    keys: [
      ['V', 'Select'], ['H', 'Hand'], ['S', 'Slide'], ['T', 'Text'], ['P', 'Pen'], ['R', 'Rectangle'], ['O', 'Ellipse'], ['D', 'Diamond'], ['L', 'Line'], ['A', 'Arrow'],
    ],
  },
  {
    group: 'Editing',
    keys: [
      ['Shift + click', 'Add to or remove from the selection'],
      ['Shift + drag on empty canvas', 'Select everything in an area'],
      ['Alt + drag', 'Drag out a copy'],
      ['Mod while dragging', 'Move without snapping'],
      ['Arrow keys', 'Nudge by 1 px, or 10 with Shift'],
      ['Enter', 'Edit the selected text, or fly to the selected slide'],
      ['Mod + D', 'Duplicate'],
      ['Mod + C / X / V', 'Copy, cut, paste'],
      ['Mod + A', 'Select all in the current slide'],
      ['] / [', 'Bring forward, send backward'],
      ['Shift + ] / [', 'Bring to front, send to back'],
      ['Delete', 'Delete the selection'],
      ['Mod + Z', 'Undo'],
      ['Mod + Shift + Z', 'Redo'],
    ],
  },
  {
    group: 'Presenting',
    keys: [
      ['Mod + Enter', 'Present from the current slide'],
      ['→, Space, Page Down', 'Next slide'],
      ['←, Page Up', 'Previous slide'],
      ['Home / End', 'First or last slide'],
      ['O', 'Overview'],
      ['F', 'Full screen'],
      ['R', 'Show or hide the depth ruler'],
      ['S', 'Open speaker notes'],
      ['Esc', 'Leave'],
    ],
  },
];
