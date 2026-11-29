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

      page.on('pageerror', error => pageErrors.push(String(error)));
      page.on('response', response => {
        const url = new URL(response.url());
        const isAcademy = url.origin === LOCAL_ORIGIN || academyHosts.has(url.hostname);
        const isCriticalAsset = /\.(?:css|js|png|svg|ico)(?:\?|$)/i.test(url.pathname);
        if (isAcademy && isCriticalAsset && response.status() >= 400) {
          failedAcademyAssets.push(`${response.status()} ${url.pathname}`);
        }
      });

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
        // Unlike optional external partner badges, this image is explicitly
        // selected as the Linux Foundation card artwork and must actually load.
        // A passing screenshot must not mask a broken external PNG URL.
        const linuxFoundationLogo = page.locator('.swa-partner__art--linux-foundation img');
        await expect(linuxFoundationLogo).toHaveCount(1);
        const logoWidth = await linuxFoundationLogo.evaluate(img => img.naturalWidth);
        expect(logoWidth, 'Linux Foundation partner PNG did not load').toBeGreaterThan(0);
      }

      if (surface === 'self-paced') {
        // The catalogue is rendered after the page-load event. Its asynchronous
        // style/theme adjustments can change the hero heading metrics while a
        // full-page screenshot is already in flight. Capture only after the
        // course results and resulting layout have settled.
        await expect(page.locator('[data-course-results]')).toHaveText(/[0-9]+ of [0-9]+ courses shown/);
        await page.waitForTimeout(400);
        await page.evaluate(() => document.fonts?.ready);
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

      const screenshotPath = testInfo.outputPath(`${surface}-${viewportName}.png`);
      const screenshot = await page.screenshot({
        path: screenshotPath,
        fullPage: true,
        animations: 'disabled',
      });

      const key = `${surface}-${viewportName}`;
      const approved = visualBaseline.cases[key];
      expect(approved, `missing approved visual baseline for ${key}`).toBeTruthy();

      const current = screenshotFingerprint(screenshot);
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

