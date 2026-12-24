import { DeckBuilder, INK, MARK, SOFT } from './build';

export function walkthroughDeck() {
  const d = new DeckBuilder('Allotment planner walkthrough', '#e6ebe0', { grid: false });
  const leaf = '#3f6b45';
  const soil = '#8a6a4a';

  // One large drawing of the app. The later slides are frames laid over parts of it.
  d.slide('app', 'root', 'The whole screen', { fill: '#f6f7f1', stroke: '#7c8a72', notes: 'This is one drawing. The next three slides are windows onto parts of it.' });
  d.text('app', -760, -416, 700, 'Allotment planner', { fontSize: 46, bold: true, color: leaf });
  d.text('app', -760, -356, 900, 'One screen, three things to look at.', { fontSize: 24, color: SOFT });
  d.shape('app', 'rect', 0, 70, 1500, 700, { fill: '#ffffff', stroke: '#5c6b55', strokeWidth: 3, radius: 6 });
  d.line('app', -750, -220, 750, -220, { stroke: '#c5cdbd' });
  d.text('app', -720, -262, 300, 'Plot 14', { fontSize: 22, bold: true });
  ['Beds', 'Calendar', 'Seeds'].forEach((t, i) => d.text('app', 400 + i * 110, -262, 110, t, { fontSize: 19, color: i === 0 ? leaf : SOFT, bold: i === 0 }));

  const beds: [number, number, string, string, number][] = [[-560, -95, 'Broad beans', leaf, 7], [-290, -95, 'Garlic', '#a99b6b', 9], [-560, 52, 'Kale', '#50756a', 5], [-290, 52, 'Resting', soil, 0]];
  for (const [x, y, name, color, n] of beds) {
    d.shape('app', 'rect', x, y, 240, 130, { fill: '#efe7db', stroke: soil, strokeWidth: 2 });
    for (let i = 0; i < n; i++) for (const r of [0, 1]) d.shape('app', 'ellipse', x - 96 + (i * 192) / Math.max(1, n - 1), y - 2 + r * 34, 15, 15, { fill: color, strokeWidth: 0 });
    d.text('app', x - 108, y - 58, 216, name, { fontSize: 18, bold: true });
  }
  d.text('app', -680, 214, 560, 'Drag a crop onto a bed', { fontSize: 17, color: SOFT });
  ['Leek', 'Beetroot', 'Courgette', 'Pea'].forEach((c, i) => {
    d.shape('app', 'rect', -620 + i * 142, 280, 128, 46, { fill: '#edf2e8', stroke: leaf, strokeWidth: 1.5, radius: 3 });
    d.text('app', -676 + i * 142, 267, 112, c, { fontSize: 19, align: 'center' });
  });

  d.line('app', -100, -220, -100, 420, { stroke: '#c5cdbd' });
  d.text('app', -70, -196, 400, 'This week', { fontSize: 22, bold: true });
  [['Mon', 'Thin the kale', true], ['Wed', 'Water beans, no rain due', false], ['Sat', 'Order leek seed', false]].forEach(([day, job, done], i) => {
    const y = -140 + i * 48;
    d.shape('app', 'rect', -58, y + 12, 22, 22, { stroke: leaf, fill: done ? leaf : '#ffffff', strokeWidth: 2, radius: 2 });
    d.text('app', -34, y, 60, day as string, { fontSize: 19, color: SOFT });
    d.text('app', 26, y, 290, job as string, { fontSize: 19, color: done ? SOFT : INK });
  });

  d.line('app', 330, -220, 330, 420, { stroke: '#c5cdbd' });
  d.text('app', 356, -196, 360, 'Frost risk', { fontSize: 22, bold: true });
  const nights = [4, 2, -1, -2, 1, 3, 5];
  const base = -58;
  nights.forEach((t, i) => {
    const x = 384 + i * 52;
    d.shape('app', 'rect', x, base - t * 6.5, 30, Math.abs(t) * 13, { fill: t < 0 ? '#6f9cc4' : '#d9c08a', strokeWidth: 0 });
    d.text('app', x - 26, base + 48, 52, 'MTWTFSS'[i]!, { fontSize: 16, color: SOFT, align: 'center' });
    d.text('app', x - 26, t < 0 ? base + 2 - t * 13 : base - t * 13 - 22, 52, `${t}°`, { fontSize: 15, align: 'center' });
  });
  d.line('app', 356, base, 724, base, { stroke: INK, strokeWidth: 1.5 });
  d.text('app', 356, 120, 360, 'Cover the beans on Wednesday and Thursday night.', { fontSize: 19 });

  // Windows are left clear at the bottom, where the drawing has nothing, for a caption.
  const window = (id: string, title: string, x: number, y: number, scale: number, h: number, head: string, body: string, notes: string) => {
    d.slide(id, 'app', title, { x, y, scale, h, notes, fill: 'transparent', stroke: MARK, strokeWidth: 5 });
    d.text(id, -756, h / 2 - 156, 1500, head, { fontSize: 46, bold: true, color: MARK, lineHeight: 1.15 });
    d.text(id, -756, h / 2 - 96, 1500, body, { fontSize: 31, color: SOFT });
  };
  window('beds', 'Beds', -425, 17, 0.4, 930, 'Beds are drawn as they are', 'Drop a crop on a bed and the spacing is worked out for you.', 'Show dragging leek onto the resting bed.');
  window('jobs', 'Jobs', 115, -84, 0.262, 960, 'Only this week’s jobs', 'Each one comes from what is planted and what the weather is doing.', 'Jobs come from the crops and the forecast. Nobody types them in.');
  window('frost', 'Frost', 540, -58, 0.258, 1170, 'Frost, night by night', 'Blue nights fall below freezing, so the beds need covers.', 'The forecast is for the postcode set on the plot.');
  return d.build();
}
