import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {verifyWebsiteInfrastructureCourse} from '../scripts/verify-website-infrastructure-course.mjs';
import {
  COURSE_ORIGIN, COURSE_PATH, COURSE_ID, COURSE_TITLE, COURSE_ROUTES,
  COURSE_SCRIPT_PATH, COURSE_PREVIEW_NOTICE,
} from '../scripts/website-infrastructure-contract.mjs';

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'web-infrastructure-publication-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  await fs.cp(path.join(repository, COURSE_PATH), path.join(root, COURSE_PATH), {recursive: true});
  await fs.mkdir(path.join(root, 'assets'));
  for (const name of ['academy-navigation.js', 'academy-navigation-v11.js', 'academy-page-contract.js', 'academy-brand-theme.css', 'skunkworks-accessibility.css']) {
    await fs.copyFile(path.join(repository, 'assets', name), path.join(root, 'assets', name));
  }
  const navigation = await fs.readFile(path.join(root, 'assets/academy-navigation.js'), 'utf8');
  const version = /\bvar VERSION = "([^"]+)";/.exec(navigation)[1];
  const runtimeRevision = /\bvar NAVIGATION_REVISION = "([^"]+)";/.exec(navigation)[1];
  for (const route of COURSE_ROUTES) {
    const filename = path.join(root, route.path, 'index.html');
    const original = await fs.readFile(filename, 'utf8');
    const tags = `<script defer src="${COURSE_ORIGIN}/assets/academy-navigation.js?v=${version}&rev=${version}" data-skunkworks-global-nav="v10"></script><script defer src="${COURSE_ORIGIN}/assets/academy-navigation-v11.js?nav=${runtimeRevision}" data-skunkworks-course-navigation="${COURSE_ID}"></script><link rel="stylesheet" href="/assets/skunkworks-accessibility.css?v=2026.08.16.1" data-skunkworks-accessibility="wcag-contrast">`;
    await fs.writeFile(filename, original.replace('</head>', tags + '</head>').replace('<header>', `<header data-skunkworks-global-header="${COURSE_ID}">`));
  }
  await fs.writeFile(path.join(root, 'courses/index.html'), `<!doctype html><html><body><article data-course-id="${COURSE_ID}"><p>${COURSE_ID}</p><h4>${COURSE_TITLE}</h4><p>Public preview</p><p>Estimated 60–90 minutes</p><p>${COURSE_PREVIEW_NOTICE}</p><a href="${COURSE_ORIGIN + COURSE_PATH}">Open preview</a></article></body></html>`);
  await fs.writeFile(path.join(root, 'sitemap.xml'), '<urlset>' + COURSE_ROUTES.map(route => `<url><loc>${COURSE_ORIGIN + route.path}</loc></url>`).join('') + '</urlset>');
  return root;
}

async function replaceIn(root, relative, before, after) {
  const filename = path.join(root, relative);
  const original = await fs.readFile(filename, 'utf8');
  assert.ok(original.includes(before), 'Fixture mutation must change existing content.');
  await fs.writeFile(filename, original.replace(before, after));
}

test('publication verifier accepts five real course documents with the composed discovery and shell contract', async t => {
  const root = await fixture(t);
  const result = await verifyWebsiteInfrastructureCourse({root});
  assert.equal(result.routes, 5);
  assert.equal(result.courseId, COURSE_ID);
  assert.equal(result.catalogue, 'verified');
  assert.equal(result.sitemap, 'verified');
  assert.equal(result.mode, 'files');
});

test('publication verifier rejects a flat HTML shadow of the preserved overview', async t => {
  const root = await fixture(t);
  await fs.writeFile(path.join(root, COURSE_PATH.slice(1, -1) + '.html'), '<html>Conflicting generated course</html>');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /Flat HTML shadows the preserved course/);
});

test('publication verifier rejects a missing lesson from the final artifact', async t => {
  const root = await fixture(t);
  await fs.rm(path.join(root, COURSE_ROUTES[3].path, 'index.html'));
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /module-03-dns-network/);
});

