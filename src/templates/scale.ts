import { DeckBuilder, INK, MARK, ROUTE, SOFT, seeded } from './build';

/** Width of the real world each slide covers, in metres. Nesting follows these exactly. */
const FIELD = { earth: 3e7, everest: 2.4e4, whale: 48, diver: 6, finger: 2.8e-2, cell: 2.4e-5, dna: 1e-8, atom: 4e-10 };

const graticule = () => {
  const r = 330;
  const parts: string[] = [];
  for (const lat of [-60, -30, 0, 30, 60]) {
    const a = (lat * Math.PI) / 180;
    parts.push(`<ellipse cx="350" cy="${350 - r * Math.sin(a) * 0.94}" rx="${r * Math.cos(a)}" ry="${r * Math.cos(a) * 0.2}"/>`);
  }
  for (const k of [0.26, 0.5, 0.71, 0.87, 0.97]) parts.push(`<ellipse cx="350" cy="350" rx="${r * k}" ry="${r}"/>`);
  return parts.join('');
};

const earth = `
  <circle cx="350" cy="350" r="330" fill="#dbe8f2"/>
  <g fill="#c9d8c0" stroke="#5f7a58" stroke-width="2.5" stroke-linejoin="round">
    <path d="M372 34 C450 40 540 86 596 150 C620 190 612 214 584 220 C566 224 560 244 540 262 C530 290 512 300 500 284 C494 262 482 244 462 246 C452 268 456 300 440 318 C424 318 414 280 398 256 C380 246 366 236 344 238 C324 236 316 222 296 218 C286 204 300 190 322 188 C338 178 322 160 300 156 C280 150 284 128 306 116 C322 90 340 60 372 34 Z"/>
    <path d="M196 236 C240 226 282 240 306 254 C322 280 336 296 362 304 C370 318 350 334 338 356 C336 390 326 424 304 456 C292 486 268 500 254 486 C246 450 238 420 236 388 C220 366 184 366 160 352 C138 326 144 286 164 262 C172 248 182 240 196 236 Z"/>
    <path d="M520 420 C552 404 590 410 612 432 C618 456 596 486 566 494 C540 492 516 474 510 450 C510 436 512 426 520 420 Z"/>
    <path d="M462 338 C480 344 500 352 506 366 C494 374 472 364 462 338 Z"/>
    <path d="M150 606 C230 580 470 580 552 604 C500 652 430 680 350 680 C270 680 200 652 150 606 Z" fill="#eef2f3"/>
  </g>
  <g fill="none" stroke="#1b2430" stroke-opacity=".22" stroke-width="1.6">${graticule()}</g>
  <circle cx="350" cy="350" r="330" fill="none" stroke="${INK}" stroke-width="4"/>`;

const everest = `
  <path d="M0 640 L70 590 L128 604 L214 498 L262 520 L330 402 L372 420 L452 268 L492 300 L560 156 L604 90 L640 50 L676 104 L704 96 L760 214 L806 236 L870 372 L918 360 L982 480 L1040 498 L1110 588 L1180 600 L1250 640 Z" fill="#e3e7e4" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M560 156 L604 90 L640 50 L676 104 L704 96 L760 214 L722 196 L700 246 L668 190 L640 262 L610 186 L584 236 Z" fill="#ffffff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <g fill="none" stroke="${INK}" stroke-opacity=".4" stroke-width="2.5" stroke-linecap="round">
    <path d="M640 262 L600 372 L620 470 L560 640"/><path d="M700 246 L742 372 L720 470 L790 640"/><path d="M584 236 L520 372 L500 498 L420 640"/>
    <path d="M760 214 L820 372 L860 498 L930 640"/><path d="M452 268 L430 398 L370 498 L300 640"/><path d="M870 372 L930 498 L1010 640"/><path d="M330 402 L290 520 L210 640"/>
  </g>`;

