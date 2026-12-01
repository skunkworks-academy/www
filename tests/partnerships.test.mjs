import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateLinuxFoundationCard, validateLinuxFoundationResourceLinks } from '../scripts/lib/linux-foundation-card.mjs';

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

test('Linux Foundation learning resources are linked without claiming authorized partnership status', () => {
  assert.match(home, /href="\/partners\/#linux-foundation"/);
  assert.match(partners, /id="linux-foundation"/);
  for (const markup of [home, partners]) {
    assert.match(markup, /Training &amp; certification resources/);
    assert.match(markup, /The Linux Foundation/);
  }
  assert.match(partners, /https:\/\/training\.linuxfoundation\.org\/learning-paths\//);
  assert.match(partners, /https:\/\/training\.linuxfoundation\.org\/certification-catalog\//);
  assert.match(partners, /do not imply Skunkworks holds an Authorized Training Partner designation/);
  assert.match(styles, /\.swa-partner__nameplate/);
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

test('Sage and PECB are external learning resources without unverified Academy authorisation', () => {
  assert.ok(partners.includes('href="https://www.sage.com/en-za/learning-services/" target="_blank" rel="noopener noreferrer"'));
  assert.ok(partners.includes('href="https://pecb.com/en/join-the-pecb-partnership-program" target="_blank" rel="noopener noreferrer"'));
  assert.ok(partners.includes('Academy authorisation is not implied.'));
  assert.ok(partners.includes('Academy partner status is not implied.'));
  assert.ok(!home.includes('Sage University &amp; Learning Services'));
});

test('Linux Foundation artwork is scoped to its actual card on both surfaces', () => {
  validateLinuxFoundationCard(home, 'homepage');
  validateLinuxFoundationCard(partners, 'partners page');
  const logo = '/assets/partners/the-linux-foundation-education.png';
  const correct = '<img src="' + logo + '" alt="Linux Foundation Education">';
  const wrap = content => '<article id="linux-foundation">' + content + '</article>';
  assert.throws(() => validateLinuxFoundationCard(correct + wrap('<img src="/wrong.png" alt="Wrong">'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap(correct + '<span class="extra swa-partner__nameplate">The Linux Foundation</span>'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard('<article id="linux-foundation" class="swa-partner swa-partner__nameplate">' + correct + '</article>', 'partners page'));
  assert.throws(() => validateLinuxFoundationCard('<a href="/partners/#linux-foundation" class="swa-partner__nameplate extra">' + correct + '</a>', 'homepage'));
  assert.throws(() => validateLinuxFoundationCard(wrap('<!-- ' + correct + ' -->'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap(correct) + wrap(correct), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap('<script type="text/plain">' + correct + '</script>'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap('<template>' + correct + '</template>'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap('<im<!-- -->g src="' + logo + '" alt="Fake">'), 'partners page'));
  assert.throws(() => validateLinuxFoundationCard(wrap('<img src="' + logo + '">'), 'partners page'));
  validateLinuxFoundationCard(wrap("<img alt='Logo > programme' src='" + logo + "'>"), 'partners page');
});

test('Linux Foundation official resource links match the approved destinations inside the actual card', () => {
  validateLinuxFoundationResourceLinks(partners);
  const valid="<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"https://training.linuxfoundation.org/learning-paths/\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/\">Certs</a></article>";
  validateLinuxFoundationResourceLinks(valid);
  for(const invalid of ["<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"https://training.linuxfoundation.org.example.invalid/learning-paths/\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/\">Certs</a></article>","<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"http://training.linuxfoundation.org/learning-paths/\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/\">Certs</a></article>","<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"https://training.linuxfoundation.org/learning-paths/?redirect=x\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/\">Certs</a></article>","<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"https://training.linuxfoundation.org/learning-paths/\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/#extra\">Certs</a></article>","<article id=\"linux-foundation\"><img src=\"/assets/partners/the-linux-foundation-education.png\" alt=\"Linux Foundation Education\"><a href=\"https://training.linuxfoundation.org/learning-paths/\">Paths</a><a href=\"https://training.linuxfoundation.org/certification-catalog/\">Certs</a><a href=\"https://example.invalid/\">Unexpected</a></article>"]) assert.throws(()=>validateLinuxFoundationResourceLinks(invalid));
});