test('publication verifier rejects a renamed canonical route and a next link outside the five-route course', async t => {
  const root = await fixture(t);
  const file = COURSE_ROUTES[2].path + 'index.html';
  await replaceIn(root, file, `href="${COURSE_ORIGIN + COURSE_ROUTES[2].path}"`, 'href="https://www.skunkworksacademy.com/courses/renamed/"');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /incorrect canonical URL/);
  await replaceIn(root, file, 'href="https://www.skunkworksacademy.com/courses/renamed/"', `href="${COURSE_ORIGIN + COURSE_ROUTES[2].path}"`);
  await replaceIn(root, file, 'href="../module-03-dns-network/"', 'href="../capstone/"');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /incorrect course navigation destination/);
});

test('publication verifier rejects missing preview limitations and an enrolment action on the preview card', async t => {
  const root = await fixture(t);
  await replaceIn(root, COURSE_PATH + 'index.html', 'does not verify evidence', 'verifies evidence');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /missing preview disclosure: does not verify evidence/);
  await replaceIn(root, COURSE_PATH + 'index.html', 'verifies evidence', 'does not verify evidence');
  await replaceIn(root, 'courses/index.html', '</article>', '<a href="https://portal.skunkworksacademy.com/checkout/?courseId=WEB-INF-101">Register or enrol</a></article>');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /one native course link and no enrolment action/);
});

test('publication verifier rejects a missing discovery card and duplicate owned sitemap routes', async t => {
  const root = await fixture(t);
  await replaceIn(root, 'courses/index.html', 'data-course-id="WEB-INF-101"', 'data-course-id="ANOTHER-101"');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /Catalogue must contain one WEB-INF-101 card/);
  await replaceIn(root, 'courses/index.html', 'data-course-id="ANOTHER-101"', 'data-course-id="WEB-INF-101"');
  await replaceIn(root, 'sitemap.xml', '</urlset>', `<url><loc>${COURSE_ORIGIN + COURSE_PATH}</loc></url></urlset>`);
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /exactly five unique WEB-INF-101 URLs/);
});

test('publication verifier rejects stale shared-shell revisions', async t => {
  const root = await fixture(t);
  const navigation = await fs.readFile(path.join(root, 'assets/academy-navigation.js'), 'utf8');
  const version = /\bvar VERSION = "([^"]+)";/.exec(navigation)[1];
  await replaceIn(root, COURSE_PATH + 'index.html', `&rev=${version}`, '&rev=2000.01.01');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /navigation revision does not match/);
});

test('publication verifier rejects a legacy loader without the executable standalone navigation runtime', async t => {
  const root = await fixture(t);
  const file = path.join(root, COURSE_PATH, 'index.html');
  const html = await fs.readFile(file, 'utf8');
  await fs.writeFile(file, html.replace(/<script\b[^>]*data-skunkworks-course-navigation="WEB-INF-101"[^>]*><\/script>/, ''));
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /expected one executable Academy navigation runtime/);
});

test('publication verifier rejects an authored header that would duplicate canonical chrome', async t => {
  const root = await fixture(t);
  await replaceIn(root, COURSE_PATH + 'index.html', `<header data-skunkworks-global-header="${COURSE_ID}">`, '<header>');
  await assert.rejects(verifyWebsiteInfrastructureCourse({root}), /fallback header is not marked for canonical chrome replacement/);
});

test('HTTP verification checks actual status and asset Content-Type as well as publication content', async t => {
  const root = await fixture(t);
  let incorrectMime = false;
  let missingLesson = false;
  const server = http.createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (missingLesson && pathname === COURSE_ROUTES[4].path) {
        response.writeHead(404, {'content-type': 'text/html'}).end('<html>Missing lesson</html>');
        return;
      }
      const filename = path.join(root, pathname, ...(pathname.endsWith('/') ? ['index.html'] : []));
      const body = await fs.readFile(filename);
      const extension = path.extname(filename);
      const contentType = incorrectMime && pathname === COURSE_SCRIPT_PATH ? 'text/html' : {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.xml': 'application/xml'}[extension];
      response.writeHead(200, {'content-type': contentType || 'application/octet-stream'}).end(body);
    } catch {
      response.writeHead(404, {'content-type': 'text/html'}).end('<html>Missing fixture</html>');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {server.closeAllConnections(); server.close();});
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await verifyWebsiteInfrastructureCourse({baseUrl})).mode, 'http');
  incorrectMime = true;
  await assert.rejects(verifyWebsiteInfrastructureCourse({baseUrl}), /incorrect js Content-Type text\/html/);
  incorrectMime = false;
  missingLesson = true;
  await assert.rejects(verifyWebsiteInfrastructureCourse({baseUrl}), /expected HTTP 200, received 404/);
});
