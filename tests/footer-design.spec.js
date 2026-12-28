import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// Serve Academy assets from this checkout, including absolute production URLs.
test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/(www\.)?skunkworksacademy\.com\/assets\//, async route => {
    const file = path.resolve('.' + new URL(route.request().url()).pathname);
    if (fs.existsSync(file)) await route.fulfill({ path: file });
    else await route.abort();
  });
});

for (const route of ['/', '/learn/', '/forms/', '/authors/', '/privacy.html', '/cookie-policy.html', '/terms.html']) {
  for (const width of [320, 390, 768, 1440]) {
    test(`footer ${route} at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto('http://127.0.0.1:4175' + route);
      const footer = page.locator('.swa-global-footer');
      await expect(footer).toHaveCount(1);
      await expect(footer.locator('a')).toHaveCount(17);
      await expect(page.locator('body > footer')).toHaveCount(1);
      await expect(page.locator('link[data-skunkworks-brand-theme="canonical"]')).toHaveAttribute('href', /rev=2026\.11\.05\.2/);
      await expect(page.locator('script[data-skunkworks-global-footer="canonical"]')).toHaveAttribute('src', /rev=2026\.12\.28\.1/);
      await expect(footer).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(page.locator('.swa-global-nav')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      const bounds = await footer.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth }));
      expect(bounds.scroll).toBeLessThanOrEqual(bounds.width);
      const links = footer.locator('.swa-global-footer__social-link');
      await expect(links).toHaveCount(7);
      const cards = await links.evaluateAll(nodes => nodes.map(n => {
        const box = n.getBoundingClientRect();
        const icon = n.querySelector('svg')?.getBoundingClientRect();
        return { top: Math.round(box.top), width: box.width, height: box.height,
          iconWidth: icon?.width, text: n.textContent.trim(), label: n.getAttribute('aria-label'),
          title: n.getAttribute('title') };
      }));
      expect(new Set(cards.map(c => c.top)).size).toBe(width === 320 ? 2 : 1);
      for (const c of cards) {
        expect(c.width).toBeGreaterThanOrEqual(44);
        expect(c.height).toBeGreaterThanOrEqual(44);
        expect(c.iconWidth).toBe(20);
        expect(c.text).toBe('');
        expect(c.label).toContain(c.title);
      }
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(footer).toHaveCSS('background-color', 'rgb(0, 0, 0)');
      await expect(footer).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(page.locator('.swa-global-nav')).toHaveCSS('background-color', 'rgb(17, 17, 17)');
      const summary = footer.locator('summary');
      await summary.click();
      await footer.getByRole('button', { name: 'Light', exact: true }).click();
      await expect(summary).toBeFocused();
      await expect(footer).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await summary.press('Enter');
      await summary.press('Escape');
      await expect(footer.locator('details')).not.toHaveAttribute('open');
      await expect(summary).toBeFocused();
      if (route === '/' && width === 1440) await footer.screenshot({ path: testInfo.outputPath('footer-desktop.png') });
      if (route === '/' && width === 320) await footer.screenshot({ path: testInfo.outputPath('footer-mobile.png') });
    });
  }
}


test('explicit theme survives blocked storage and OS changes', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = function () { throw new DOMException('Blocked', 'SecurityError'); };
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('http://127.0.0.1:4175/privacy.html');
  const footer = page.locator('.swa-global-footer');
  await footer.locator('summary').click();
  await footer.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(footer).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(page.locator('html')).toHaveAttribute('data-swa-theme', 'dark');
});
