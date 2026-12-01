// Verify the artwork inside the intended card, not elsewhere on the page.
import assert from 'node:assert/strict';

const logo = '/assets/partners/the-linux-foundation-education.png';
const attr = (tag, name) => tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27)', 'i'))?.slice(1).find(v => v !== undefined) ?? '';

export function validateLinuxFoundationCard(markup, surface) {
  const clean = markup.replace(/<!--[\s\S]*?-->/g, '');
  const homepage = surface === 'homepage';
  const tag = homepage ? 'a' : 'article';
  const matches = [...clean.matchAll(new RegExp('<' + tag + '\\b([^>]*)>([\\s\\S]*?)<\\/' + tag + '\\s*>', 'gi'))];
  const cards = matches.filter(([, attrs]) => homepage
    ? attr(attrs, 'href') === '/partners/#linux-foundation'
    : attr(attrs, 'id') === 'linux-foundation');
  assert.equal(cards.length, 1, surface + ': expected exactly one Linux Foundation card');
  const card = cards[0][2];
  const images = [...card.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  assert.equal(images.length, 1, surface + ': expected one Linux Foundation card image');
  assert.equal(attr(images[0], 'src'), logo, surface + ': incorrect Linux Foundation artwork');
  assert.ok(attr(images[0], 'alt').trim(), surface + ': missing artwork alt text');
  const legacy = [...card.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)].some(([, , attrs]) =>
    attr(attrs, 'class').split(/\s+/).includes('swa-partner__nameplate'));
  assert.equal(legacy, false, surface + ': legacy nameplate remains in Linux Foundation card');
}
