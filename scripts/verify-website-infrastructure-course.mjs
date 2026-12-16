#!/usr/bin/env node
/** Verify the preserved WEB-INF-101 publication using files or real HTTP responses. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  COURSE_ORIGIN, COURSE_PATH, COURSE_ID, COURSE_TITLE, COURSE_ROUTES,
  COURSE_STYLE_PATH, COURSE_SCRIPT_PATH, COURSE_SESSION_STORAGE_KEY,
  COURSE_PREVIEW_NOTICE, courseHeading,
} from './website-infrastructure-contract.mjs';

const ownedRoutes = new Set(COURSE_ROUTES.map(route => route.path));
const academyOrigins = new Set([COURSE_ORIGIN, 'https://skunkworksacademy.com']);
const navigationPath = '/assets/academy-navigation.js';
const navigationRuntimePath = '/assets/academy-navigation-v11.js';
const accessibilityPath = '/assets/skunkworks-accessibility.css';

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function decodeHtml(value) {
  const named = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' '};
  return String(value).replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
    if (entity[0] !== '#') return named[entity.toLowerCase()] ?? match;
    const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

function plainText(html) {
  // Extract comparison text only; do not concatenate the surrounding tokens
  // when omitting comments or executable/style content.
  return decodeHtml(html.replace(/<!--[^]*?-->|<(script|style)\b[^>]*>[^]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function attributes(source) {
  const values = {};
  const expression = /(?:^|\s)([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of source.matchAll(expression)) {
    values[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return values;
}

function tags(html, name) {
  const expression = new RegExp('<' + name + '\\b((?:"[^\"]*"|\'[^\']*\'|[^\'\">])*)>', 'gi');
  return [...html.matchAll(expression)].map(match => attributes(match[1]));
}

function elements(html, name) {
  const expression = new RegExp('<' + name + '\\b((?:"[^\"]*"|\'[^\']*\'|[^\'\">])*)>([^]*?)</' + name + '\\s*>', 'gi');
  return [...html.matchAll(expression)].map(match => ({attributes: attributes(match[1]), html: match[2], text: plainText(match[2])}));
}

function exactlyOne(values, message) {
  requireCondition(values.length === 1, message + ` (found ${values.length}).`);
  return values[0];
}

function resolveReference(reference, pathname) {
  try { return new URL(reference, COURSE_ORIGIN + pathname); }
  catch { throw new Error(`${pathname}: invalid URL reference ${reference}.`); }
}

function assetReferences(html, pathname) {
  return [
    ...tags(html, 'script').filter(tag => tag.src).map(tag => ({url: resolveReference(tag.src, pathname), kind: 'js', attributes: tag})),
    ...tags(html, 'link').filter(tag => (tag.rel || '').split(/\s+/).includes('stylesheet') && tag.href)
      .map(tag => ({url: resolveReference(tag.href, pathname), kind: 'css', attributes: tag})),
  ];
}

export function inspectCourseHtml(html, route, navigationRevision, runtimeRevision) {
  const label = route.path;
  requireCondition(/<!doctype\s+html/i.test(html) && /<html\b/i.test(html), `${label}: not an HTML document.`);
  const title = exactlyOne(elements(html, 'title'), `${label}: expected one document title`);
  requireCondition(title.text === route.title, `${label}: incorrect document title: ${title.text}.`);
  const heading = exactlyOne(elements(html, 'h1'), `${label}: expected one course H1`);
  requireCondition(heading.text === courseHeading(route), `${label}: incorrect course heading.`);
  const metas = tags(html, 'meta');
  for (const [name, value] of [['course-code', COURSE_ID], ['course-title', COURSE_TITLE]]) {
    const meta = exactlyOne(metas.filter(tag => tag.name === name), `${label}: expected one ${name} metadata value`);
    requireCondition(meta.content === value, `${label}: incorrect ${name} metadata.`);
  }
  const canonical = exactlyOne(tags(html, 'link').filter(tag => (tag.rel || '').split(/\s+/).includes('canonical')), `${label}: expected one canonical URL`);
  requireCondition(canonical.href === COURSE_ORIGIN + label, `${label}: incorrect canonical URL.`);
  const main = exactlyOne(elements(html, 'main'), `${label}: expected one main region`);
  requireCondition(main.text.includes(COURSE_ID), `${label}: visible course code is missing.`);
  requireCondition(!/\bcapstone\b/i.test(main.text), `${label}: unexpected capstone content.`);
  const fallbackHeader = exactlyOne(tags(html, 'header'), `${label}: expected one authored fallback header`);
  requireCondition(fallbackHeader['data-skunkworks-global-header'] === COURSE_ID, `${label}: fallback header is not marked for canonical chrome replacement.`);

  const assets = assetReferences(html, label);
  const stylesheet = exactlyOne(assets.filter(asset => asset.url.pathname === COURSE_STYLE_PATH), `${label}: expected one shared course stylesheet`);
  requireCondition(stylesheet.url.origin === COURSE_ORIGIN, `${label}: course stylesheet must remain on the Academy origin.`);
  const lessonNumber = COURSE_ROUTES.findIndex(item => item.path === route.path);
  const courseScripts = assets.filter(asset => asset.url.pathname === COURSE_SCRIPT_PATH);
  requireCondition(courseScripts.length === (lessonNumber === 0 ? 0 : 1), `${label}: incorrect shared course script count.`);
  requireCondition(courseScripts.every(asset => asset.url.origin === COURSE_ORIGIN), `${label}: course script must remain on the Academy origin.`);
  const navigation = exactlyOne(assets.filter(asset => asset.url.pathname === navigationPath && academyOrigins.has(asset.url.origin)), `${label}: expected one canonical Academy navigation script`);
  requireCondition(navigation.attributes['data-skunkworks-global-nav'] === 'v10' && 'defer' in navigation.attributes, `${label}: canonical navigation marker or defer is missing.`);
  requireCondition(navigation.url.searchParams.get('v') === navigationRevision && navigation.url.searchParams.get('rev') === navigationRevision, `${label}: navigation revision does not match the published shell.`);
  const runtime = exactlyOne(assets.filter(asset => asset.url.pathname === navigationRuntimePath && asset.url.origin === COURSE_ORIGIN), `${label}: expected one executable Academy navigation runtime`);
  requireCondition(runtime.attributes['data-skunkworks-course-navigation'] === COURSE_ID && 'defer' in runtime.attributes, `${label}: standalone navigation runtime marker or defer is missing.`);
  requireCondition(runtime.url.searchParams.get('nav') === runtimeRevision, `${label}: standalone navigation runtime revision is stale.`);
  const accessibility = exactlyOne(assets.filter(asset => asset.url.pathname === accessibilityPath && academyOrigins.has(asset.url.origin)), `${label}: expected one Academy accessibility stylesheet`);
  requireCondition(accessibility.attributes['data-skunkworks-accessibility'] === 'wcag-contrast', `${label}: accessibility contract marker is missing.`);

  const links = tags(main.html, 'a').filter(tag => tag.href);
  for (const link of links) {
    const destination = resolveReference(link.href, label);
    if (destination.pathname === COURSE_PATH.slice(0, -1) || destination.pathname.startsWith(COURSE_PATH)) {
      requireCondition(destination.origin === COURSE_ORIGIN && ownedRoutes.has(destination.pathname) && !destination.search, `${label}: incorrect course navigation destination ${link.href}.`);
    }
    if (destination.origin === COURSE_ORIGIN && destination.pathname === label && destination.hash) {
      const id = decodeURIComponent(destination.hash.slice(1));
      const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      requireCondition(new RegExp('\\bid\\s*=\\s*[\"\']' + escapedId + '[\"\']').test(html), `${label}: missing same-page anchor ${destination.hash}.`);
    }
  }
  if (lessonNumber === 0) {
    for (const text of ['Preview limitation.', 'this browser session', 'formative client-side gate', 'does not authenticate learners', 'does not verify evidence', 'does not sync to the portal']) {
      requireCondition(main.text.includes(text), `${label}: missing preview disclosure: ${text}.`);
    }
    requireCondition(links.some(link => resolveReference(link.href, label).href === COURSE_ORIGIN + COURSE_ROUTES[1].path), `${label}: first lesson link is missing.`);
  } else {
    const form = exactlyOne(tags(main.html, 'form').filter(tag => tag.id === 'check'), `${label}: knowledge check is missing`);
    requireCondition(form['data-module'] === String(lessonNumber), `${label}: incorrect lesson progression number.`);
    const next = exactlyOne(links.filter(link => link.id === 'next'), `${label}: progression link is missing`);
    const expected = COURSE_ROUTES[lessonNumber + 1]?.path || COURSE_PATH;
    requireCondition(resolveReference(next.href, label).href === COURSE_ORIGIN + expected, `${label}: incorrect next lesson link.`);
    requireCondition('hidden' in next, `${label}: next lesson must start locked.`);
  }
  return assets;
}

export function inspectCatalogueHtml(html) {
  const card = exactlyOne(elements(html, 'article').filter(item => item.attributes['data-course-id'] === COURSE_ID), `Catalogue must contain one ${COURSE_ID} card`);
  const title = exactlyOne(elements(card.html, 'h4'), 'Preview card must contain one course title');
  requireCondition(title.text === COURSE_TITLE, 'Catalogue preview title is incorrect.');
  requireCondition(card.text.includes(COURSE_ID), 'Catalogue preview code is missing.');
  for (const expected of ['Public preview', 'Estimated 60–90 minutes', COURSE_PREVIEW_NOTICE]) {
    requireCondition(card.text.includes(expected), `Catalogue preview disclosure is missing: ${expected}`);
  }
  const link = exactlyOne(elements(card.html, 'a'), 'Preview card must have one native course link and no enrolment action');
  requireCondition(link.text === 'Open preview' && link.attributes.href === COURSE_ORIGIN + COURSE_PATH, 'Catalogue preview link does not use the canonical document destination.');
  requireCondition(!('onclick' in link.attributes) && !link.attributes.target, 'Catalogue preview link must navigate the current document.');
  requireCondition(!/\b(?:Published|Register\s*(?:\/|or)?\s*enrol|Enquire about facilitation)\b/i.test(card.text), 'Catalogue card incorrectly claims a published or enrolment offering.');
}

export function inspectSitemap(xml) {
  requireCondition(/<urlset\b/i.test(xml) && /<\/urlset>\s*$/i.test(xml), 'Root sitemap is not a complete XML urlset.');
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(match => decodeHtml(match[1]));
  const owned = locations.filter(location => {
    try {
      const url = new URL(location);
      return url.origin === COURSE_ORIGIN && (url.pathname === COURSE_PATH.slice(0, -1) || url.pathname.startsWith(COURSE_PATH));
    } catch { throw new Error('Invalid root sitemap URL: ' + location); }
  });
  requireCondition(owned.length === COURSE_ROUTES.length && new Set(owned).size === COURSE_ROUTES.length, 'Root sitemap must contain exactly five unique WEB-INF-101 URLs.');
  for (const route of COURSE_ROUTES) requireCondition(owned.includes(COURSE_ORIGIN + route.path), 'Root sitemap is missing canonical course URL: ' + route.path);
}

function checkContentType(contentType, kind, reference) {
  const expected = {html: /^text\/html(?:;|$)/i, css: /^text\/css(?:;|$)/i, js: /^(?:text|application)\/(?:javascript|x-javascript)(?:;|$)/i, xml: /^(?:text|application)\/xml(?:;|$)/i}[kind];
  requireCondition(expected.test(contentType), `${reference}: incorrect ${kind} Content-Type ${contentType || '<missing>'}.`);
}

export async function verifyWebsiteInfrastructureCourse({root, baseUrl} = {}) {
  requireCondition(!(root && baseUrl), 'Choose --root or --base-url, not both.');
  const localRoot = path.resolve(root || '.');
  const base = baseUrl ? new URL(baseUrl) : null;
  requireCondition(!base || ['http:', 'https:'].includes(base.protocol), 'Base URL must use HTTP or HTTPS.');
  const cache = new Map();
  async function readResource(reference, kind) {
    const requested = resolveReference(reference, '/');
    requireCondition(academyOrigins.has(requested.origin), 'Cannot verify a resource outside the Academy origin: ' + reference);
    const key = requested.pathname + requested.search;
    if (!cache.has(key)) {
      cache.set(key, (async () => {
        let body;
        if (base) {
          const url = new URL(key, base);
          const response = await fetch(url, {signal: AbortSignal.timeout(20000), redirect: 'follow'});
          requireCondition(response.status === 200, `${key}: expected HTTP 200, received ${response.status}.`);
          const finalUrl = new URL(response.url);
          requireCondition(finalUrl.origin === base.origin && finalUrl.pathname === url.pathname, `${key}: unexpected publication redirect to ${response.url}.`);
          checkContentType(response.headers.get('content-type') || '', kind, key);
          body = await response.text();
        } else {
          const relative = requested.pathname.replace(/^\/+/, '') + (requested.pathname.endsWith('/') ? 'index.html' : '');
          const filename = path.resolve(localRoot, relative);
          requireCondition(filename.startsWith(localRoot + path.sep), 'Unsafe artifact path: ' + key);
          body = await fs.readFile(filename, 'utf8');
        }
        requireCondition(body.trim().length > 0, key + ': empty publication resource.');
        if (kind === 'css' || kind === 'js') requireCondition(!/^\s*(?:<!doctype\s+html|<html\b)/i.test(body), key + ': asset contains an HTML fallback.');
        return body;
      })());
    }
    return cache.get(key);
  }

  const navigationSource = await readResource(navigationPath, 'js');
  const revision = /\bvar REVISION = "([^"]+)";/.exec(navigationSource)?.[1];
  const version = /\bvar VERSION = "([^"]+)";/.exec(navigationSource)?.[1];
  requireCondition(Boolean(revision) && version === revision, 'Published Academy shell VERSION/REVISION is missing or inconsistent.');
  const runtimeRevision = /\bvar NAVIGATION_REVISION = "([^"]+)";/.exec(navigationSource)?.[1];
  const runtimeSource = await readResource(navigationRuntimePath, 'js');
  requireCondition(Boolean(runtimeRevision) && /\bvar NAVIGATION_REVISION = "([^"]+)";/.exec(runtimeSource)?.[1] === runtimeRevision, 'Published navigation runtime revision does not match the shell.');
  const assets = new Map();
  for (const route of COURSE_ROUTES) {
    const html = await readResource(route.path, 'html');
    for (const asset of inspectCourseHtml(html, route, revision, runtimeRevision)) {
      if (academyOrigins.has(asset.url.origin)) assets.set(asset.url.href, asset.kind);
    }
    if (!base) {
      const flat = path.join(localRoot, route.path.slice(1, -1) + '.html');
      requireCondition(!await fs.stat(flat).then(() => true, error => {if (error.code === 'ENOENT') return false; throw error;}), 'Flat HTML shadows the preserved course: ' + flat);
    }
  }
  if (!base) {
    const actual = [];
    async function scan(directory) {
      for (const entry of await fs.readdir(directory, {withFileTypes: true})) {
        const filename = path.join(directory, entry.name);
        if (entry.isDirectory()) await scan(filename);
        else if (entry.isFile() && entry.name.endsWith('.html')) actual.push(filename);
      }
    }
    await scan(path.join(localRoot, COURSE_PATH));
    requireCondition(actual.length === COURSE_ROUTES.length, 'Preserved course must contain exactly five HTML documents.');
  }
  for (const [reference, kind] of assets) await readResource(reference, kind);
  const courseScript = await readResource(COURSE_SCRIPT_PATH, 'js');
  requireCondition(courseScript.includes(COURSE_SESSION_STORAGE_KEY) && courseScript.includes('sessionStorage'), 'The existing browser-session progress contract is missing.');
  inspectCatalogueHtml(await readResource('/courses/', 'html'));
  inspectSitemap(await readResource('/sitemap.xml', 'xml'));
  return {courseId: COURSE_ID, routes: COURSE_ROUTES.length, assets: assets.size, catalogue: 'verified', sitemap: 'verified', mode: base ? 'http' : 'files'};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = {};
    for (let index = 2; index < process.argv.length; index += 2) {
      const flag = process.argv[index], value = process.argv[index + 1];
      requireCondition(['--root', '--base-url'].includes(flag) && value && !value.startsWith('--'), 'Usage: node scripts/verify-website-infrastructure-course.mjs [--root PATH | --base-url URL]');
      const key = flag === '--root' ? 'root' : 'baseUrl';
      requireCondition(!options[key], 'Duplicate verifier option: ' + flag);
      options[key] = value;
    }
    console.log('WEB-INF-101 publication verified: ' + JSON.stringify(await verifyWebsiteInfrastructureCourse(options)));
  } catch (error) {
    console.error('WEB-INF-101 publication verification failed: ' + error.message);
    process.exitCode = 1;
  }
}
