import { expect, test, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Editor } from '../../src/editor/editor';

declare global {
  interface Window { zui: Editor }
}

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('pageerror', (e) => list.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
  await page.addInitScript(() => localStorage.setItem('zui-canvas:debug', '1'));
});
test.afterEach(({ page }) => {
  expect(problems.get(page)).toEqual([]);
});

async function studio(page: Page, template = 'blank') {
  await page.goto(`studio/?template=${template}`);
  await page.waitForURL(/deck=/);
  await page.waitForFunction(() => window.zui?.view.items.length > 0);
}
const canvasBox = async (page: Page) => (await page.getByLabel('Deck canvas').boundingBox())!;
/** Drags across the canvas between two points given as fractions of it. */
async function drag(page: Page, a: [number, number], b: [number, number], keys: string[] = []) {
  const r = await canvasBox(page);
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.move(r.x + r.width * a[0], r.y + r.height * a[1]);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * ((a[0] + b[0]) / 2), r.y + r.height * ((a[1] + b[1]) / 2));
  await page.mouse.move(r.x + r.width * b[0], r.y + r.height * b[1], { steps: 4 });
  await page.mouse.up();
  for (const k of keys) await page.keyboard.up(k);
}
const content = (page: Page) => page.evaluate(() => window.zui.scene.toData().nodes.filter((n) => n.type !== 'sector').length);
const saved = (page: Page) => expect(page.locator('[data-save]')).toHaveAttribute('data-save', 'saved');
const settled = (page: Page) => page.waitForFunction(() => !window.zui.view.flying);
const text = async (d: Download) => readFile(await d.path(), 'utf8');

test('a new deck survives a reload', async ({ page }) => {
  await studio(page);
  await page.getByLabel('Deck title').fill('Quarterly plan');
  await page.keyboard.press('Escape');
  await page.getByLabel('Deck canvas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('r');
  await drag(page, [0.2, 0.62], [0.4, 0.78]);
  expect(await content(page)).toBe(4);
  await saved(page);
  await page.reload();
  await page.waitForFunction(() => window.zui?.view.items.length > 0);
  await expect(page.getByLabel('Deck title')).toHaveValue('Quarterly plan');
  expect(await content(page)).toBe(4);
  // The shape was drawn on the slide, so it belongs to it.
  expect(await page.evaluate(() => {
    const s = window.zui.scene;
    return s.childrenOf(s.slideOrder[0]!).some((id) => s.get(id)?.type === 'shape');
  })).toBe(true);
});

test('text is typed in place and wraps at a dragged width', async ({ page }) => {
  await studio(page);
  await page.keyboard.press('t');
  await drag(page, [0.2, 0.65], [0.42, 0.7]);
  await expect(page.getByLabel('Slide text')).toBeFocused();
  await page.keyboard.type('A sentence that is long enough to need more than one line here');
  await page.keyboard.press('Escape');
  const n = await page.evaluate(() => {
    const t = window.zui.selected[0]!;
    return t.type === 'text' ? { text: t.text, wrap: t.wrap, lines: t.h / (t.fontSize * t.lineHeight) } : null;
  });
  expect(n?.text).toContain('long enough');
  expect(n?.wrap).toBe(true);
  expect(n?.lines).toBeGreaterThan(1);
  await page.keyboard.press('t');
  await page.getByLabel('Deck canvas').click({ position: { x: 200, y: 640 } });
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.zui.scene.nodes.values()].filter((x) => x.type === 'text' && x.text === '').length)).toBe(0);
});

