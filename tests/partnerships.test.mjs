import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const partners = readFileSync(new URL('../partners/index.html', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../assets/academy-partnerships.css', import.meta.url), 'utf8');

test('homepage contains all eight featured learning and partner cards and routes to their partnership detail cards', () => {
  const section = home.match(/<ul class="swa-partnerships__grid">([\s\S]*?)<\/ul>/)?.[1];
  assert.ok(section, 'homepage partnership grid exists');
  for (const [name, anchor] of [
    ['Google for Education', 'google-cloud'],
    ['Microsoft', 'microsoft'],
    ['IBM', 'ibm'],
    ['Red Hat', 'red-hat'],
    ['CompTIA', 'comptia'],
    ['Cisco Networking Academy', 'cisco-netacad'],
    ['Linux Foundation', 'linux-foundation'],
    ['GitHub', 'github'],
  ]) {
    assert.match(section, new RegExp('href="/partners/#' + anchor + '"'), name + ' links to partner details');
    assert.match(section, new RegExp('<h3>' + name + '</h3>'), name + ' is prominently named');
    assert.match(partners, new RegExp('id="' + anchor + '"'), name + ' detail target exists');
  }
  assert.equal((section.match(/class="swa-partner swa-partner--summary"/g) || []).length, 8);
});

test('Microsoft designation, badge and official directory link agree with the Partners page', () => {
  for (const markup of [home, partners]) {
    assert.match(markup, /Microsoft in Education Global Training Partner/);
    assert.match(markup, /images\.credly\.com\/images\/b5533d2d-f332-4868-8c2a-83fd22b3caac\/blob/);
  }
  assert.match(partners, /https:\/\/learn\.microsoft\.com\/en-us\/training\/educator-center\/programs\/global-training-partner\/find-global-training-partner/);
});

test('partner grid retains desktop and tablet/mobile breakpoints for eight cards', () => {
  assert.match(styles, /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(styles, /@media\s*\(max-width:\s*1000px\)[\s\S]*?repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(styles, /@media\s*\(max-width:\s*580px\)[\s\S]*?minmax\(0, 1fr\)/);
});

test('Google for Education is prominent without asserting an unverified programme designation', () => {
  for (const markup of [home, partners]) {
    assert.match(markup, /<h3(?: id="google-cloud-heading")?>Google for Education<\/h3>/);
    assert.match(markup, /Google Cloud Partner · Education-focused learning/);
    assert.match(markup, /alt="Google Cloud Partner badge"/);
  }
  assert.match(partners, /Google Workspace for Education/);
});

test('Linux Foundation uses the requested pinned PNG in both Academy cards without implying partner accreditation', () => {
  const image = 'https://raw.githubusercontent.com/skunkworks-academy/linux-foundation/132771d2bc822c060c9b8c80805c8c451657b7fd/D59973B5-EC3C-455B-85B4-976E364CD3CF.PNG';
  assert.ok(home.includes('href="/partners/#linux-foundation"'));
  assert.ok(partners.includes('id="linux-foundation"'));
  for (const markup of [home, partners]) {
    assert.ok(markup.includes('Training &amp; certification resources'));
    assert.ok(markup.includes(`src="${image}" alt="The Linux Foundation logo"`));
    assert.ok(markup.includes('class="swa-partner__art swa-partner__art--linux-foundation"'));
    assert.doesNotMatch(markup, /swa-partner__nameplate|swa-partner__art--text|lf-stacked-knockout\.svg|Linux_Foundation_logo\.png/);
    assert.ok(markup.includes('academy-partnerships.css?v=2026.11.29.1'));
  }
  assert.ok(partners.includes('https://github.com/skunkworks-academy/linux-foundation/blob/132771d2bc822c060c9b8c80805c8c451657b7fd/D59973B5-EC3C-455B-85B4-976E364CD3CF.PNG'));
  assert.ok(partners.includes('does not imply accreditation, sponsorship or endorsement'));
  assert.ok(partners.includes('do not imply Skunkworks holds an Authorized Training Partner designation'));
  // Validate complete destination URLs inside this specific card. Substring checks
  // can accept untrusted hosts such as training.linuxfoundation.org.attacker.test.
  const linuxFoundationArticle = partners.match(/<article\b[^>]*\bid="linux-foundation"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(linuxFoundationArticle, 'Linux Foundation resource card exists');
  const actualLinks = [...linuxFoundationArticle.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)]
    .map(([, href]) => href);
  const expectedLinks = [
    'https://training.linuxfoundation.org/learning-paths/',
    'https://training.linuxfoundation.org/certification-catalog/',
    'https://github.com/skunkworks-academy/linux-foundation/blob/132771d2bc822c060c9b8c80805c8c451657b7fd/D59973B5-EC3C-455B-85B4-976E364CD3CF.PNG',
  ];
  assert.deepEqual(actualLinks, expectedLinks, 'all three resource card destinations must match exactly');
  for (const [index, pathname] of ['/learning-paths/', '/certification-catalog/'].entries()) {
    const url = new URL(actualLinks[index]);
    assert.equal(url.origin, 'https://training.linuxfoundation.org');
    assert.equal(url.pathname, pathname);
    assert.equal(url.search, '');
    assert.equal(url.hash, '');
    assert.equal(url.username, '');
    assert.equal(url.password, '');
  }
  assert.ok(styles.includes('.swa-partner__art--linux-foundation img'));
  assert.match(styles, /object-fit:\s*contain/);
  assert.match(styles, /\.swa-partner__art \{[\s\S]*?background:\s*#ffffff/);
});

test('GitHub is discoverable via the existing logo and official educational pathways, without unverified designation', () => {
  assert.match(home, /href="\/partners\/#github"/);
  assert.match(partners, /id="github"/);
  for (const markup of [home, partners]) {
    assert.match(markup, /<h3(?: id="github-heading")?>GitHub<\/h3>/);
    assert.match(markup, /src="\/partners\/images\/gh-logo\.png" alt="GitHub logo" width="3840" height="2160"/);
    assert.match(markup, /Education, learning &amp; certification resources/);
  }
  assert.match(partners, /https:\/\/github\.com\/education"/);
  assert.match(partners, /https:\/\/github\.com\/education\/teachers\/toolbox"/);
  assert.match(partners, /https:\/\/learn\.github\.com\/certifications"/);
  assert.match(partners, /not a claim that Skunkworks is an authorized GitHub Education or training partner/);
});