const whale = `
  <path d="M20 196 C26 132 120 74 270 62 C420 50 560 74 664 112 C716 130 748 132 778 116 C792 92 806 62 836 40 C842 66 834 96 820 122 C842 142 854 168 852 198 C822 186 798 168 778 150 C742 168 700 176 650 184 C560 208 470 236 360 246 C230 256 110 252 62 236 C34 226 20 214 20 196 Z" fill="#a9bdce" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M22 200 C110 206 210 202 300 190 C330 212 332 230 322 248 C220 256 110 252 62 236 C34 226 20 214 22 200 Z" fill="#dfe8ee" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
  <g fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="2"><path d="M60 212 C140 218 230 216 306 204"/><path d="M58 224 C150 232 240 230 318 218"/><path d="M80 236 C160 244 240 242 322 232"/></g>
  <path d="M300 204 C312 250 350 292 402 312 C408 282 384 236 356 206 Z" fill="#8fa8bd" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M640 106 C650 90 668 82 682 84 C678 98 676 108 678 118 Z" fill="#8fa8bd" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
  <circle cx="196" cy="180" r="5" fill="${INK}"/>`;

// Height of the figure in the art is 453 units: 1.7 m at this slide's scale.
const diver = `
  <g stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M150 96 C176 94 196 104 204 124 L214 226 C214 238 200 240 197 230 L184 152 L184 250 L190 414 L160 414 L150 276 L140 414 L110 414 L116 250 L116 152 L103 230 C100 240 86 238 86 226 L96 124 C104 104 124 94 150 96 Z" fill="#34506b"/>
    <path d="M110 414 L140 414 L150 453 L88 453 Z" fill="${MARK}"/><path d="M160 414 L190 414 L212 453 L150 453 Z" fill="${MARK}"/>
    <rect x="122" y="112" width="56" height="96" rx="10" fill="#d9b65a"/>
    <circle cx="150" cy="48" r="38" fill="#e8c9a8"/>
    <path d="M116 38 C122 8 178 8 184 38 C184 46 116 46 116 38 Z" fill="#34506b"/>
    <rect x="122" y="40" width="56" height="25" rx="10" fill="#bfe0ec"/>
    <path d="M150 74 C168 80 190 88 182 118" fill="none"/>
  </g>
  <circle cx="92" cy="236" r="8" fill="#e8c9a8" stroke="${INK}" stroke-width="3"/><circle cx="208" cy="236" r="8" fill="#e8c9a8" stroke="${INK}" stroke-width="3"/>
  <g fill="#ffffff" stroke="${ROUTE}" stroke-width="2.5"><circle cx="232" cy="38" r="9"/><circle cx="246" cy="14" r="6"/><circle cx="222" cy="8" r="4"/></g>`;

const fingertip = () => {
  // Ridges about half a millimetre apart: 28 units on this slide.
  const ridges: string[] = [];
  for (let i = 0; i < 13; i++) {
    const r = 18 + i * 28;
    const top = 330 - r * 1.06;
    ridges.push(`<path d="M${440 - r} 900 C${440 - r} ${560 - r * 0.2} ${440 - r * 0.96} ${top} ${440 + r * 0.05} ${top} C${440 + r * 0.98} ${top} ${440 + r} ${540 - r * 0.1} ${440 + r} 900"/>`);
  }
  return `
    <path id="f" d="M40 900 C30 560 70 40 440 30 C810 40 850 560 840 900 Z" fill="#f0d3b8"/>
    <clipPath id="c"><path d="M70 900 C62 580 100 70 440 60 C780 70 818 580 810 900 Z"/></clipPath>
    <g clip-path="url(#c)" fill="none" stroke="#b98463" stroke-width="11">${ridges.join('')}</g>
    <path d="M40 900 C30 560 70 40 440 30 C810 40 850 560 840 900" fill="none" stroke="${INK}" stroke-width="4"/>`;
};

