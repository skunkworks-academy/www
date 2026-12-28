const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { inflateSync } = require('node:zlib');
const visualBaseline = JSON.parse(fs.readFileSync(path.join(__dirname, 'platform-visual-baseline.json'), 'utf8'));

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buffer) {
  const signature = '89504e470d0a1a0a';
  if (buffer.subarray(0, 8).toString('hex') !== signature) {
    throw new Error('Unexpected screenshot format: PNG signature missing');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat = [];

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || ![2, 6].includes(colorType)) {
    throw new Error(`Unsupported screenshot PNG format: bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}`);
  }

  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const inflated = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(height * stride);
  let inputOffset = 0;

  for (let y = 0; y < height; y++) {
    const filter = inflated[inputOffset++];
    const rowStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const raw = inflated[inputOffset++];
      const left = x >= channels ? pixels[rowStart + x - channels] : 0;
      const up = y > 0 ? pixels[prevStart + x] : 0;
      const upLeft = y > 0 && x >= channels ? pixels[prevStart + x - channels] : 0;

      let value;
      if (filter === 0) value = raw;
      else if (filter === 1) value = raw + left;
      else if (filter === 2) value = raw + up;
      else if (filter === 3) value = raw + Math.floor((left + up) / 2);
      else if (filter === 4) value = raw + paethPredictor(left, up, upLeft);
      else throw new Error(`Unsupported PNG filter type ${filter}`);

      pixels[rowStart + x] = value & 0xff;
    }
  }

  return { width, height, channels, data: pixels };
}

function pixelLuma(png, x, y) {
  const offset = (y * png.width + x) * png.channels;
  const r = png.data[offset];
  const g = png.data[offset + 1];
  const b = png.data[offset + 2];
  return Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
}

function screenshotFingerprint(buffer) {
  const png = decodePng(buffer);
  let bits = 0n;
  for (let gy = 0; gy < 8; gy++) {
    const y = Math.min(png.height - 1, Math.floor((gy + 0.5) * png.height / 8));
    const row = [];
    for (let gx = 0; gx < 9; gx++) {
      const x = Math.min(png.width - 1, Math.floor((gx + 0.5) * png.width / 9));
      row.push(pixelLuma(png, x, y));
    }
    for (let gx = 0; gx < 8; gx++) {
      bits = (bits << 1n) | (row[gx] > row[gx + 1] ? 1n : 0n);
    }
  }

  const samples = [];
  for (let gy = 0; gy < 8; gy++) {
    const y = Math.min(png.height - 1, Math.floor((gy + 0.5) * png.height / 8));
    for (let gx = 0; gx < 8; gx++) {
      const x = Math.min(png.width - 1, Math.floor((gx + 0.5) * png.width / 8));
      samples.push(pixelLuma(png, x, y));
    }
  }

  return {
    width: png.width,
    height: png.height,
    dhash: bits.toString(16).padStart(16, '0'),
    avgLuma: samples.reduce((sum, value) => sum + value, 0) / samples.length,
  };
}

function hammingHex(a, b) {
  let value = BigInt('0x' + a) ^ BigInt('0x' + b);
  let count = 0;
  while (value) {
    count += Number(value & 1n);
    value >>= 1n;
  }
  return count;
}

