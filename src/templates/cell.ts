import { DeckBuilder, INK, MARK, SOFT, seeded } from './build';

const chloroplast = `
  <ellipse cx="200" cy="110" rx="192" ry="100" fill="#a9cf8e" stroke="${INK}" stroke-width="4"/>
  <ellipse cx="200" cy="110" rx="178" ry="87" fill="#c4dfae" stroke="#4d7a3c" stroke-width="3"/>
  <g stroke="#2f5a2a" stroke-width="2" fill="#5c9a4a">${[
    [80, 86, 5], [140, 62, 7], [200, 74, 8], [262, 60, 7], [318, 88, 5], [112, 142, 4], [232, 146, 4], [292, 140, 4],
  ].map(([x, y, n]) => Array.from({ length: n! }, (_, i) => `<rect x="${x! - 20}" y="${y! + i * 8}" width="40" height="7" rx="3.5"/>`).join('')).join('')}</g>
  <g stroke="#2f5a2a" stroke-width="3" fill="none"><path d="M100 104 H120"/><path d="M160 90 H180"/><path d="M220 98 H242"/><path d="M282 96 H298"/><path d="M132 158 H212"/><path d="M252 160 H272"/></g>`;

export function cellDeck() {
  const d = new DeckBuilder('Inside a plant cell', '#eef3e9');
  const rnd = seeded(42);

  d.slide('cell', 'root', 'The whole cell', { fill: '#fbfdf8', stroke: '#7d9170', notes: 'Ask what they notice first. Most say green; the vacuole is the biggest thing in the picture.' });
  d.text('cell', -750, -400, 520, 'A plant cell', { fontSize: 60, bold: true });
  d.text('cell', -750, -318, 420, 'Leaf cells like this are around 50\u00a0µm long. Find the largest part, then the greenest.', { fontSize: 27, color: SOFT });
  d.shape('cell', 'rect', 230, 20, 1010, 740, { fill: '#7f9f5f', stroke: INK, strokeWidth: 4, radius: 60 });
  d.shape('cell', 'rect', 230, 20, 960, 690, { fill: '#e3efd2', stroke: '#4d6b38', strokeWidth: 3, radius: 44 });
  d.shape('cell', 'rect', 300, 50, 580, 430, { fill: '#c9e2ee', stroke: '#4c86a3', strokeWidth: 3, radius: 150 });
  d.text('cell', 190, 34, 240, 'Vacuole', { fontSize: 30, align: 'center', color: '#2b6480' });
  const spots: [number, number, number][] = [[-20, -250, 0.1], [240, -262, -0.05], [500, -250, 0.12], [650, -40, 1.5], [648, 190, 1.62], [430, 318, 0.04], [160, 318, -0.06]];
  for (const [x, y, r] of spots) d.art('cell', 'Chloroplast', chloroplast, x, y, 400, 220, { scale: 0.42, rot: r });
  for (let i = 0; i < 60; i++) d.shape('cell', 'ellipse', -215 + rnd() * 150, -270 + rnd() * 560, 5, 5, { fill: '#8a9c78', strokeWidth: 0 });
  d.shape('cell', 'ellipse', -110, 110, 210, 210, { fill: '#e5cfa8', stroke: INK, strokeWidth: 3 });
  d.shape('cell', 'ellipse', -94, 122, 70, 70, { fill: '#b98a4e', stroke: INK, strokeWidth: 2 });
  d.line('cell', -520, 110, -222, 110, { stroke: INK });
  d.text('cell', -750, 92, 220, 'Nucleus', { fontSize: 28, align: 'right' });
  d.line('cell', -520, 250, -278, 250, { stroke: INK });
  d.text('cell', -750, 232, 220, 'Cell wall', { fontSize: 28, align: 'right' });
  d.line('cell', -520, -40, -106, -240, { stroke: INK });
  d.text('cell', -750, -58, 220, 'Chloroplast', { fontSize: 28, align: 'right' });

  d.slide('nuc', 'cell', 'Nucleus', { x: -94, y: 122, scale: 0.032, fill: '#f7eedd', stroke: '#8a6a3a', notes: 'The pores matter: instructions leave as RNA, DNA stays put.' });
  d.shape('nuc', 'ellipse', 380, 0, 760, 760, { fill: '#ecd9b3', stroke: INK, strokeWidth: 5 });
  d.shape('nuc', 'ellipse', 380, 0, 720, 720, { fill: '#f1e3c6', stroke: '#8a6a3a', strokeWidth: 3 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    d.shape('nuc', 'rect', 380 + Math.cos(a) * 370, Math.sin(a) * 370, 30, 22, { fill: '#fbfdf8', strokeWidth: 2, rot: a, radius: 4 });
  }
  d.shape('nuc', 'ellipse', 440, 70, 230, 230, { fill: '#b98a4e', stroke: INK, strokeWidth: 3 });
  d.text('nuc', 340, 54, 200, 'Nucleolus', { fontSize: 28, align: 'center', color: '#ffffff' });
  d.text('nuc', -740, -360, 660, 'Nucleus', { fontSize: 72, bold: true });
  d.text('nuc', -740, -256, 640, 'Holds the DNA. Copies of its instructions leave through the pores in the wall around it.', { fontSize: 36, color: SOFT });

  d.slide('chl', 'cell', 'Chloroplast', { x: 240, y: -262, scale: 0.02, rot: -0.05, fill: '#f2f8ec', stroke: '#4d7a3c', notes: 'Point out that a leaf looks green because of these alone.' });
  d.art('chl', 'Chloroplast', chloroplast, 260, 80, 400, 220, { scale: 2.45 });
  d.text('chl', -740, -390, 1000, 'Chloroplast', { fontSize: 72, bold: true });
  d.text('chl', -740, -288, 900, 'Turns light, water and carbon dioxide into sugar.', { fontSize: 36, color: SOFT });

  d.slide('gra', 'chl', 'Grana', { x: 258, y: 46, scale: 0.035, rot: 0.05, fill: '#f2f8ec', stroke: '#2f5a2a', notes: 'Stacking packs a lot of surface into a small space.' });
  for (let i = 0; i < 9; i++) {
    d.shape('gra', 'pill', 380, -300 + i * 74, 640, 62, { fill: '#5c9a4a', stroke: '#2f5a2a', strokeWidth: 4 });
    d.shape('gra', 'pill', 380, -300 + i * 74, 560, 26, { fill: '#a9cf8e', strokeWidth: 0 });
  }
  d.text('gra', -740, -360, 680, 'Grana', { fontSize: 72, bold: true });
  d.text('gra', -740, -256, 620, 'Stacks of flat sacs called thylakoids. Chlorophyll sits in their membranes, and this is where light is caught.', { fontSize: 36, color: SOFT });

  d.slide('ask', 'cell', 'Check', { x: -600, y: 350, scale: 0.17, fill: '#ffffff', stroke: MARK, notes: 'Give two minutes, then zoom back out to the whole cell to check.' });
  d.text('ask', -740, -330, 1480, 'Without looking back', { fontSize: 68, bold: true });
  d.text('ask', -740, -200, 1480, 'Which part is the largest?\nWhere exactly is light caught?\nWhich two parts would an animal cell not have?', { fontSize: 50, lineHeight: 1.9 });
  return d.build();
}
