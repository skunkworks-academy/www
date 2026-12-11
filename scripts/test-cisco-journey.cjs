/* Run after installing playwright and axe-core; no form requests leave this test. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {createRequire} = require('node:module');
const qa = process.env.SKW_BROWSER_QA_ROOT ? createRequire(path.resolve(process.env.SKW_BROWSER_QA_ROOT,'package.json')) : require;
const {chromium} = qa('playwright');
const root = path.resolve(__dirname,'..');
const output = path.resolve(process.env.SKW_CISCO_TEST_OUTPUT || path.join(root,'test-results/cisco'));
const live = process.env.SKW_CISCO_LIVE_ORIGIN;
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server = http.createServer((req,res)=>{
  let file = path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if (!file.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory()) file=path.join(file,'index.html');
  if(!fs.existsSync(file)) {res.writeHead(404).end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  if(!live) await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base=live||`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({headless:true,...(process.env.SKW_CHROMIUM_PATH?{executablePath:process.env.SKW_CHROMIUM_PATH}:{})});
  const prepare=async context=>{
    await context.route(/https:\/\/formsubmit\.co\//,route=>route.fulfill({status:200,contentType:'text/html',body:'Request intercepted by test'}));
    if(!live) await context.route(/^https:\/\/(?:www\.)?skunkworksacademy\.com\//,async route=>{
      const u=new URL(route.request().url());
      const response=await context.request.get(base+u.pathname+u.search);await route.fulfill({response});
    });
  };
  try {
    const data=JSON.parse(fs.readFileSync(path.join(root,'data/cisco-courses.json'),'utf8'));
    for(const width of [390,1440]) for(const theme of ['light','dark']) {
      const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme});await prepare(context);
      const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
      for(const route of ['/cisco/','/cisco/networking-basics/','/enrol/cisco/','/enrol/cisco/thank-you/']) {
        const response=await page.goto(base+route,{waitUntil:'networkidle'});assert.equal(response.status(),200);
        await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${route} overflow`);
        await page.addScriptTag({path:qa.resolve('axe-core/axe.min.js')});
        const violations=await page.evaluate(async()=> (await axe.run('main',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})));
        assert.deepEqual(violations,[],`${route} ${width} ${theme}`);
        await page.screenshot({path:path.join(output,`${route.replace(/\W+/g,'-')}-${width}-${theme}.png`),fullPage:true});
      }
      assert.deepEqual(errors,[]);await context.unrouteAll({behavior:'wait'});await context.close();
    }
    const context=await browser.newContext();await prepare(context);const page=await context.newPage();
    await page.goto(base+'/cisco/?subject=Programming&q=python#catalogue');
    await page.waitForFunction(()=>document.querySelector('#cisco-catalogue-summary').textContent.includes('matching'));
    assert.equal(await page.locator('.cisco-course-card:visible').count(),2);
    await page.locator('#cisco-course-search').fill('no-such-course');assert.equal(await page.locator('#cisco-catalogue-empty').isVisible(),true);
    await page.getByRole('button',{name:'Clear filters'}).click();assert.equal(await page.locator('.cisco-course-card:visible').count(),18);
    await page.locator('#cisco-catalogue-more').click();assert.equal(await page.locator('.cisco-course-card:visible').count(),36);
    await page.locator('#cisco-course-search').fill('Python Essentials 1');await page.reload();
    await page.waitForFunction(()=>document.querySelector('#cisco-course-search').value==='Python Essentials 1');
    await page.getByRole('link',{name:'Request Python Essentials 1 enrolment',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#courseId').value==='python-essentials-1');
    assert.equal(await page.locator('#course').inputValue(),'Python Essentials 1');
    await page.locator('#courseSearch').fill('network');assert.equal(await page.locator('#course').inputValue(),'Python Essentials 1');
    await page.locator('#name').fill('Automated test');await page.locator('#email').fill('test@example.invalid');await page.locator('#account').selectOption({label:'No'});await page.locator('#ack').check();
    const request=page.waitForRequest(r=>r.url().startsWith('https://formsubmit.co/')&&r.method()==='POST');
    await page.getByRole('button',{name:'Submit Cisco enrolment request'}).click();
    const post=new URLSearchParams((await request).postData());assert.equal(post.get('Course ID'),'python-essentials-1');assert.equal(post.get('Existing Cisco Account'),'No');assert.equal(post.get('_next'),'https://www.skunkworksacademy.com/enrol/cisco/thank-you/');
    await page.goto(base+'/enrol/cisco/?course=%3Cscript%3E');assert.equal(await page.locator('#course').inputValue(),'');assert.match(await page.locator('#courseHelp').textContent(),/not recognised/);
    await page.locator('#course').selectOption({label:'Networking Basics'});assert.match(await page.locator('#courseHelp').textContent(),/^Selected: Networking Basics\./);
    await page.locator('#course').selectOption({label:'Python Essentials 1'});assert.match(await page.locator('#courseHelp').textContent(),/^Selected: Python Essentials 1\./);assert.equal(await page.locator('#courseId').inputValue(),'python-essentials-1');
    await context.unrouteAll({behavior:'wait'});await context.close();
    const plain=await browser.newContext({javaScriptEnabled:false});await prepare(plain);const nojs=await plain.newPage();
    await nojs.goto(base+'/cisco/');assert.equal(await nojs.locator('.cisco-course-card:visible').count(),data.courses.length);
    for(const c of data.courses.filter(c=>c.summary)) {const res=await nojs.goto(base+`/cisco/${c.id}/`);assert.equal(res.status(),200);assert.equal(await nojs.locator('h1').textContent(),c.title);}
    await nojs.goto(base+'/enrol/cisco/');assert.equal(await nojs.locator('#course option[data-course-id]').count(),data.courses.length);
    await plain.unrouteAll({behavior:'wait'});await plain.close();console.log('Cisco browser checks passed: responsive light/dark, accessibility, filtering, URL reload, prefill, no-account POST (intercepted), invalid ID and no-JavaScript routes.');
  } finally {for(const context of browser.contexts()) await context.unrouteAll({behavior:'ignoreErrors'});await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exit(1);});
