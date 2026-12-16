#!/usr/bin/env node
/** Compose the www-owned WEB-INF-101 preview after the Docusaurus catalogue. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {COURSE_ID, COURSE_ORIGIN, COURSE_PATH, COURSE_ROUTES, COURSE_TITLE} from './website-infrastructure-contract.mjs';

function installTag(html, pattern, tag) {
  const existing = [...html.matchAll(pattern)];
  if (existing.length > 1) throw new Error(`${COURSE_ID}: duplicate shared shell asset.`);
  if (existing.length) return html.replace(existing[0][0], tag);
  if (!/<\/head\s*>/i.test(html)) throw new Error(`${COURSE_ID}: document has no closing head.`);
  return html.replace(/<\/head\s*>/i, `${tag}\n</head>`);
}

export function publishWebsiteInfrastructureCourse({root}) {
  root = path.resolve(root);
  const shell = fs.readFileSync(path.join(root, 'assets/academy-navigation.js'), 'utf8');
  const version = /\bvar VERSION = "([0-9.]+)";/.exec(shell)?.[1];
  const revision = /\bvar REVISION = "([0-9.]+)";/.exec(shell)?.[1];
  const navigationRevision = /\bvar NAVIGATION_REVISION = "([0-9.]+)";/.exec(shell)?.[1];
  if (!version || version !== revision) throw new Error(`${COURSE_ID}: shared navigation version/revision mismatch.`);
  const runtime = fs.readFileSync(path.join(root, 'assets/academy-navigation-v11.js'), 'utf8');
  if (!navigationRevision || /\bvar NAVIGATION_REVISION = "([0-9.]+)";/.exec(runtime)?.[1] !== navigationRevision) {
    throw new Error(`${COURSE_ID}: shared navigation runtime revision mismatch.`);
  }
  if (!fs.statSync(path.join(root, 'assets/skunkworks-accessibility.css')).isFile()) {
    throw new Error(`${COURSE_ID}: shared accessibility stylesheet is missing.`);
  }
  const navigation = `<script defer src="https://skunkworksacademy.com/assets/academy-navigation.js?v=${version}&rev=${revision}" data-skunkworks-global-nav="v10"></script>`;
  // The legacy loader deliberately skips /courses to protect Docusaurus. This
  // www-owned static course needs the actual runtime, which loads the shared
  // header and footer itself, without changing that global routing safeguard.
  const navigationRuntime = `<script defer src="${COURSE_ORIGIN}/assets/academy-navigation-v11.js?nav=${navigationRevision}" data-skunkworks-course-navigation="${COURSE_ID}"></script>`;
  const accessibility = '<link rel="stylesheet" href="/assets/skunkworks-accessibility.css?v=2026.08.16.1" data-skunkworks-accessibility="wcag-contrast" />';
  const pages = COURSE_ROUTES.map(({path: route}) => {
    const relative = route.replace(/^\/+|\/+$/g, '');
    if (fs.existsSync(path.join(root, relative + '.html'))) {
      throw new Error(`${COURSE_ID}: flat HTML would shadow the preserved route ${route}`);
    }
    const file = path.join(root, relative, 'index.html');
    const original = fs.readFileSync(file, 'utf8');
    for (const expected of [
      `<meta name="course-code" content="${COURSE_ID}"`,
      `<meta name="course-title" content="${COURSE_TITLE}"`,
      `<link rel="canonical" href="${COURSE_ORIGIN}${route}"`,
    ]) {
      if (!original.includes(expected)) throw new Error(`${COURSE_ID}: identity/canonical mismatch on ${route}`);
    }
    let html = installTag(original,
      /<script\b[^>]*(?:academy-navigation\.js|data-skunkworks-global-nav|data-skunkworks-global-shell)[^>]*>\s*<\/script>/gi,
      navigation);
    html = installTag(html,
      /<script\b[^>]*(?:academy-navigation-v11\.js|data-skunkworks-course-navigation)[^>]*>\s*<\/script>/gi,
      navigationRuntime);
    html = installTag(html,
      /<link\b[^>]*(?:skunkworks-accessibility\.css|data-skunkworks-accessibility)[^>]*>/gi,
      accessibility);
    // Retain the authored fallback when JavaScript is unavailable. Once the
    // canonical runtime loads, its existing cleanup recognises this marker.
    const fallbackHeader = /<header(?: data-skunkworks-global-header="WEB-INF-101")?>/g;
    if ([...html.matchAll(fallbackHeader)].length !== 1) {
      throw new Error(`${COURSE_ID}: expected one authored fallback header on ${route}`);
    }
    html = html.replace(fallbackHeader, `<header data-skunkworks-global-header="${COURSE_ID}">`);
    return {file, original, html};
  });
  for (const asset of ['course.css', 'course.js']) {
    const file = path.join(root, COURSE_PATH, asset);
    if (!fs.statSync(file).isFile() || !fs.statSync(file).size) throw new Error(`${COURSE_ID}: empty or missing ${asset}`);
  }

  const sitemapFile = path.join(root, 'sitemap.xml');
  const originalSitemap = fs.readFileSync(sitemapFile, 'utf8');
  if (!/<urlset\b/i.test(originalSitemap) || !/<\/urlset>\s*$/i.test(originalSitemap)) {
    throw new Error(`${COURSE_ID}: root sitemap must be an XML urlset.`);
  }
  const expectedPaths = new Set(COURSE_ROUTES.map(route => route.path.replace(/\/$/, '')));
  const retained = originalSitemap.replace(/<url\b[^>]*>[\s\S]*?<\/url>\s*/gi, entry => {
    const loc = /<loc>([^<]+)<\/loc>/i.exec(entry)?.[1];
    if (!loc) throw new Error(`${COURSE_ID}: sitemap entry has no location.`);
    const url = new URL(loc.replaceAll('&amp;', '&'));
    const pathname = url.pathname.replace(/\/$/, '');
    if (url.origin !== COURSE_ORIGIN ||
      (pathname !== COURSE_PATH.slice(0, -1) && !url.pathname.startsWith(COURSE_PATH))) return entry;
    if (!expectedPaths.has(pathname) || url.search || url.hash) {
      throw new Error(`${COURSE_ID}: unexpected standalone sitemap route ${url.href}`);
    }
    return '';
  });
  const entries = COURSE_ROUTES.map(route => `<url><loc>${COURSE_ORIGIN}${route.path}</loc></url>`).join('\n');
  const sitemap = retained.replace(/\s*<\/urlset>\s*$/i, `\n${entries}\n</urlset>\n`);

  // All input validation finishes before publication changes any document.
  for (const page of pages) if (page.html !== page.original) fs.writeFileSync(page.file, page.html);
  if (sitemap !== originalSitemap) fs.writeFileSync(sitemapFile, sitemap);
  return {courseId: COURSE_ID, routes: COURSE_ROUTES.length};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const index = args.indexOf('--root');
  const root = index === -1 ? '.' : args[index + 1];
  if (!root) throw new Error('--root requires a path.');
  console.log(publishWebsiteInfrastructureCourse({root}));
}
