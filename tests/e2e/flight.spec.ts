import { expect, test, type Page } from '@playwright/test';

/** Pictures of the canvas during a slide change: a flight has many in-between frames, a cut has none. */
async function framesDuring(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { seen: Set<string>; canvases: Set<Element>; stop: boolean };
    w.seen = new Set();
    w.canvases = new Set();
    w.stop = false;
    const small = document.createElement('canvas');
    small.width = 48;
    small.height = 30;
    const ctx = small.getContext('2d', { willReadFrequently: true })!;
    const look = () => {
      const c = document.querySelector('main canvas');
      if (c) {
        w.canvases.add(c);
        ctx.drawImage(c as HTMLCanvasElement, 0, 0, 48, 30);
        w.seen.add(ctx.getImageData(0, 0, 48, 30).data.join());
      }
      if (!w.stop) requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await page.waitForTimeout(1500);
  return page.evaluate(() => {
    const w = window as unknown as { seen: Set<string>; stop: boolean };
    w.stop = true;
    return w.seen.size;
  });
}

test('presenting flies between slides instead of cutting', async ({ page }) => {
  await page.goto('present/?template=scale');
  await expect(page.getByText('1 of 8', { exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  for (const [name, act] of [
    ['arrow key', () => page.keyboard.press('ArrowRight')],
    ['button', () => page.getByRole('button', { name: 'Next slide' }).click()],
    ['click', () => page.mouse.click(900, 400)],
    ['back', () => page.keyboard.press('ArrowLeft')],
  ] as const) {
    expect(await framesDuring(page, act), `${name}: frames in the flight`).toBeGreaterThan(12);
  }
});

test('people who ask for less motion get no flight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('present/?template=scale');
  await expect(page.getByText('1 of 8', { exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  expect(await framesDuring(page, () => page.keyboard.press('ArrowRight'))).toBeLessThan(5);
});
