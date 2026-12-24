import { expect, test, type Page } from '@playwright/test';

/** Stands in for Google: serves a stub that records what gtag is given, and notes every request. */
async function google(page: Page) {
  const requests: string[] = [];
  await page.route(/googletagmanager|google-analytics/, (r) => {
    requests.push(r.request().url());
    return r.fulfill({ contentType: 'text/javascript', body: 'window.stubLoaded = true' });
  });
  const sent = () => page.evaluate(() => JSON.stringify(((window as unknown as { dataLayer?: IArguments[] }).dataLayer ?? []).map((a) => Array.from(a))));
  return { requests, sent };
}
const banner = (page: Page) => page.getByRole('region', { name: 'Cookies' });

test('nothing goes to Google before or after a refusal', async ({ page }) => {
  const { requests } = await google(page);
  await page.goto('');
  await expect(banner(page)).toBeVisible();
  await page.getByRole('button', { name: 'No thanks' }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Guide' }).first().click();
  await page.waitForURL(/docs/);
  await page.reload();
  await expect(banner(page)).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings' }).click();
  await expect(banner(page)).toBeVisible();
});

test('after agreeing, pages and actions are counted without the deck', async ({ page }) => {
  const { requests, sent } = await google(page);
  await page.goto('?utm_source=newsletter');
  await page.getByRole('button', { name: 'Yes, that’s fine' }).click();
  await page.waitForFunction(() => 'stubLoaded' in window);
  expect(requests).toHaveLength(1);
  await page.getByRole('link', { name: 'Start a deck' }).click();
  await page.waitForURL(/studio\/\?deck=/);
  const id = new URL(page.url()).searchParams.get('deck')!;
  await page.getByLabel('Deck title').fill('Secret merger plan');
  await expect(page).toHaveTitle(/Secret merger plan/);
  await page.getByRole('button', { name: 'Export' }).click();
  const file = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /Deck file/ }).click();
  await file;
  await page.getByRole('button', { name: /^Present/ }).click();
  await page.waitForURL(/present\/present\//);
  await expect(page.getByText('1 of 1', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForURL(/present\/studio\//);
  await page.getByRole('link', { name: 'All decks' }).click();
  await expect(page.getByRole('heading', { name: 'Secret merger plan' })).toBeVisible();

  const log = await sent();
  expect(log).not.toContain('Secret');
  expect(log).not.toContain(id);
  const events = (JSON.parse(log) as unknown[][]).filter((e) => e[0] === 'event').map((e) => e[1]);
  expect(events.filter((e) => e !== 'page_view')).toEqual(['deck_create', 'deck_export', 'deck_present']);
  expect(events.filter((e) => e === 'page_view')).toHaveLength(5);
  expect(log).toContain('utm_source=newsletter');
});

test('an answer given on codefrydev.in counts here, and slides are never covered', async ({ page }) => {
  const { requests } = await google(page);
  await page.goto('present/?template=scale');
  await expect(page.getByText('1 of 8', { exact: true })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('cookie-consent', 'accepted'));
  await page.goto('docs/');
  await expect(page.getByRole('heading', { name: 'Guide' })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => requests.length).toBe(1);
});

test('search and sharing details on every public page', async ({ page, request }) => {
  const seen = { titles: new Set<string>(), descriptions: new Set<string>() };
  const paths = ['', 'templates/', 'templates/scale/', 'templates/architecture/', 'templates/walkthrough/', 'templates/plant-cell/', 'docs/'];
  for (const path of paths) {
    await page.goto(path);
    const m = await page.evaluate(() => {
      const c = (s: string) => document.querySelector(s)?.getAttribute('content') ?? '';
      return {
        title: document.title, description: c('meta[name=description]'), robots: c('meta[name=robots]'), image: c('meta[property="og:image"]'),
        canonical: document.querySelector('link[rel=canonical]')?.getAttribute('href') ?? '', h1: document.querySelectorAll('h1').length,
        ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent!)['@type'] ?? 'Graph'),
      };
    });
    expect(m.title.length, `${path} title`).toBeGreaterThan(25);
    expect(m.title.length, `${path} title`).toBeLessThanOrEqual(62);
    expect(m.description.length, `${path} description`).toBeGreaterThan(110);
    expect(m.description.length, `${path} description`).toBeLessThanOrEqual(170);
    expect(m.robots, path).not.toContain('noindex');
    expect(m.canonical, path).toMatch(new RegExp(`/present/${path}$`));
    expect(m.h1, path).toBe(1);
    expect(m.ld, path).toContain(path ? 'BreadcrumbList' : 'Graph');
    const image = await request.get(new URL(m.image).pathname);
    expect(image.status(), m.image).toBe(200);
    expect((await image.body()).readUInt32BE(16)).toBe(1200);
    seen.titles.add(m.title);
    seen.descriptions.add(m.description);
  }
  expect(seen.titles.size).toBe(paths.length);
  expect(seen.descriptions.size).toBe(paths.length);
  const map = await (await request.get('sitemap.xml')).text();
  expect(map.match(/<loc>/g)).toHaveLength(paths.length);
  for (const path of ['studio/', 'decks/', 'present/', 'templates/blank/']) {
    expect(await (await request.get(path)).text(), path).toContain('noindex');
  }
});