test('select, move, copy, undo and redo', async ({ page }) => {
  await studio(page);
  const start = await content(page);
  await page.keyboard.press('r');
  await drag(page, [0.2, 0.62], [0.3, 0.72]);
  await page.keyboard.press('o');
  await drag(page, [0.4, 0.62], [0.5, 0.75]);
  expect(await content(page)).toBe(start + 2);
  await page.keyboard.press('Escape');
  const undoable = await page.evaluate(() => window.zui.history.canUndo);
  expect(undoable).toBe(true);

  // Marquee over both, then drag them together.
  await drag(page, [0.17, 0.6], [0.55, 0.78], ['Shift']);
  expect(await page.evaluate(() => window.zui.selection.size)).toBe(2);
  const pos = () => page.evaluate(() => window.zui.selected.map((n) => [n.x, n.y]));
  const before = await pos();
  await drag(page, [0.25, 0.67], [0.3, 0.7], ['Control']);
  const after = await pos();
  expect(after[0]![0]! - before[0]![0]!).toBeGreaterThan(10);
  expect(after[1]![0]! - before[1]![0]!).toBeCloseTo(after[0]![0]! - before[0]![0]!, 3);

  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  expect(await content(page)).toBe(start + 4);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await content(page)).toBe(start + 2);
  await page.keyboard.press('ControlOrMeta+z');
  expect((await page.evaluate(() => [...window.zui.scene.nodes.values()].filter((n) => n.type === 'shape').map((n) => [n.x, n.y]))).sort()).toEqual([...before].sort());
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await content(page)).toBe(start + 4);
});

test('objects join the slide they are dropped on', async ({ page }) => {
  await studio(page);
  await page.getByRole('button', { name: 'Choose where to add a slide' }).click();
  await page.getByRole('menuitem', { name: /From the current view/ }).click();
  await settled(page);
  await page.keyboard.press('ControlOrMeta+z');
  await page.getByRole('button', { name: 'Choose where to add a slide' }).click();
  await page.getByRole('menuitem', { name: /Inside this slide/ }).click();
  await settled(page);
  const [outer, inner] = await page.evaluate(() => window.zui.scene.slideOrder);
  expect(await page.evaluate((id) => window.zui.scene.get(id)?.parentId, inner)).toBe(outer);
  await page.keyboard.press('PageUp');
  await settled(page);
  // Draw a small shape on the outer slide, then drop it on the inner one.
  await page.keyboard.press('r');
  await drag(page, [0.3, 0.66], [0.33, 0.7]);
  const id = await page.evaluate(() => window.zui.selected[0]!.id);
  const target = await page.evaluate((i) => {
    const t = window.zui.toScreen(i!);
    return [t.x / window.zui.view.vw, t.y / window.zui.view.vh] as [number, number];
  }, inner);
  await drag(page, [0.315, 0.68], target);
  expect(await page.evaluate((i) => window.zui.scene.get(i)?.parentId, id)).toBe(inner);
});

test('zooming a very long way in and undoing stays put', async ({ page }) => {
  await studio(page);
  await page.keyboard.press('r');
  await drag(page, [0.2, 0.62], [0.3, 0.72]);
  await page.evaluate(() => {
    for (let i = 0; i < 80; i++) window.zui.view.zoomAt({ x: 700, y: 60 }, 3);
  });
  const zoom = await page.evaluate(() => window.zui.view.zoom);
  expect(zoom).toBeGreaterThan(38);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.zui.view.zoom)).toBeCloseTo(zoom, 6);
  // Still possible to work down here.
  await page.keyboard.press('e');
  await page.keyboard.press('s');
  await drag(page, [0.3, 0.3], [0.6, 0.6]);
  await saved(page);
  await page.reload();
  await page.waitForFunction(() => window.zui?.view.items.length > 0);
  await page.getByRole('button', { name: /Fly to slide 2/ }).click();
  await settled(page);
  expect(await page.evaluate(() => window.zui.view.zoom)).toBeGreaterThan(37);
  expect(await page.evaluate(() => window.zui.current === window.zui.scene.slideOrder[1])).toBe(true);
});