const cell = () => {
  const rnd = seeded(7);
  const dots = Array.from({ length: 46 }, () => {
    const a = rnd() * Math.PI * 2;
    const r = 196 + rnd() * 48;
    return `<circle cx="${(280 + Math.cos(a) * r).toFixed(1)}" cy="${(280 + Math.sin(a) * r).toFixed(1)}" r="${(3 + rnd() * 4).toFixed(1)}"/>`;
  }).join('');
  const bumps = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const r = 262 + (i % 2 ? 9 : -2);
    return `${i ? 'L' : 'M'}${(280 + Math.cos(a) * r).toFixed(1)} ${(280 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  const threads = Array.from({ length: 26 }, () => {
    const p = () => {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 158;
      return `${(268 + Math.cos(a) * r).toFixed(0)} ${(286 + Math.sin(a) * r).toFixed(0)}`;
    };
    return `<path d="M${p()} Q${p()} ${p()}"/>`;
  }).join('');
  return `
    <path d="${bumps} Z" fill="#e6e0f0" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <g fill="#8f7fb4" fill-opacity=".55">${dots}</g>
    <circle cx="268" cy="286" r="180" fill="#b9abd6" stroke="${INK}" stroke-width="3.5"/>
    <g fill="none" stroke="#6a578f" stroke-width="3" stroke-linecap="round" stroke-opacity=".7">${threads}</g>`;
};

const helix = () => {
  // 2 nm wide, one turn every 3.4 nm (10.5 base pairs).
  const cx = 200;
  const R = 150;
  const turn = 544;
  const phase = (y: number) => (y / turn) * Math.PI * 2;
  const groove = 2.4;
  const strand = (off: number, front: boolean) => {
    let d = '';
    let pen = false;
    for (let y = 0; y <= 900; y += 6) {
      const a = phase(y) + off;
      const on = Math.cos(a) >= 0 === front;
      if (on) d += `${pen ? 'L' : 'M'}${(cx + R * Math.sin(a)).toFixed(1)} ${y}`;
      pen = on;
    }
    return d;
  };
  const colours = [['#d9b65a', '#4f8a6c'], ['#b4235f', '#1f5fa8'], ['#1f5fa8', '#b4235f'], ['#4f8a6c', '#d9b65a']];
  const pairs: string[] = [];
  for (let i = 0; i * (turn / 10.5) < 900; i++) {
    const y = 20 + i * (turn / 10.5);
    const x0 = cx + R * Math.sin(phase(y));
    const x1 = cx + R * Math.sin(phase(y) + groove);
    const mid = (x0 + x1) / 2;
    const [a, b] = colours[(i * 7 + 3) % 4]!;
    pairs.push(`<path d="M${x0.toFixed(1)} ${y} H${mid.toFixed(1)}" stroke="${a}"/><path d="M${mid.toFixed(1)} ${y} H${x1.toFixed(1)}" stroke="${b}"/>`);
  }
  return `
    <g fill="none" stroke="#7d8b96" stroke-width="22" stroke-linejoin="round"><path d="${strand(0, false)}"/><path d="${strand(groove, false)}"/></g>
    <g stroke-width="13">${pairs.join('')}</g>
    <g fill="none" stroke="${INK}" stroke-width="24" stroke-linejoin="round"><path d="${strand(0, true)}"/><path d="${strand(groove, true)}"/></g>`;
};

const atom = () => {
  // Electron positions drawn from the 1s orbital: radius follows r^2 exp(-2r/a0).
  const rnd = seeded(1913);
  const a0 = 212; // 53 pm at this slide's scale
  const dots: string[] = [];
  while (dots.length < 1500) {
    const r = -Math.log(rnd() * rnd() * rnd()) / 2;
    const cos = 2 * rnd() - 1;
    const phi = rnd() * Math.PI * 2;
    const flat = r * a0 * Math.sqrt(1 - cos * cos);
    const [x, y] = [430 + flat * Math.cos(phi), 430 + flat * Math.sin(phi)];
    if (Math.hypot(x - 430, y - 430) < 424) dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.4"/>`);
  }
  return `<g fill="${ROUTE}" fill-opacity=".5">${dots.join('')}</g>
    <circle cx="430" cy="430" r="${a0}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-dasharray="9 8"/>
    <circle cx="430" cy="430" r="3" fill="${MARK}"/>`;
};

