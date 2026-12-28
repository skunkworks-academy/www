const relay='https://skunkworks-academy-public-catalogue.burnt-exe.chatgpt.site';
export const vendors=new Set(['checkpoint','cisco','comptia','ibm','microsoft','palo-alto','red-hat','sap','vmware']);
const resources=new Set(['catalogue','tracks','certifications']);
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validate(payload,vendor){
 if(!payload||!vendors.has(vendor)||payload.status!=='live'||payload.source!=='Dataverse'||payload.vendor!==vendor||!Array.isArray(payload.records)||payload.records.length>10000||!Number.isFinite(Date.parse(payload.retrievedAt)))throw Error('unavailable');
 const seen=new Set();
 for(const row of payload.records){
  if(!row||typeof row.id!=='string'||!guid.test(row.id)||seen.has(row.id.toLowerCase())||typeof row.title!=='string'||!row.title.trim())throw Error('invalid record');
  seen.add(row.id.toLowerCase());
  for(const key of ['code','description','level','technology','type'])if(row[key]!=null&&typeof row[key]!=='string')throw Error('invalid field');
 }
 return payload.records;
}
function element(tag,txt,className){const node=document.createElement(tag);if(txt!=null)node.textContent=txt;if(className)node.className=className;return node}
function init(root){
 const vendor=root.dataset.academyLiveCatalogue;
 if(!vendors.has(vendor))return;
 const type=root.querySelector('[data-alc-resource]'),search=root.querySelector('[data-alc-search]'),retry=root.querySelector('[data-alc-retry]'),status=root.querySelector('[data-alc-status]'),grid=root.querySelector('[data-alc-records]');
 let abort,seq=0,rows=[],retrieved='',live=false;
 function render(){
  if(!live)return;
  const q=search.value.trim().toLowerCase();
  const matching=rows.filter(x=>!q||[x.title,x.code,x.description,x.level,x.technology,x.type].some(v=>typeof v==='string'&&v.toLowerCase().includes(q)));
  grid.replaceChildren();
  for(const row of matching){
   const card=element('article',null,'alc-card');
   card.append(element('h3',row.title));
   if(row.code)card.append(element('p',row.code,'alc-code'));
   const meta=[row.level,row.technology,row.type].filter(Boolean).join(' · ');
   if(meta)card.append(element('p',meta,'alc-meta'));
   if(row.description)card.append(element('p',row.description));
   grid.append(card);
  }
  status.textContent=rows.length===0?'No published records are currently available in Dataverse.':matching.length===0?'No matching published records.':matching.length+' published record'+(matching.length===1?'':'s')+' · Dataverse · '+new Date(retrieved).toLocaleString();
 }
 async function load(){
  if(!resources.has(type.value))return;
  abort?.abort();abort=new AbortController();const controller=abort;const tick=++seq;
  const timer=setTimeout(()=>controller.abort(),30000);
  live=false;rows=[];grid.replaceChildren();grid.setAttribute('aria-busy','true');
  search.disabled=true;status.textContent='Retrieving published records from Dataverse…';
  try{
   const url=new URL('/api/v1/'+type.value,relay);url.searchParams.set('vendor',vendor);
   const response=await fetch(url,{method:'GET',credentials:'omit',cache:'no-store',signal:controller.signal,headers:{accept:'application/json'}});
   if(!response.ok)throw Error('unavailable');
   const payload=await response.json(),validated=validate(payload,vendor);
   if(tick!==seq)return;
   rows=validated;retrieved=payload.retrievedAt;live=true;search.disabled=false;render();
  }catch{if(tick===seq){grid.replaceChildren();status.textContent='Live Dataverse catalogue unavailable. No records are displayed.';}}
  finally{clearTimeout(timer);if(tick===seq)grid.setAttribute('aria-busy','false')}
 }
 type.addEventListener('change',load);retry.addEventListener('click',load);search.addEventListener('input',render);load();
}
if(typeof document!=='undefined')document.querySelectorAll('[data-academy-live-catalogue]').forEach(init);
