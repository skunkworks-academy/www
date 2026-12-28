import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const relay='https://skunkworks-academy-public-catalogue.burnt-exe.chatgpt.site/**';
async function ready(page){
 await page.route(relay,route=>route.abort());
 await page.goto('/ibm/');
 await expect(page.locator('[data-alc-status]')).toContainText('unavailable');
 await expect(page.locator('.alc-card')).toHaveCount(0);
}
test('Dataverse catalogue fails closed and all three resource types can retry',async({page})=>{
 await ready(page);
 const status=page.locator('[data-alc-status]');
 for(const resource of ['catalogue','tracks','certifications']){
  const request=page.waitForRequest(r=>r.url().includes('/api/v1/'+resource+'?vendor=ibm'));
  if(resource==='catalogue')await page.locator('[data-alc-retry]').click();
  else await page.locator('[data-alc-resource]').selectOption(resource);
  await request;
  await expect(status).toContainText('unavailable');
  await expect(page.locator('.alc-card')).toHaveCount(0);
  await expect(page.locator('[data-alc-search]')).toBeDisabled();
 }
 await page.reload();await expect(status).toContainText('unavailable');await expect(page.locator('.alc-card')).toHaveCount(0);
});
test('existing editorial and team enquiry links remain accessible',async({page})=>{
 await ready(page);
 await expect(page.getByRole('link',{name:'Course catalogue',exact:true})).toHaveAttribute('href','#ibm-catalogue');
 await expect(page.locator('#ibm-team-enquiry')).toHaveAttribute('href',/\/course-registration\//);
 await expect(page.locator('#ibm-shortlist-toggle')).toHaveCount(0);
});
for(const width of [320,390,768,1440])for(const theme of ['light','dark'])test(`${width}px ${theme}: layout and accessibility`,async({page})=>{
 await page.setViewportSize({width,height:1000});await page.emulateMedia({colorScheme:theme});await ready(page);
 await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.dataset.swaTheme=t;},theme);
 await page.waitForTimeout(600);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
 await expect(page.locator('.swa-global-nav')).toHaveCount(1);await expect(page.locator('.swa-global-footer')).toHaveCount(1);
 const audit=await new AxeBuilder({page}).include('#ibm-learning').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
 expect(audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 await page.screenshot({path:`test-results/ibm-${width}-${theme}.png`,fullPage:width===390});
});
