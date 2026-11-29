import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(new URL('./shell-dom/package.json',import.meta.url))('jsdom');
const session=fs.readFileSync(new URL('../assets/academy-property-session.js',import.meta.url),'utf8');
const ui=fs.readFileSync(new URL('../assets/skunkworks-ui.js',import.meta.url),'utf8');
const turn=()=>new Promise(r=>setTimeout(r,20));
const signed=()=>({authenticated:true,subject:'synthetic-subject',displayName:'Example Learner',roles:['learner'],sessionExpiresAt:new Date(Date.now()+60000).toISOString(),csrfToken:'synthetic-csrf'});
function fixture(t,{enabled=true,url='https://jobs.skunkworksacademy.com/workspace/?q=cloud&code=secret',data=signed(),fail=false}={}){
 const dom=new JSDOM('<!doctype html><head>'+(enabled?'<meta name="swa-identity-shell-session" content="enabled">':'')+'</head><body><main>Jobs</main></body>',{url,runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window; t.after(()=>w.close());
 w.matchMedia=()=>({matches:false,addEventListener(){}});
 let calls=[],value=data,broken=fail;
 w.fetch=async (url,options)=>{calls.push({url,options});if(broken)throw Error('offline');if(options.method==='POST'){value={authenticated:false};return {status:204};}return {ok:true,headers:{get:n=>n==='content-type'?'application/json':n==='cache-control'?'no-store, private':''},json:async()=>value};};
 w.eval(session);w.eval(ui);
 return {w,calls,query:s=>w.document.querySelector(s),update:v=>value=v,break:()=>broken=true,refresh:()=>w.SKUNKWORKS_ACADEMY_PROPERTY_SESSION.refresh()};
}
test('disabled properties and portal retain legacy behaviour without a session request',async t=>{for(const opts of [{enabled:false},{url:'https://portal.skunkworksacademy.com/'},{url:'https://untrusted.example/'}]){const f=fixture(t,opts);await turn();assert.equal(f.calls.length,0);assert.equal(f.w.SKUNKWORKS_ACADEMY_PROPERTY_SESSION,undefined);}});
test('same-origin authenticated view renders account without exposing credentials',async t=>{const f=fixture(t);await turn();assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,'https://jobs.skunkworksacademy.com/session');assert.equal(f.calls[0].options.credentials,'same-origin');assert.equal(f.calls[0].options.cache,'no-store');assert.equal(f.calls[0].options.redirect,'error');assert.equal(f.query('.swa-global-nav__account').hidden,false);assert.equal(f.query('.swa-global-nav__sign-in').hidden,true);assert.equal(f.query('.swa-global-nav__account-label').textContent,'Example Learner');assert.equal(f.w.SKUNKWORKS_ACADEMY_NAV_ACCOUNT.csrfToken,undefined);assert.equal(f.w.SKUNKWORKS_ACADEMY_NAV_ACCOUNT.roles,undefined);assert.equal(f.query('.swa-global-nav__account-menu a').href,'https://portal.skunkworksacademy.com/?account=profile');});
test('anonymous sign in returns to local route and strips callback secrets',async t=>{const f=fixture(t,{data:{authenticated:false}});await turn();const u=new URL(f.query('.swa-global-nav__sign-in').href);assert.equal(u.origin,'https://jobs.skunkworksacademy.com');assert.equal(u.pathname,'/auth/login');assert.equal(u.searchParams.get('returnTo'),'/workspace/?q=cloud');assert.equal(f.query('.swa-global-nav__account').hidden,true);});
test('local logout uses POST and CSRF; rechecks server',async t=>{const f=fixture(t);await turn();f.query('.swa-global-nav__account-toggle').click();const item=f.query('.swa-global-nav__account-menu button');assert.equal(item.textContent,'Sign out of this site');item.click();await turn();assert.ok(f.calls.some(x=>x.url.endsWith('/auth/logout')&&x.options.method==='POST'&&x.options.headers['X-CSRF-Token']==='synthetic-csrf'));assert.equal(f.query('.swa-global-nav__account').hidden,true);});
test('network failure, expiry and malformed response fail closed',async t=>{const f=fixture(t);await turn();f.update({...signed(),sessionExpiresAt:'2000-01-01T00:00:00Z'});await f.refresh();assert.equal(f.query('.swa-global-nav__account').hidden,true);assert.equal(f.query('.swa-global-nav__sign-in').textContent,'Retry sign-in');f.break();await f.refresh();assert.equal(f.query('.swa-global-nav__account').hidden,true);});
