// Redraws social previews and app icons from the build in out/ (made with NEXT_PUBLIC_BASE_PATH=/present).
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const PORT = '4188';
const BASE = `http://localhost:${PORT}/present/`;
const CARDS = [
  { file: 'home', page: '', slide: 0, title: 'Put the detail inside the big picture', line: 'Free zooming presentation maker' },
  { file: 'scale', page: 'templates/scale/', slide: 4, title: 'From the Earth to an atom', line: 'Eight slides, 17 powers of ten' },
  { file: 'architecture', page: 'templates/architecture/', slide: 0, title: 'Architecture review', line: 'Presentation template' },
  { file: 'walkthrough', page: 'templates/walkthrough/', slide: 0, title: 'Product walkthrough', line: 'Presentation template' },
  { file: 'plant-cell', page: 'templates/plant-cell/', slide: 0, title: 'Plant cell lesson', line: 'Presentation template' },
];

const server = spawn('node', ['scripts/serve-out.mjs'], { env: { ...process.env, NEXT_PUBLIC_BASE_PATH: '/present', PORT }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch();
const open = async (options) => {
  const page = await browser.newPage(options);
  await page.addInitScript(() => localStorage.setItem('cookie-consent', 'declined')); // no banner in the picture
  return page;
};
await mkdir('public/og', { recursive: true });
await mkdir('public/icons', { recursive: true });

async function card({ file, page: path, slide, title, line }) {
  const shot = await open({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await shot.goto(BASE + path);
  const stage = shot.locator('[data-stage]');
  await stage.evaluate((el) => (el.style.cssText = 'height:478px;width:728px'));
  await shot.locator('[data-stage-bar]').evaluate((el) => (el.style.display = 'none'));
  await shot.locator('[data-mark]').nth(slide).evaluate((el) => el.click());
  await shot.waitForTimeout(900);
  const deck = (await stage.screenshot()).toString('base64');
  await shot.close();

  // Set the card inside a real page, so it uses the site's own fonts and colours.
  const p = await open({ viewport: { width: 1200, height: 630 } });
  await p.goto(`${BASE}docs/`);
  await p.evaluate(async ({ deck, title, line }) => {
    const mark = document.querySelector('header svg').outerHTML.replace(/width="\d+" height="\d+"/, 'width="34" height="34"');
    document.body.innerHTML = `<div style="position:fixed;inset:0;display:flex;background:var(--c-paper);color:var(--c-ink)">
      <div style="width:416px;padding:52px 26px 48px 48px;display:flex;flex-direction:column">
        <div style="display:flex;align-items:center;gap:13px;font-size:27px;font-weight:600">${mark}<span>ZUI Canvas</span></div>
        <div data-title style="margin-top:auto;font-size:59px;line-height:1.05;font-weight:700;letter-spacing:-.02em"></div>
        <div data-line style="margin-top:20px;font-size:26px;line-height:1.3;color:var(--c-ink-2)"></div>
      </div>
      <img src="data:image/png;base64,${deck}" style="width:736px;height:483px;margin:auto 48px auto 0">
    </div>`;
    document.querySelector('[data-title]').textContent = title;
    document.querySelector('[data-line]').textContent = line;
    await Promise.all([document.fonts.ready, document.querySelector('img').decode()]);
  }, { deck, title, line });
  await p.screenshot({ path: `public/og/${file}.png` });
  await p.close();
}

async function icon(path, size) {
  const svg = (await readFile('src/app/icon.svg', 'utf8')).replace('width="64" height="64"', `width="${size}" height="${size}"`);
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  // Phones round the corners themselves, so fill the square.
  await p.setContent(`<body style="margin:0;background:#1b2430">${svg}`);
  await p.screenshot({ path });
  await p.close();
}

try {
  await Promise.all([...CARDS.map(card), icon('src/app/apple-icon.png', 180), icon('public/icons/192.png', 192), icon('public/icons/512.png', 512)]);
} finally {
  await browser.close();
  server.kill();
}
