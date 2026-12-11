#!/usr/bin/env node
/** Real-browser release check for the public, browser-session WEB-INF-101 preview. */
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {
  COURSE_ORIGIN, COURSE_PATH, COURSE_ID, COURSE_TITLE, COURSE_ROUTES,
  COURSE_SESSION_STORAGE_KEY, COURSE_PREVIEW_NOTICE, courseHeading,
} from './website-infrastructure-contract.mjs';

const answers = [
  'A CDN or reverse proxy',
  'The edge identifies itself that way; the origin may be different',
  'The organisation associated with the registered network block',
  'The edge network is identified; origin hosting remains unverified',
];
const configurations = [
  {theme: 'light', viewport: {width: 390, height: 844}},
  {theme: 'dark', viewport: {width: 1440, height: 900}},
];

async function checkDocument(page, route, viewport) {
  await page.waitForSelector('.swa-global-nav', {state: 'visible', timeout: 15000});
  await page.waitForSelector('.swa-global-footer', {state: 'attached', timeout: 15000});
  assert.equal(await page.locator('.swa-global-nav').count(), 1, 'Expected one Academy header.');
  assert.equal(await page.locator('.swa-global-footer').count(), 1, 'Expected one Academy footer.');
  await page.waitForFunction(() => {
    const headers = [...document.querySelectorAll('body > header')].filter(element => element.getBoundingClientRect().height > 0);
    const footers = [...document.querySelectorAll('body > footer')].filter(element => element.getBoundingClientRect().height > 0);
    return headers.length === 1 && headers[0].classList.contains('swa-global-nav') &&
      footers.length === 1 && footers[0].classList.contains('swa-global-footer');
  }, undefined, {timeout: 5000}).catch(async () => {
    const chrome = await page.locator('body > header, body > footer').evaluateAll(elements => elements.map(element => ({
      tag: element.tagName,
      className: element.className,
      visible: element.getBoundingClientRect().height > 0,
      text: element.textContent.trim().slice(0, 100),
    })));
    throw new Error('Expected only the canonical visible page header and footer: ' + JSON.stringify(chrome));
  });
  assert.equal(await page.title(), route.title, 'The course document title changed.');
  assert.equal(await page.locator('meta[name="course-code"]').getAttribute('content'), COURSE_ID);
  assert.equal(await page.locator('meta[name="course-title"]').getAttribute('content'), COURSE_TITLE);
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), COURSE_ORIGIN + route.path);
  assert.equal(await page.locator('main h1').count(), 1);
  assert.equal((await page.locator('main h1').textContent()).trim(), courseHeading(route));
  assert.equal(await page.locator('main h1').isVisible(), true, 'Unlocked course heading must be visible.');
  assert.equal(await page.locator('.accessGate').count(), 0, 'The public preview must not acquire an enrolment gate.');
  assert.doesNotMatch(await page.locator('main').innerText(), /\bcapstone\b/i);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= viewport.width + 3, `Horizontal overflow: ${width}px > ${viewport.width}px.`);
}

async function progress(page) {
  return page.evaluate(key => ({
    session: JSON.parse(sessionStorage.getItem(key) || '[]'),
    persistent: localStorage.getItem(key),
  }), COURSE_SESSION_STORAGE_KEY);
}

