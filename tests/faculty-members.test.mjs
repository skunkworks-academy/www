import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('..' + path, import.meta.url));
const page = read('/faculty/index.html').toString();
const dataText = read('/faculty/members.json').toString();
const data = JSON.parse(dataText);
const profiles = [
  ['skunky', 'Skunky', 'Learning companion', '/assets/contact-skunkie.webp', '/contact.html'],
  ['astrix', 'Astrix', 'Voice and networking', '/faculty/assets/portraits/astrix.webp', '/asterisk/'],
  ['zero', 'Zero', 'Cybersecurity', '/faculty/assets/portraits/zero.webp', '/guides/zero-trust-lab-controls.html'],
  ['xefinia', 'Xefinia', 'Languages', '/faculty/assets/portraits/xefinia.webp', 'https://www.unisa.ac.za/']
];
const cards = Array.from(page.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g), match => match[0]);

test('the directory shows the four virtual guides in order with local WebP portraits', () => {
  assert.equal(cards.length, profiles.length);
  profiles.forEach(([id, name, speciality, src], i) => {
    const card = cards[i];
    assert.ok(card.includes('id="' + id + '" aria-labelledby="' + id + '-name"'));
    assert.ok(card.includes('<h2 id="' + id + '-name">' + name + '</h2>'));
    assert.ok(card.includes('>' + speciality + '</span>'));
    assert.equal(card.match(/<img\b/g)?.length, 1);
    assert.equal(card.match(/<img src="([^"]+)" alt="[^"]+"/)?.[1], src);
    const image = read(src);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
  });
});

test('Astrix uses the supplied robot portrait and preserves the Asterisk course and legacy bookmark', () => {
  const card = cards[1];
  assert.match(card, /id="asterisk"/);
  assert.match(card, /alt="Astrix, an orange robot wearing a headset with a microphone" width="1254" height="1254"/);
  assert.match(card, /href="\/asterisk\/">Asterisk course/);
  assert.doesNotMatch(page, /robotic owl|Chat with Asterisk|Asterisk’s answer/);
});

test('every guide has a question, a native answer disclosure and a relevant resource', () => {
  profiles.forEach(([, name, , , destination], i) => {
    const card = cards[i];
    assert.match(card, /<p class="question">[^<]+\?<\/p>/);
    assert.match(card, /<details>\s*<summary>[^<]+<\/summary>\s*<p>[\s\S]+?<\/p>\s*<\/details>/);
    assert.ok(card.includes('<summary>' + name + '’s answer</summary>'));
    const url = new URL(card.match(/<a class="resource" href="([^"]+)"/)[1], 'https://www.skunkworksacademy.com');
    if (destination.startsWith('/')) {
      assert.equal(url.origin, 'https://www.skunkworksacademy.com');
      assert.equal(url.pathname, destination);
      assert.ok(read(destination.endsWith('/') ? destination + 'index.html' : destination).length);
    } else {
      assert.equal(url.origin + '/', destination);
      assert.ok(url.pathname.endsWith('.pdf'));
    }
  });
});

test('the only data in each Student chat link is its matching tutor ID', () => {
  assert.match(page, /sign in with a Student account/);
  assert.match(page, /share your monthly AI allowance/);
  profiles.forEach(([id, name], i) => {
    const links = [...cards[i].matchAll(/<a class="[^"]*tutor-link" href="([^"]+)">([^<]+)<\/a>/g)];
    assert.equal(links.length, 1);
    assert.equal(links[0][1], 'https://portal.skunkworksacademy.com/?tutor=' + id);
    assert.equal(links[0][2], 'Chat with ' + name);
  });
});

test('the public GitHub export stays separate from the avatar directory', () => {
  assert.equal(data.schema, 'skunkworks-academy-public-members/v1');
  assert.equal(data.organization, 'skunkworks-academy');
  assert.equal(data.members.length, 10);
  assert.equal(new Set(data.members.map(member => member.login.toLowerCase())).size, 10);
  assert.doesNotMatch(page, /data-faculty-login|members\.json|avatars\.githubusercontent\.com|"@type":\s*"Person"/);
  for (const member of data.members) {
    assert.deepEqual(Object.keys(member).sort(), ['login', 'name', 'profile']);
    assert.equal(member.profile, 'https://github.com/' + member.login);
    assert.ok(!page.includes(member.name));
    assert.ok(!page.includes(member.profile));
    assert.ok(!page.includes('@' + member.login));
  }
});

test('faculty artefacts exclude private organisation metadata', () => {
  const published = page + '\n' + dataText;
  for (const field of ['tfa_enabled', 'tfa_level', 'is_public', 'saml_name_id', 'organization_roles_count']) {
    assert.ok(!published.includes(field), field + ' must not be published');
  }
  assert.doesNotMatch(published, /"role"\s*:/i);
});

test('structured data matches the visible faculty, anchors and images', () => {
  const match = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match);
  const graph = JSON.parse(match[1]);
  const collection = graph['@graph'].find(item => item['@type'] === 'CollectionPage');
  const {numberOfItems, itemListElement} = collection.mainEntity;
  assert.equal(numberOfItems, profiles.length);
  assert.equal(itemListElement.length, profiles.length);
  profiles.forEach(([id, name, speciality, src], i) => {
    const {position, item} = itemListElement[i];
    assert.equal(position, i + 1);
    assert.equal(item.name, name);
    assert.equal(item.description, speciality);
    assert.equal(item.url, collection.url + '#' + id);
    assert.equal(item.image, new URL(src, collection.url).href);
  });
});