// Capture only after the actual rendered text, images and theme have settled.
// Do not select a screenshot by how closely it matches the approved baseline.
async function settleVisualPage(page) {
  await page.evaluate(async () => {
    const images = [...document.images].filter(img => img.getClientRects().length);
    for (const img of images) img.loading = 'eager';
    await Promise.all(images.map(async img => {
      try { await img.decode(); } catch {
        // An onerror handler may replace a failed image with a fallback.
        await new Promise(resolve => requestAnimationFrame(resolve));
        await img.decode();
      }
      if (!img.naturalWidth) throw new Error('Visible image failed to load: ' + img.currentSrc);
    }));
    // Load the actual computed face/weight and character subset used by each
    // visible text node, including catalogue cards added after initial load.
    const runs = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!el || !el.getClientRects().length || !node.textContent.trim()) continue;
      const css = getComputedStyle(el);
      if (css.visibility === 'hidden' || css.display === 'none') continue;
      const spec = css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
      const chars = runs.get(spec) || new Set();
      for (const ch of node.textContent) chars.add(ch);
      runs.set(spec, chars);
    }
    await Promise.all([...runs].map(([spec, chars]) => document.fonts.load(spec, [...chars].join(''))));
    await document.fonts.ready;
    window.SKUNKWORKS_ACADEMY_PAGE_CONTRACT?.refresh();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function captureStableScreenshot(page, testInfo, key) {
  await settleVisualPage(page);
  const options = { fullPage: true, animations: 'disabled', caret: 'hide' };
  // Require two identical consecutive fingerprints, regardless of baseline.
  // A changing render must fail rather than pass by selecting a favourable frame.
  let previous;
  const observations = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    const buffer = await page.screenshot(options);
    const fingerprint = screenshotFingerprint(buffer);
    observations.push(fingerprint);
    await fs.promises.writeFile(testInfo.outputPath(key + '-capture-' + (attempt + 1) + '.png'), buffer);
    if (previous && JSON.stringify(previous) === JSON.stringify(fingerprint)) {
      await fs.promises.writeFile(testInfo.outputPath(key + '.png'), buffer);
      console.log('VISUAL-STABILITY ' + JSON.stringify({ key, observations }));
      return fingerprint;
    }
    previous = fingerprint;
    await settleVisualPage(page);
  }
  throw new Error('Unstable screenshot fingerprints: ' + JSON.stringify({ key, observations }));
}

const LOCAL_ORIGIN = 'http://127.0.0.1:4173';
const academyHosts = new Set(['skunkworksacademy.com', 'www.skunkworksacademy.com']);

const surfaces = [
  ['home', '/'],
  ['learn', '/learn/'],
  ['ibm', '/ibm/'],
  ['microsoft', '/microsoft/'],
  ['cisco', '/cisco/'],
  ['comptia', '/comptia/'],
  ['registration', '/course-registration/'],
  ['forms', '/forms/'],
  ['self-paced', '/self-paced/'],
  ['publisher', '/slides/'],
];

const viewports = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
];

