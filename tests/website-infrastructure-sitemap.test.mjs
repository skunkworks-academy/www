import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {publishWebsiteInfrastructureCourse} from '../scripts/publish-website-infrastructure-course.mjs';
import {COURSE_ORIGIN, COURSE_PATH, COURSE_ROUTES} from '../scripts/website-infrastructure-contract.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const home = `<url><loc>${COURSE_ORIGIN}/</loc></url>`;
const otherCourse = `<url><loc>${COURSE_ORIGIN}/courses/another-course</loc></url>`;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'web-inf-publication-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.cpSync(path.join(repo, COURSE_PATH), path.join(root, COURSE_PATH), {recursive: true});
  fs.mkdirSync(path.join(root, 'assets'));
  for (const file of ['academy-navigation.js', 'academy-navigation-v11.js', 'skunkworks-accessibility.css']) {
    fs.copyFileSync(path.join(repo, 'assets', file), path.join(root, 'assets', file));
  }
  fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0"?><urlset>${home}${otherCourse}</urlset>`);
  return root;
}

test('publishes all five preserved routes idempotently without changing lessons or course assets', t => {
  const root = fixture(t);
  const stripShell = html => {
    let previous;
    do {
      previous = html;
      html = html
        .replace(/<script\b[^>]*academy-navigation\.js[^>]*>\s*<\/script>\n?/gi, '')
        .replace(/<script\b[^>]*academy-navigation-v11\.js[^>]*>\s*<\/script>\n?/gi, '')
        .replace(/<link\b[^>]*skunkworks-accessibility\.css[^>]*>\n?/gi, '')
        .replace(/<header data-skunkworks-global-header="WEB-INF-101">/g, '<header>');
    } while (html !== previous);
    return html;
  };
  const originalPages = COURSE_ROUTES.map(route => fs.readFileSync(path.join(root, route.path, 'index.html'), 'utf8'));
  const originalAssets = ['course.css', 'course.js'].map(file => fs.readFileSync(path.join(root, COURSE_PATH, file)));
  assert.deepEqual(publishWebsiteInfrastructureCourse({root}), {courseId: 'WEB-INF-101', routes: 5});
  const firstSitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.ok(firstSitemap.includes(home));
  assert.ok(firstSitemap.includes(otherCourse));
  const firstPages = COURSE_ROUTES.map((route, index) => {
    assert.equal(firstSitemap.split(`<loc>${COURSE_ORIGIN}${route.path}</loc>`).length - 1, 1);
    const html = fs.readFileSync(path.join(root, route.path, 'index.html'), 'utf8');
    assert.equal(stripShell(html), stripShell(originalPages[index]));
    assert.equal((html.match(/academy-navigation\.js/g) || []).length, 1);
    assert.equal((html.match(/academy-navigation-v11\.js/g) || []).length, 1);
    assert.equal((html.match(/skunkworks-accessibility\.css/g) || []).length, 1);
    assert.ok(html.includes('<header data-skunkworks-global-header="WEB-INF-101">'));
    return html;
  });
  publishWebsiteInfrastructureCourse({root});
  assert.equal(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), firstSitemap);
  for (const [index, route] of COURSE_ROUTES.entries()) {
    assert.equal(fs.readFileSync(path.join(root, route.path, 'index.html'), 'utf8'), firstPages[index]);
  }
  for (const [index, file] of ['course.css', 'course.js'].entries()) {
    assert.deepEqual(fs.readFileSync(path.join(root, COURSE_PATH, file)), originalAssets[index]);
  }
  assert.equal(fs.existsSync(path.join(root, 'course-manifest.json')), false);
});

test('rejects a missing lesson, conflicting flat page or wrong canonical before mutating publication', t => {
  for (const fault of ['missing', 'shadow', 'canonical']) {
    const root = fixture(t);
    const lastRoute = COURSE_ROUTES.at(-1).path;
    const lastPage = path.join(root, lastRoute, 'index.html');
    if (fault === 'missing') fs.unlinkSync(lastPage);
    if (fault === 'shadow') fs.writeFileSync(path.join(root, lastRoute.replace(/\/$/, '') + '.html'), 'shadow');
    if (fault === 'canonical') fs.writeFileSync(lastPage, fs.readFileSync(lastPage, 'utf8').replace(`${COURSE_ORIGIN}${lastRoute}`, 'https://example.invalid/'));
    const overview = fs.readFileSync(path.join(root, COURSE_PATH, 'index.html'), 'utf8');
    const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
    assert.throws(() => publishWebsiteInfrastructureCourse({root}));
    assert.equal(fs.readFileSync(path.join(root, COURSE_PATH, 'index.html'), 'utf8'), overview);
    assert.equal(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), sitemap);
  }
});
