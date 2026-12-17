import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const page=readFileSync(new URL('../faculty/index.html',import.meta.url),'utf8');
const dataText=readFileSync(new URL('../faculty/members.json',import.meta.url),'utf8');
const data=JSON.parse(dataText);

test('faculty page publishes the sanitized GitHub member roster',()=>{
  assert.equal(data.schema,'skunkworks-academy-public-members/v1');
  assert.equal(data.organization,'skunkworks-academy');
  assert.equal(data.members.length,10);
  assert.equal(new Set(data.members.map(member=>member.login.toLowerCase())).size,10);
  assert.equal((page.match(/data-faculty-login=/g)||[]).length,10);
  for(const member of data.members){
    assert.deepEqual(Object.keys(member).sort(),['login','name','profile']);
    assert.equal(member.profile,'https://github.com/'+member.login);
    const escapedLogin=member.login.replace(/[-/\\^$*+?.()|[\]{}]/g,'\\$&');
    assert.match(page,new RegExp('data-faculty-login="'+escapedLogin+'"','i'));
    assert.ok(page.includes(member.name));
    assert.ok(page.includes(member.profile));
  }
});

test('faculty artifacts exclude private organization metadata',()=>{
  const published=page+'\n'+dataText;
  for(const field of ['tfa_enabled','tfa_level','is_public','saml_name_id','organization_roles_count']){
    assert.equal(published.includes(field),false,field+' must not be published');
  }
  assert.equal(/"role"\s*:/i.test(published),false);
});

test('Skunky leads the directory with the Academy avatar and enquiry link',()=>{
  const cards=[...page.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(match=>match[0]);
  assert.equal(cards.length,data.members.length+1);
  const [first]=cards;
  assert.match(first,/id="skunky"/);
  assert.match(first,/<h3[^>]*>Skunky<\/h3>/);
  assert.match(first,/Learning companion/);
  assert.match(first,/<img src="\/assets\/contact-skunkie\.webp" alt="[^"]+"/);
  assert.match(first,/<a href="\/contact\.html">Talk to Skunky/);
  assert.doesNotMatch(first,/data-faculty-login|github\.com/);
});

test('structured data puts Skunky before the public GitHub roster',()=>{
  const match=page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match);
  const graph=JSON.parse(match[1]);
  const collection=graph['@graph'].find(item=>item['@type']==='CollectionPage');
  const {numberOfItems,itemListElement}=collection.mainEntity;
  assert.equal(numberOfItems,data.members.length+1);
  assert.equal(itemListElement.length,numberOfItems);
  const [skunky,...members]=itemListElement;
  assert.equal(skunky.item.name,'Skunky');
  assert.equal(skunky.item.url,collection.url+'#skunky');
  assert.equal(skunky.item.image,'https://www.skunkworksacademy.com/assets/contact-skunkie.webp');
  assert.deepEqual(members.map(entry=>entry.item.url),data.members.map(member=>member.profile));
  itemListElement.forEach((entry,index)=>assert.equal(entry.position,index+1));
});