test('deleting the slide you are inside leaves a working canvas', async ({ page }) => {
  await studio(page, 'scale');
  await page.getByRole('button', { name: /Fly to slide 7/ }).click();
  await settled(page);
  await page.getByRole('button', { name: 'Actions for Blue whale' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  expect(await page.evaluate(() => window.zui.scene.slideOrder.length)).toBe(2);
  expect(await page.evaluate(() => window.zui.scene.nodes.has(window.zui.view.cam.anchorId))).toBe(true);
  await expect(page.getByRole('status').filter({ hasText: 'Deleted 6 slides' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  expect(await page.evaluate(() => window.zui.scene.slideOrder.length)).toBe(8);
  await page.getByRole('button', { name: /Fly to slide 8/ }).click();
  await settled(page);
  expect(await page.evaluate(() => window.zui.view.items.some((i) => i.node.id === 'atom'))).toBe(true);
});

test('dragging inside the slide on screen pans instead of moving it', async ({ page }) => {
  await studio(page);
  const at = () => page.evaluate(() => { const n = window.zui.scene.get('s1')!; return [n.x, n.y, window.zui.view.cam.x]; });
  const [x, y, cam] = await at();
  await drag(page, [0.75, 0.6], [0.6, 0.7]);
  const [x2, y2, cam2] = await at();
  expect([x2, y2]).toEqual([x, y]);
  expect(cam2).not.toBe(cam);
});

test('pen strokes, images and inspector edits', async ({ page }) => {
  await studio(page);
  const start = await content(page);
  await page.keyboard.press('p');
  await drag(page, [0.2, 0.65], [0.5, 0.75]);
  await page.keyboard.press('v');
  await page.getByLabel('Choose images').setInputFiles({
    name: 'square.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="red"/></svg>'),
  });
  await expect.poll(() => content(page)).toBe(start + 2);
  // The SVG has no size of its own, so the view box decides.
  expect(await page.evaluate(() => { const n = window.zui.selected[0]!; return [n.type, n.w, n.h]; })).toEqual(['image', 40, 20]);
  await page.getByLabel('Rotation, degrees').fill('30');
  await page.getByLabel('Rotation, degrees').press('Enter');
  expect(await page.evaluate(() => window.zui.selected[0]!.rot)).toBeCloseTo(Math.PI / 6);
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await page.evaluate(() => window.zui.selected[0]!.rot)).toBe(0);
  await saved(page);
  await page.reload();
  await page.waitForFunction(() => window.zui?.view.items.some((i) => i.node.type === 'image'));
  expect(await page.evaluate(() => { const n = [...window.zui.scene.nodes.values()].find((x) => x.type === 'image'); return n?.type === 'image' && window.zui.view.assets.get(n.assetId)?.ready; })).toBe(true);
});

test('presenting: keys, clicks, deep link and leaving', async ({ page }) => {
  await studio(page, 'architecture');
  await page.keyboard.press('ControlOrMeta+Enter');
  await page.waitForURL(/present\/\?deck=.*slide=1/);
  await expect(page.getByText('1 of 4', { exact: true })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/slide=2/);
  await page.mouse.click(1000, 400);
  await expect(page).toHaveURL(/slide=3/);
  await page.mouse.click(100, 400);
  await expect(page).toHaveURL(/slide=2/);
  await page.reload();
  await expect(page.getByText('2 of 4', { exact: true })).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Next slide' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.waitForURL(/studio\/\?deck=/);
});

test('the speaker window follows and leads', async ({ page, context }) => {
  await page.goto('present/?template=scale&slide=2');
  await expect(page.getByText('2 of 8', { exact: true })).toBeVisible();
  const popup = context.waitForEvent('page');
  await page.keyboard.press('s');
  const notes = await popup;
  await expect(notes.getByText('1/1440')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(notes.getByText('About 25 m is typical')).toBeVisible();
  await notes.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/slide=4/);
  await expect(notes.getByText('The presentation window is closed')).toHaveCount(0);
  await page.close();
  await expect(notes.getByText('The presentation window is closed')).toBeVisible();
});

test('an exported web page plays with the network off', async ({ page, browser }) => {
  await studio(page, 'scale');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: /Web page/ }).click();
  const waiting = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: 'Export' }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe('from-the-earth-to-an-atom.html');
  const html = await text(file);
  expect(html).not.toContain('1/1440'); // speaker notes stay out by default
  expect(html).not.toMatch(/(src|href)="https?:/);

  const context = await browser.newContext({ offline: true });
  const viewer = await context.newPage();
  const errors: string[] = [];
  viewer.on('pageerror', (e) => errors.push(String(e)));
  const path = `${await file.path()}.html`;
  await file.saveAs(path);
  await viewer.goto(`file://${path}#2`);
  await expect(viewer.getByText('2 of 8', { exact: true })).toBeVisible();
  await viewer.keyboard.press('ArrowRight');
  await expect(viewer.getByText('3 of 8', { exact: true })).toBeVisible();
  const colours = await viewer.evaluate(() => {
    const c = document.querySelector('canvas')!;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
    return seen.size;
  });
  expect(colours).toBeGreaterThan(5);
  expect(errors).toEqual([]);
  await context.close();
});

async function exportAs(page: Page, item: RegExp) {
  await page.getByRole('button', { name: 'Export' }).click();
  const waiting = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByRole('menuitem', { name: item }).click();
  return waiting;
}

test('slides export as images', async ({ page }) => {
  await studio(page, 'plant-cell');
  const png = await readFile(await (await exportAs(page, /Image of this slide/)).path());
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(2560);
  expect(png.readUInt32BE(20)).toBe(1440);
  const zip = await exportAs(page, /Images of every slide/);
  expect(zip.suggestedFilename()).toBe('inside-a-plant-cell-slides.zip');
  expect((await readFile(await zip.path())).subarray(0, 2).toString()).toBe('PK');
});

test('a deck file comes back in, and a broken one is refused', async ({ page }) => {
  await studio(page, 'plant-cell');
  const deck = JSON.parse(await text(await exportAs(page, /Deck file/)));
  expect(deck.format).toBe('zui-canvas');
  expect(Object.keys(deck.assets)).toHaveLength(1);
  await page.goto('decks/');
  const cards = page.getByRole('listitem').filter({ hasText: 'Inside a plant cell' });
  await expect(cards).toHaveCount(1);
  const input = page.getByLabel('Choose deck files');
  await input.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"zui-canvas","version":1,"title":"x","scene":{}}') });
  await expect(page.getByRole('alert').filter({ hasText: 'damaged' })).toBeVisible();
  await expect(cards).toHaveCount(1);
  await input.setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck)) });
  await page.waitForURL(/studio\/\?deck=/);
  await page.waitForFunction(() => window.zui?.scene.slideOrder.length === 5);
});