export async function runWebsiteInfrastructureCourseJourney({
  origin = process.env.SKW_COURSE_TEST_ORIGIN || 'http://127.0.0.1:4174',
  executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
} = {}) {
  const base = new URL(origin);
  const browser = await chromium.launch({headless: true, ...(executablePath ? {executablePath} : {})});
  try {
    for (const {theme, viewport} of configurations) {
      const context = await browser.newContext({colorScheme: theme, viewport});
      try {
        await context.addInitScript(mode => {
          localStorage.setItem('swa-theme', mode);
          localStorage.setItem('theme', mode);
        }, theme);
        // Keep absolute canonical links intact so this checks native document
        // navigation. Local release previews serve the same responses at those
        // URLs without depending on whichever course happens to be live.
        if (base.origin !== COURSE_ORIGIN) {
          await context.route(/^https:\/\/(?:www\.)?skunkworksacademy\.com\//i, async route => {
            const requested = new URL(route.request().url());
            const response = await context.request.fetch(new URL(requested.pathname + requested.search, base).href, {failOnStatusCode: false});
            await route.fulfill({response});
          });
        }
        const page = await context.newPage();
        const runtimeErrors = [];
        const assetFailures = [];
        page.on('pageerror', error => runtimeErrors.push(error.message));
        page.on('response', response => {
          const url = new URL(response.url());
          if (/\.(?:css|js)$/i.test(url.pathname) && response.status() >= 400 &&
              [base.hostname, 'www.skunkworksacademy.com', 'skunkworksacademy.com'].includes(url.hostname)) {
            assetFailures.push(`${response.status()} ${url.pathname}`);
          }
        });

        // Direct entry into lesson two must remain locked in a fresh context.
        let response = await page.goto(new URL(COURSE_ROUTES[2].path, base).href, {waitUntil: 'domcontentloaded'});
        assert.equal(response?.status(), 200);
        await page.locator('#gate').waitFor({state: 'visible'});
        assert.equal(await page.locator('#lesson').isVisible(), false);
        assert.equal(await page.locator('#check').isVisible(), false);
        assert.deepEqual((await progress(page)).session, []);

        response = await page.goto(new URL('/courses/', base).href, {waitUntil: 'domcontentloaded'});
        assert.equal(response?.status(), 200);
        const search = page.locator('#catalog-search');
        await search.waitFor({state: 'visible'});
        await search.fill(COURSE_ID);
        await page.waitForFunction(code => {
          const cards = document.querySelectorAll('article[data-course-id]');
          return cards.length === 1 && cards[0].getAttribute('data-course-id') === code;
        }, COURSE_ID, {timeout: 10000});
        const card = page.locator(`article[data-course-id="${COURSE_ID}"]`);
        await card.waitFor({state: 'visible'});
        assert.equal(await card.count(), 1);
        assert.equal((await card.locator('h4').textContent()).trim(), COURSE_TITLE);
        const cardText = (await card.textContent()).replace(/\s+/g, ' ').trim();
        assert.ok(cardText.includes('Public preview'));
        assert.equal(await card.getByText('Public preview', {exact: true}).isVisible(), true);
        assert.ok(cardText.includes('Estimated 60–90 minutes'));
        assert.ok(cardText.includes(COURSE_PREVIEW_NOTICE));
        assert.equal(await card.locator('a').count(), 1, 'Preview must not expose an enrolment or checkout action.');
        const open = card.getByRole('link', {name: /^Open preview/});
        assert.equal(await open.getAttribute('href'), COURSE_ORIGIN + COURSE_PATH);
        assert.equal((await open.textContent()).trim(), 'Open preview');
        assert.equal(await open.evaluate(element => element.tagName), 'A');
        await page.evaluate(() => { window.__webInfrastructureDocumentProbe = 'catalogue document'; });
        await Promise.all([
          page.waitForURL(url => url.origin === COURSE_ORIGIN && url.pathname === COURSE_PATH),
          open.click(),
        ]);
        assert.equal(await page.evaluate(() => typeof window.__webInfrastructureDocumentProbe), 'undefined', 'Preview link must load its own document, outside Docusaurus routing.');
        await checkDocument(page, COURSE_ROUTES[0], viewport);
        const overview = await page.locator('main').innerText();
        for (const disclosure of ['Preview limitation.', 'formative client-side gate', 'does not authenticate learners', 'does not verify evidence', 'does not sync to the portal']) {
          assert.ok(overview.includes(disclosure), 'Missing preview disclosure: ' + disclosure);
        }
        assert.deepEqual(await progress(page), {session: [], persistent: null});
        await Promise.all([
          page.waitForURL(url => url.pathname === COURSE_ROUTES[1].path),
          page.getByRole('link', {name: 'Start mission 1', exact: true}).click(),
        ]);

        for (let number = 1; number <= 4; number++) {
          const route = COURSE_ROUTES[number];
          assert.equal(new URL(page.url()).pathname, route.path);
          await checkDocument(page, route, viewport);
          assert.equal(await page.locator('#gate').isVisible(), false);
          await page.locator('#check').waitFor({state: 'visible'});
          assert.equal(await page.locator('#next').isVisible(), false);
          assert.equal(await page.locator('#check').getAttribute('data-module'), String(number));
          const proof = page.locator('#proof');
          const submit = page.getByRole('button', {name: 'Check and unlock', exact: true});
          const syntheticEvidence = `Synthetic QA note for module ${number}: example.test represents test data. This exercises the preview interface only and is not independently verified learner evidence.`;

          if (number === 1) {
            await page.getByLabel('A browser bookmark', {exact: true}).check();
            await proof.fill(syntheticEvidence);
            await submit.click();
            await page.waitForFunction(() => document.querySelector('#feedback')?.textContent.startsWith('Not quite.'));
            assert.equal(await page.locator('#next').isVisible(), false, 'Wrong answer unlocked the next lesson.');
            assert.deepEqual(await progress(page), {session: [], persistent: null});
            await page.getByLabel(answers[0], {exact: true}).check();
            await proof.fill('Short QA note.');
            await submit.click();
            assert.equal(await proof.evaluate(element => element.validity.tooShort), true);
            assert.equal(await page.locator('#next').isVisible(), false, 'Short evidence unlocked the next lesson.');
            assert.deepEqual(await progress(page), {session: [], persistent: null});
          }

          await page.getByLabel(answers[number - 1], {exact: true}).check();
          await proof.fill(syntheticEvidence);
          await submit.click();
          await page.locator('#next').waitFor({state: 'visible'});
          assert.ok((await page.locator('#feedback').innerText()).includes('The evidence has not been independently verified.'));
          assert.deepEqual(await progress(page), {session: Array.from({length: number}, (_, index) => index + 1), persistent: null});
          const next = page.locator('#next');
          const nextPath = COURSE_ROUTES[number + 1]?.path || COURSE_PATH;
          assert.equal(await next.evaluate(element => new URL(element.href).origin), COURSE_ORIGIN);
          assert.equal(await next.evaluate(element => new URL(element.href).pathname), nextPath);
          await Promise.all([page.waitForURL(url => url.pathname === nextPath), next.click()]);
        }

        await checkDocument(page, COURSE_ROUTES[0], viewport);
        assert.deepEqual(await progress(page), {session: [1, 2, 3, 4], persistent: null});
        assert.deepEqual(runtimeErrors, [], 'Browser runtime errors: ' + runtimeErrors.join(' | '));
        assert.deepEqual(assetFailures, [], 'Course/shared asset failures: ' + assetFailures.join(' | '));
        console.log(`PASS ${COURSE_ID} ${theme}/${viewport.width}px: catalogue document navigation, fresh-session gate, wrong/short evidence rejection, four formative checks, preserved session progress and responsive shared chrome.`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runWebsiteInfrastructureCourseJourney().catch(error => {
    console.error('WEB-INF-101 browser journey failed: ' + (error.stack || error));
    process.exitCode = 1;
  });
}
