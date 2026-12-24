import { expect, test, type CDPSession, type Page } from '@playwright/test';
import type { Editor } from '../../src/editor/editor';

declare global {
  interface Window { zui: Editor }
}

type P = { x: number; y: number };
/** Real touch input: each frame is the set of fingers on the glass. */
async function touch(cdp: CDPSession, frames: P[][], hold = 0) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: frames[0]!.map((p, id) => ({ ...p, id })) });
  if (hold) await new Promise((r) => setTimeout(r, hold));
  for (const f of frames.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: f.map((p, id) => ({ ...p, id })) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const path = (a: P, b: P, n = 8) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));

async function studio(page: Page, template = 'blank') {
  await page.addInitScript(() => localStorage.setItem('zui-canvas:debug', '1'));
  await page.goto(`studio/?template=${template}`);
  await page.waitForURL(/deck=/);
  await page.waitForFunction(() => window.zui?.view.items.length > 0);
  const r = (await page.getByLabel('Deck canvas').boundingBox())!;
  const spot = (id: string) => page.evaluate(({ id, ox, oy }) => { const t = window.zui.toScreen(id); return { x: t.x + ox, y: t.y + oy }; }, { id, ox: r.x, oy: r.y });
  return { r, spot, cdp: await page.context().newCDPSession(page) };
}

test('pinching zooms and two fingers pan', async ({ page }) => {
  const { r, cdp } = await studio(page);
  const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const zoom = () => page.evaluate(() => window.zui.view.zoom);
  const before = await zoom();
  const a = path({ x: c.x - 30, y: c.y }, { x: c.x - 90, y: c.y });
  const b = path({ x: c.x + 30, y: c.y }, { x: c.x + 90, y: c.y });
  await touch(cdp, a.map((p, i) => [p, b[i]!]));
  expect((await zoom()) - before).toBeCloseTo(Math.log10(3), 1);
  expect(await page.evaluate(() => window.zui.history.canUndo)).toBe(false);
});

test('one finger pans until an object is selected, then moves it', async ({ page }) => {
  const { spot, cdp } = await studio(page);
  const id = await page.evaluate(() => [...window.zui.scene.nodes.values()].find((n) => n.type === 'text')!.id);
  const pos = () => page.evaluate((i) => window.zui.scene.get(i)!.x, id);
  const x = await pos();
  let p = await spot(id);
  await touch(cdp, path(p, { x: p.x + 50, y: p.y }).map((q) => [q]));
  expect(await pos()).toBe(x);
  p = await spot(id);
  await touch(cdp, [[p]]);
  expect(await page.evaluate(() => window.zui.selection.size)).toBe(1);
  await touch(cdp, path(p, { x: p.x + 40, y: p.y }).map((q) => [q]));
  expect(await pos()).not.toBe(x);
});

test('touch and hold starts selecting several', async ({ page }) => {
  const { spot, cdp } = await studio(page);
  const [a, b] = await page.evaluate(() => [...window.zui.scene.nodes.values()].filter((n) => n.type === 'text').map((n) => n.id));
  await touch(cdp, [[await spot(a!)]], 600);
  await expect(page.getByText('1 selected. Tap to add more.')).toBeVisible();
  await touch(cdp, [[await spot(b!)]]);
  await expect(page.getByText('2 selected. Tap to add more.')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).tap();
  expect(await page.evaluate(() => window.zui.selection.size)).toBe(0);
});

test('sheets open from the bottom bar and nothing overflows sideways', async ({ page }) => {
  await studio(page);
  await page.getByRole('button', { name: 'Slides', exact: true }).tap();
  await page.getByRole('button', { name: 'Add slide', exact: true }).tap();
  expect(await page.evaluate(() => window.zui.scene.slideOrder.length)).toBe(2);
  await page.getByRole('button', { name: 'Properties' }).tap();
  await expect(page.getByLabel('Speaker notes')).toBeVisible();
  for (const p of ['', 'templates/', 'templates/scale/', 'docs/', 'decks/', 'studio/']) {
    await page.goto(p);
    await expect(page.locator('h1').first()).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p || 'home').toBeLessThanOrEqual(0);
  }
});

test('swiping changes slides while presenting', async ({ page }) => {
  await page.goto('present/?template=architecture');
  await expect(page.getByText('1 of 4', { exact: true })).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, path({ x: 300, y: 400 }, { x: 120, y: 405 }).map((p) => [p]));
  await expect(page).toHaveURL(/slide=2/);
  await page.waitForTimeout(3000);
  await touch(cdp, path({ x: 120, y: 400 }, { x: 300, y: 405 }).map((p) => [p]));
  await expect(page).toHaveURL(/slide=1/);
});