test('managing decks', async ({ page }) => {
  await page.goto('decks/');
  await expect(page.getByText('Nothing here yet')).toBeVisible();
  await studio(page);
  await saved(page);
  await page.getByRole('link', { name: 'All decks' }).click();
  const act = async (title: string, item: string) => {
    await page.getByRole('button', { name: `Actions for ${title}`, exact: true }).click();
    await page.getByRole('menuitem', { name: item }).click();
  };
  await act('Untitled deck', 'Rename');
  await page.getByRole('textbox', { name: 'Title' }).fill('Biology');
  await page.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByRole('heading', { name: 'Biology' })).toBeVisible();
  await act('Biology', 'Duplicate');
  await expect(page.getByRole('heading', { name: 'Biology copy' })).toBeVisible();
  await act('Biology', 'Delete');
  await page.getByRole('button', { name: 'Delete deck' }).click();
  await expect(page.getByRole('heading', { name: 'Biology', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Biology copy' })).toBeVisible();
});

test('two tabs do not overwrite each other', async ({ page, context }) => {
  await studio(page);
  await saved(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await other.waitForFunction(() => window.zui?.view.items.length > 0);
  await other.getByLabel('Deck title').fill('From the other tab');
  await saved(other);
  await expect(page.getByRole('alert').filter({ hasText: 'changed in another tab' })).toBeVisible();
  await page.getByRole('button', { name: 'Load the other version' }).click();
  await expect(page.getByLabel('Deck title')).toHaveValue('From the other tab');
});

test('every page loads, and links stay under the base path', async ({ page }) => {
  for (const path of ['', 'templates/', 'templates/scale/', 'templates/blank/', 'docs/', 'decks/']) {
    const r = await page.goto(path);
    expect(r?.status(), path).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    const stray = await page.evaluate(() => [...document.querySelectorAll('a[href^="/"], link[href^="/"], script[src^="/"], img[src^="/"]')].map((e) => e.getAttribute('href') ?? e.getAttribute('src')!).filter((u) => !u.startsWith('/present/')));
    expect(stray, path).toEqual([]);
  }
  await page.goto('present/?deck=nope');
  await expect(page.getByRole('heading', { name: 'This deck is not in this browser' })).toBeVisible();
});

test('the live deck on the landing page does not trap scrolling', async ({ page }) => {
  await page.goto('');
  const canvas = page.getByRole('img', { name: /Slide 1 of 8/ });
  await expect(canvas).toBeVisible();
  await canvas.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(page.getByText('2. Mount Everest')).toBeVisible();
});