export function scaleDeck() {
  const d = new DeckBuilder('From the Earth to an atom', '#eef2f1', { arc: 1.3 });
  const heading = (id: string, title: string, size: string, body: string, x = -720, w = 560) => {
    d.text(id, x, -372, w + 120, title, { fontSize: 78, bold: true, lineHeight: 1.05 });
    d.text(id, x, -268, w, size, { fontSize: 34, color: ROUTE });
    d.text(id, x, -204, w, body, { fontSize: 29, color: SOFT, lineHeight: 1.4 });
  };
  const inside = (id: string, parent: string, title: string, a: keyof typeof FIELD, b: keyof typeof FIELD, x: number, y: number, notes: string, fill = '#ffffff') =>
    d.slide(id, parent, title, { x, y, scale: FIELD[b] / FIELD[a], notes, fill });

  d.slide('earth', 'root', 'Earth', { notes: 'Everything after this happens inside that small ring. Nothing is redrawn or swapped out: each slide sits at its true size inside the one before.' });
  d.art('earth', 'Earth', earth, 330, 0, 700, 700, { scale: 1.03 });
  heading('earth', 'Earth', '12,742 km across', 'Each slide in this deck sits inside the one before it, at its true relative size. Watch the ruler as you go.');

  d.pointer('earth', 448, -152, 'Everest', 'right', 222);
  inside('everest', 'earth', 'Mount Everest', 'earth', 'everest', 448, -152, 'The mountain is about 1/1440 of the width of the planet.');
  d.line('everest', -800, 330, 800, 330, { stroke: ROUTE, strokeWidth: 3 });
  d.art('everest', 'Everest', everest, 170, 20, 1250, 660);
  heading('everest', 'Everest', '8,849 m above the sea', 'Drawn from sea level, the blue line.', -720, 520);
  d.pointer('everest', -560, 352, 'A blue whale', 'right');

  inside('whale', 'everest', 'Blue whale', 'everest', 'whale', -560, 352, 'About 25 m is typical for a large adult. The longest reliably measured were close to 30 m.', '#eaf2f7');
  d.art('whale', 'Blue whale', whale, 150, 150, 870, 330, { scale: 0.98 });
  heading('whale', 'Blue whale', 'About 25 m long', 'The largest animal known to have lived.');
  d.text('whale', -530, 318, 200, 'A diver', { fontSize: 25, color: MARK, align: 'center' });

  inside('diver', 'whale', 'Diver', 'whale', 'diver', -430, 250, 'A person is roughly a fifteenth of the length of the whale.', '#eaf2f7');
  d.art('diver', 'Diver', diver, 330, 60, 300, 460);
  heading('diver', 'Diver', '1.7 m tall', 'Fourth of eight, and closer to the top of the ruler than the bottom.');
  d.pointer('diver', 272, 70, 'A fingertip', 'left');

  inside('finger', 'diver', 'Fingertip', 'diver', 'finger', 272, 70, 'Ridges are spaced at about half a millimetre.');
  d.art('finger', 'Fingertip', fingertip(), 380, 40, 880, 900, { scale: 0.91 });
  heading('finger', 'Fingertip', '13 mm across', 'The ridges are about half a millimetre apart.');
  d.pointer('finger', 210, 190, 'A white blood cell', 'left', 210);

  inside('cell', 'finger', 'White blood cell', 'finger', 'cell', 210, 190, 'A small lymphocyte. The nucleus takes up most of it.');
  d.art('cell', 'White blood cell', cell(), 360, 0, 560, 560);
  heading('cell', 'White blood cell', '8 µm across', 'A lymphocyte, nearly filled by its nucleus. About two metres of DNA are folded up in there.');
  d.pointer('cell', 300, 60, 'DNA', 'left', 200);

  inside('dna', 'cell', 'DNA', 'cell', 'dna', 300, 60, 'About ten and a half base pairs per turn, 3.4 nm.');
  d.art('dna', 'DNA', helix(), 380, 0, 400, 900);
  heading('dna', 'DNA', '2 nm wide', 'One full turn takes 3.4 nm. The bars are base pairs, held together by hydrogen bonds.');
  d.pointer('dna', 372, -76, 'A hydrogen atom', 'left', 145);

  inside('atom', 'dna', 'Hydrogen atom', 'dna', 'atom', 372, -76, 'The dashed circle is the Bohr radius, 53 pm. The nucleus would be about 60,000 times smaller than the circle, far too small to draw.');
  d.art('atom', 'Hydrogen atom', atom(), 340, 0, 860, 860);
  heading('atom', 'Hydrogen', 'About 0.1 nm across', 'Each dot is one place the electron might be found. That is 17 powers of ten below the Earth, and the canvas keeps going.');
  return d.build();
}
