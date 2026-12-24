import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['', 'templates/', 'templates/architecture/', 'docs/', 'decks/', 'studio/?template=architecture', 'present/?template=architecture'];

for (const theme of ['light', 'dark']) {
  for (const path of PAGES) {
    test(`${path || 'home'} has no WCAG A or AA violations in ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('zui-canvas:theme', t), theme);
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeAttached();
      await expect(page.locator('canvas, form, table, h2, p').first()).toBeAttached();
      if (path.startsWith('studio')) await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
      // The ruler places its marks once the deck has loaded.
      if (path === '' || path === 'templates/architecture/') await expect(page.getByRole('button', { name: /Fly to slide 1/ })).toBeVisible();
      const { violations, passes } = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(passes.length, 'the scan ran').toBeGreaterThan(8);
      expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 140)).join(' | ')}`)).toEqual([]);
    });
  }
}
