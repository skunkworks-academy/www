import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('homepage hero preserves current learning routes and editorial commitments',()=>{
  const hero=html.match(/<section class="academy-home-hero"[\s\S]*?<\/section>/)?.[0];
  assert.ok(hero,'Refreshed hero exists');
  assert.equal((html.match(/<h1\b/gi)||[]).length,1);
  assert.ok(hero.includes('aria-labelledby="academy-home-heading"'));
  assert.ok(hero.includes('id="academy-home-heading"'));
  for(const href of ['/learning-paths/','/courses','/schedule/','/guides/ai-enabled-learning-path.html']){
    assert.ok(hero.includes('href="'+href+'"'),'Missing established learning route: '+href);
  }
  for(const text of ['Written and reviewed by named technology practitioners.','Designed around deployable steps, controls and evidence.','Published with review dates, scope and source transparency.','Advertising is excluded from login, checkout, forms and lab consoles.']){
    assert.ok(hero.includes(text),'Lost editorial commitment: '+text);
  }
  assert.ok(hero.includes('<summary>Editorial quality commitments</summary>'));
  assert.ok(html.includes('/assets/partners/the-linux-foundation-education.png'));
});
