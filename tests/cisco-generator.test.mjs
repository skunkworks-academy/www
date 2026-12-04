import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('..',import.meta.url));
test('generated Cisco pages tolerate canonical brand formatting but reject stale content',()=>{
  const fixture=mkdtempSync(join(tmpdir(),'cisco-generator-'));
  const courses=JSON.parse(readFileSync(join(root,'data/cisco-courses.json'),'utf8')).courses;
  const pages=['cisco/index.html','enrol/cisco/index.html','enrol/cisco/thank-you/index.html',...courses.filter(c=>c.summary).map(c=>`cisco/${c.id}/index.html`)];
  try {
    for(const p of ['scripts/build-cisco-catalogue.mjs','data/cisco-courses.json',...pages]) {
      mkdirSync(dirname(join(fixture,p)),{recursive:true});copyFileSync(join(root,p),join(fixture,p));
    }
    for(const p of pages) {
      let html=readFileSync(join(fixture,p),'utf8');
      // Move two known, trusted fixture elements. This is a layout simulation,
      // not a sanitizer for arbitrary HTML or user input.
      const matches=[...html.matchAll(/<link\b[^>]*data-skunkworks-brand-theme="canonical"[^>]*>|<script\b[^>]*data-skunkworks-page-contract="runtime"[^>]*><\/script>/g)];
      const tags=matches.map(match=>match[0]);
      assert.equal(tags.length,2);
      for(const match of matches.reverse()) html=html.slice(0,match.index)+html.slice(match.index+match[0].length);
      html=html.replace('</head>', '\n    '+tags.join('\n    ')+'\n</head>');
      writeFileSync(join(fixture,p),html);
    }
    const run=()=>execFileSync(process.execPath,[join(fixture,'scripts/build-cisco-catalogue.mjs'),'--check'],{stdio:'pipe'});
    assert.doesNotThrow(run);
    const target=join(fixture,'cisco/networking-basics/index.html');
    writeFileSync(target,readFileSync(target,'utf8').replace('22 hours','999 hours'));
    assert.throws(run,/Stale generated Cisco content/);
  } finally {
    assert.equal(dirname(fixture),tmpdir(),'Cleanup must stay inside the temporary directory');
    rmSync(fixture,{recursive:true,force:true});
  }
});