for (const [surface, path] of surfaces) {
  for (const [viewportName, viewport] of viewports) {
    test(`${surface} renders ${viewportName} without platform regressions`, async ({ page }, testInfo) => {
      const pageErrors = [];
      const failedAcademyAssets = [];

      // Canonical Academy pages intentionally use absolute production URLs for
      // shared assets. During PR visual verification, route those URLs back to
      // the checked-out branch so the screenshots exercise the proposed code.
      await page.route(/https:\/\/(?:snap\.licdn\.com|px\.ads\.linkedin\.com|www\.googletagmanager\.com|www\.google-analytics\.com|connect\.facebook\.net|bat\.bing\.com)\//i, route => route.abort());

      await page.route(/^https:\/\/(?:www\.)?skunkworksacademy\.com\/.*$/i, async route => {
        const requested = new URL(route.request().url());
        const localUrl = LOCAL_ORIGIN + requested.pathname + requested.search;
        const response = await page.request.fetch(localUrl, { failOnStatusCode: false });
        await route.fulfill({ response });
      });

      // Catalogue screenshots cover the fail-closed state deterministically; no
      // records are fabricated or replayed when the live source is unavailable.
      if (['ibm','microsoft','cisco','comptia'].includes(surface)) {
        await page.route('https://skunkworks-academy-public-catalogue.burnt-exe.chatgpt.site/**', route => route.abort());
      }
      page.on('pageerror', error => pageErrors.push(String(error)));
      page.on('response', response => {
        const url = new URL(response.url());
        const isAcademy = url.origin === LOCAL_ORIGIN || academyHosts.has(url.hostname);
        const isCriticalAsset = /\.(?:css|m?js|png|svg|ico)(?:\?|$)/i.test(url.pathname);
        if (isAcademy && isCriticalAsset && response.status() >= 400) {
          failedAcademyAssets.push(`${response.status()} ${url.pathname}`);
        }
      });

      if (['comptia', 'self-paced', 'microsoft'].includes(surface) && viewportName === 'desktop') {
        await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
      }
      await page.setViewportSize(viewport);
      const response = await page.goto(`${LOCAL_ORIGIN}${path}`, {
        waitUntil: 'load',
        timeout: 20_000,
      });
      // The public loader injects the shared runtime and styles dynamically.
      // Do not capture an earlier font/layout or a finite banner mid-fade.
      await expect(page.locator('.swa-global-nav')).toBeVisible();
      // The navigation can be visible before the asynchronously loaded footer
      // and theme have finished. Capture the complete shared shell.
      await expect(page.locator('.swa-global-footer__copyright')).toBeVisible();
      // The approved single-header contract applies to every representative
      // surface, even when a whole-page fingerprint remains within tolerance.
      const header = page.locator('.swa-global-nav');
      await expect(header).toHaveCount(1);
      await expect(page.locator('.swa-global-nav__top-menu')).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveClass(/swa-has-top-menu/);
      const headerBounds = await header.boundingBox();
      expect(headerBounds.height, `${surface} must retain the compact shared header`)
        .toBeLessThanOrEqual(viewportName === 'mobile' ? 66 : 74);
      await page.waitForLoadState('networkidle');
      if (['ibm','microsoft','cisco','comptia'].includes(surface)) {
        const panel = page.locator('[data-academy-live-catalogue]');
        await expect(panel).toBeVisible();
        await expect(panel.locator('[data-alc-status]')).toContainText(/unavailable/i);
        await expect(panel.locator('.alc-card')).toHaveCount(0);
      }
      await page.waitForFunction(() => [...document.querySelectorAll('link[rel="stylesheet"]')]
        .every(link => link.disabled || Boolean(link.sheet)));
      // A completed FontFaceSet.ready can still represent fallback fonts when
      // a webfont has failed or a late theme stylesheet registers new faces.
      // Load the Academy's actual brand faces before comparing the baseline.
      await page.evaluate(async () => {
        if (!document.fonts) throw new Error('Font loading API is unavailable');
        for (const spec of ['800 16px Inter', '900 16px Inter', '400 16px "Open Sans"', '600 16px "Open Sans"', '700 16px "Open Sans"', '800 16px "Open Sans"']) {
          const faces = await document.fonts.load(spec);
          if (!faces.length || faces.some(face => face.status !== 'loaded')) {
            throw new Error('Academy visual baseline font did not load: ' + spec);
          }
        }
        await document.fonts.ready;
      });

      if (surface === 'microsoft') {
        // The Microsoft landing page explicitly uses IBM Plex Sans. Wait for
        // its real body and heading faces before measuring page fingerprints.
        await page.evaluate(async () => {
          for (const spec of ['400 16px "IBM Plex Sans"', '700 16px "IBM Plex Sans"']) {
            const faces = await document.fonts.load(spec);
            if (!faces.length || faces.some(face => face.status !== 'loaded')) {
              throw new Error('Microsoft landing-page font did not load: ' + spec);
            }
          }
          await document.fonts.ready;
        });
      }

      // The homepage's partner badges start below the initial viewport and
      // use native lazy-loading. Full-page screenshots do not reliably trigger
      // the browser's lazy-load threshold. Resolve those images explicitly so
      // the baseline measures the published artwork, not blank white slots.
      if (surface === 'home') {
        await page.locator('.swa-partnerships img').evaluateAll(async images => {
          for (const img of images) img.loading = 'eager';
          await Promise.all(images.map(img => img.decode().catch(() => undefined)));
        });
        const linuxLogo=page.locator('.swa-partnerships a[href="/partners/#linux-foundation"] img');
        await expect(linuxLogo).toHaveCount(1);
        await expect(linuxLogo).toHaveAttribute('src','/assets/partners/lfeducation_white.svg');
        await expect(linuxLogo.locator('..')).toHaveCSS('background-color', 'rgb(23, 32, 51)');
        await expect(linuxLogo).toHaveCSS('filter', 'none');
        await linuxLogo.evaluate(img=>img.decode());
        expect(await linuxLogo.evaluate(img=>img.naturalWidth),'Linux Foundation logo must decode successfully').toBeGreaterThan(0);
      }

      if (surface === 'self-paced') {
        // The catalogue is rendered after the page-load event. Its asynchronous
        // style/theme adjustments can change the hero heading metrics while a
        // full-page screenshot is already in flight. Capture only after the
        // course results and resulting layout have settled.
        await expect(page.locator('[data-course-results]')).toHaveText(/[0-9]+ of [0-9]+ courses shown/);
        await page.evaluate(() => document.fonts.ready);
      }
      if (surface === 'ibm') {
        await expect(page.locator('body > nav.ibm-masthead')).toHaveCount(0);
      }
      if (surface === 'comptia') {
        const contrast = await page.locator('main .hero h1').evaluate(element => {
          const rgb = value => (value.match(/[\d.]+/g) || []).map(Number);
          const luminance = values => values.slice(0, 3).map(value => {
            const channel = value / 255;
            return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
          }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
          const text = rgb(getComputedStyle(element).color);
          let background = [255, 255, 255];
          for (let node = element; node; node = node.parentElement) {
            const candidate = rgb(getComputedStyle(node).backgroundColor);
            if (candidate.length === 3 || candidate[3] >= .95) { background = candidate; break; }
          }
          const foregroundLuma = luminance(text), backgroundLuma = luminance(background);
          return (Math.max(foregroundLuma, backgroundLuma) + .05) / (Math.min(foregroundLuma, backgroundLuma) + .05);
        });
        expect(contrast, 'CompTIA hero heading must remain readable on its actual surface').toBeGreaterThanOrEqual(4.5);
      }

      expect(response, `${path} did not return a response`).not.toBeNull();
      expect(response.status(), `${path} returned HTTP ${response.status()}`).toBeLessThan(400);

      await expect(page.locator('body')).toBeVisible();
      await expect(page.locator('script[data-skunkworks-global-nav], script[data-skunkworks-global-shell]').first()).toHaveCount(1);
      await expect(page.locator('link[data-skunkworks-brand-theme="canonical"]').first()).toHaveCount(1);
      await expect(page.locator('link[data-skunkworks-favicon="canonical"]').first()).toHaveCount(1);

      const bodyWidth = await page.locator('body').evaluate(el => el.scrollWidth);
      if (bodyWidth > viewport.width + 2) {
        const offenders = await page.evaluate(() => [...document.querySelectorAll('body *')]
          .map(el => ({tag: el.tagName, className: typeof el.className === 'string' ? el.className.slice(0, 70) : '',
            rect: el.getBoundingClientRect()}))
          .filter(x => x.rect.width > 0 && x.rect.right > window.innerWidth + 2)
          .sort((a, b) => b.rect.right - a.rect.right)
          .slice(0, 8)
          .map(x => ({tag: x.tag, className: x.className, right: Math.round(x.rect.right), width: Math.round(x.rect.width)})));
        console.log('MOBILE-OVERFLOW ' + JSON.stringify({surface, viewportName, bodyWidth, offenders}));
      }

      expect(pageErrors, `${surface} emitted runtime errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(
        [...new Set(failedAcademyAssets)],
        `${surface} has missing Academy CSS/JS/image assets`
      ).toEqual([]);

      const key = `${surface}-${viewportName}`;
      const approved = visualBaseline.cases[key];
      expect(approved, `missing approved visual baseline for ${key}`).toBeTruthy();

      const current = ['comptia', 'self-paced', 'microsoft'].includes(surface) && viewportName === 'desktop'
        ? await captureStableScreenshot(page, testInfo, key)
        : screenshotFingerprint(await page.screenshot({
          path: testInfo.outputPath(key + '.png'), fullPage: true, animations: 'disabled',
        }));
      // Preserve the actual measured fingerprint for visual-baseline reviews.
      // Never change tolerances or silently accept a drift without evidence.
      console.log('VISUAL-FINGERPRINT ' + JSON.stringify({key, ...current}));
      expect(bodyWidth, `${surface} overflows horizontally at ${viewportName}`).toBeLessThanOrEqual(viewport.width + 2);
      expect(current.width, `${key} screenshot width drifted`).toBe(approved.width);

      const heightDelta = Math.abs(current.height - approved.height) / approved.height;
      expect(
        heightDelta,
        `${key} page-height drift ${(heightDelta * 100).toFixed(1)}% exceeds approved tolerance`
      ).toBeLessThanOrEqual(visualBaseline.maxHeightRatioDelta);

      const hashDistance = hammingHex(current.dhash, approved.dhash);
      expect(
        hashDistance,
        `${key} perceptual screenshot distance ${hashDistance} exceeds approved tolerance`
      ).toBeLessThanOrEqual(visualBaseline.maxDHashDistance);

      const lumaDelta = Math.abs(current.avgLuma - approved.avgLuma);
      expect(
        lumaDelta,
        `${key} average luminance drift ${lumaDelta.toFixed(1)} exceeds approved tolerance`
      ).toBeLessThanOrEqual(visualBaseline.maxAverageLumaDelta);
    });
  }
}

// Check the avatar directory without changing existing fingerprint baselines.
for (const [name, viewport, columns, colorScheme] of [
  ['desktop', { width: 1440, height: 1000 }, 4, 'light'],
  ['tablet', { width: 768, height: 1024 }, 2, 'dark'],
  ['mobile', { width: 390, height: 844 }, 1, 'light'],
  ['small phone', { width: 320, height: 640 }, 1, 'dark'],
]) {
  test('faculty avatars and answers on ' + name, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.route(/^https:\/\/(?:www\.)?skunkworksacademy\.com\/.*/i, async route => {
      const url = new URL(route.request().url());
      const response = await page.request.fetch(LOCAL_ORIGIN + url.pathname + url.search);
      await route.fulfill({ response });
    });
    await page.goto(LOCAL_ORIGIN + '/faculty/');
    await expect(page.locator('.swa-global-nav')).toBeVisible();
    const menu = page.locator('.swa-global-nav__ecosystem-summary');
    await expect(menu.locator('svg')).toBeVisible();
    expect(await menu.evaluate(el => getComputedStyle(el, '::after').content)).not.toContain('+');
    const cards = page.locator('main article');
    const astrix = page.locator('article#astrix');
    await expect(astrix.locator('#asterisk img')).toHaveAttribute('src', '/faculty/assets/portraits/astrix.webp');
    await expect(astrix.locator('a.resource')).toHaveAttribute('href', '/asterisk/');
    await expect(cards.locator('h2')).toHaveText(['Skunky', 'Astrix', 'Zero', 'Xefinia']);
    const images = cards.locator('img');
    await expect(images).toHaveCount(4);
    await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())));
    expect(await images.evaluateAll(nodes => nodes.every(img =>
      img.naturalWidth > 0 && img.clientHeight > 0 && getComputedStyle(img).objectFit === 'contain'
    ))).toBe(true);
    expect(await cards.evaluateAll(nodes => nodes.filter(el => el.offsetTop === nodes[0].offsetTop).length)).toBe(columns);
    const tutors = cards.locator('a.tutor-link');
    await expect(tutors).toHaveText(['Chat with Skunky', 'Chat with Astrix', 'Chat with Zero', 'Chat with Xefinia']);
    for (const [index, id] of ['skunky', 'astrix', 'zero', 'xefinia'].entries()) {
      const link = tutors.nth(index);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', 'https://portal.skunkworksacademy.com/?tutor=' + id);
      expect(await link.evaluate(el => el.clientHeight >= 44 && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    await page.screenshot({ path: testInfo.outputPath('faculty-' + viewport.width + '.png'), fullPage: true });
    for (const card of await cards.all()) {
      const summary = card.locator('summary');
      await summary.press('Enter');
      await expect(card.locator('details p')).toBeVisible();
      expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await summary.press('Space');
      await expect(card.locator('details p')).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width + 1);
  });
}
