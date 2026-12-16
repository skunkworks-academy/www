import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../../assets/academy-property-session.js', import.meta.url), 'utf8');
const epoch = Date.UTC(2026, 0, 1);
const origin = 'https://jobs.skunkworksacademy.com';
const signed = () => ({
  authenticated: true, subject: 'synthetic-subject', displayName: 'Synthetic learner',
  sessionExpiresAt: new Date(epoch + 3600000).toISOString(), csrfToken: 'synthetic-csrf',
});
const json = data => ({ ok: true, headers: { get: name => ({
  'content-type': 'application/json', 'cache-control': 'no-store, private',
})[name.toLowerCase()] ?? null }, json: async () => data });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const drain = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  let now = epoch, timerId = 0;
  const calls = [], intervals = [], states = [], storage = new Map();
  const document = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
    querySelector: selector => selector === 'meta[name="swa-identity-shell-session"][content="enabled"]' ? {} : null,
  });
  const window = Object.assign(new EventTarget(), {
    location: new URL(origin + '/workspace/?q=cloud&code=secret'),
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    setTimeout: () => ++timerId, clearTimeout: () => {}, setInterval: fn => intervals.push(fn),
    fetch: (url, options) => {
      const response = deferred();
      calls.push({ url, options, ...response });
      return response.promise;
    },
  });
  window.addEventListener('skunkworksacademy:account-change', () => states.push(window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT));
  class Clock extends Date { static now() { return now; } }
  vm.runInNewContext(source, { window, document, URL, URLSearchParams, Date: Clock,
    AbortController, Event }, { filename: 'academy-property-session.js' });
  return { account: () => window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT, states,
    refresh: () => window.SKUNKWORKS_ACADEMY_PROPERTY_SESSION.refresh(),
    advance: ms => { now += ms; },
    trigger: name => name === 'interval' ? intervals.forEach(fn => fn()) :
      (name === 'visibilitychange' ? document : window).dispatchEvent(new Event(name)),
    gets: () => calls.filter(c => c.url === origin + '/session'),
    posts: () => calls.filter(c => c.url === origin + '/auth/logout'),
  };
}
async function authenticated() {
  const f = fixture();
  assert.equal(f.gets().length, 1);
  f.gets()[0].resolve(json(signed()));
  await drain();
  assert.equal(f.account().authenticated, true);
  return f;
}
function assertAnonymous(f) {
  assert.equal(f.account().authenticated, false);
  assert.equal(f.account().status, 'anonymous');
  assert.equal(f.account().signOut, undefined);
}

for (const trigger of ['refresh', 'focus', 'pageshow', 'visibilitychange', 'interval']) {
  test(trigger + ' is suppressed during logout and a fresh GET follows 204', async () => {
    const f = await authenticated();
    const logout = f.account().signOut();
    f.advance(1001);
    if (trigger === 'refresh') void f.refresh(); else f.trigger(trigger);
    await drain();
    assert.equal(f.gets().length, 1);
    assert.equal(f.posts().length, 1);
    assert.equal(f.posts()[0].options.credentials, 'same-origin');
    assert.equal(f.posts()[0].options.redirect, 'error');
    assert.equal(f.posts()[0].options.headers['X-CSRF-Token'], 'synthetic-csrf');
    f.posts()[0].resolve({ status: 204 });
    await logout;
    assert.equal(f.gets().length, 2);
    f.gets()[1].resolve(json({authenticated:false}));
    await drain();
    assertAnonymous(f);
    assert.equal(f.states.slice(2).some(s => s.authenticated), false);
  });
}
for (const order of ['before POST', 'after POST while new GET pending', 'after fresh GET']) {
  test('stale pre-logout authenticated response ' + order + ' is ignored', async () => {
    const f = await authenticated();
    const old = f.refresh();
    const stale = f.gets()[1];
    const logout = f.account().signOut();
    if (order === 'before POST') { stale.resolve(json(signed())); await old; }
    assert.equal(f.account().status, 'checking');
    f.posts()[0].resolve({status:204});
    await logout;
    assert.equal(f.gets().length,3);
    if (order === 'after POST while new GET pending') {
      stale.resolve(json(signed())); await old;
      await f.refresh();
      assert.equal(f.gets().length,3);
    }
    f.gets()[2].resolve(json({authenticated:false})); await drain();
    if (order === 'after fresh GET') { stale.resolve(json(signed())); await old; }
    assertAnonymous(f);
    assert.equal(f.states.slice(2).some(s => s.authenticated), false);
  });
}
test('failed logout releases the guard and requires authoritative server revalidation', async () => {
  const f = await authenticated();
  const logout = f.account().signOut();
  f.posts()[0].resolve({status:403}); await logout;
  assert.equal(f.account().status,'unavailable');
  assert.equal(f.gets().length,2);
  f.gets()[1].resolve(json(signed())); await drain();
  assert.equal(f.account().authenticated,true);
});
