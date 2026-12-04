import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const { courses } = JSON.parse(fs.readFileSync(path.join(root, 'data/cisco-courses.json'), 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
// The shared brand enforcer adjusts indentation between tags. Preserve strict
// content checks while allowing that insignificant HTML formatting to settle.
const comparable = (p, text) => p.endsWith('.html') ? text.replace(/>\s+</g, '><').trim() : text;
const write = (p, text) => {
  text = text.replace(/[ \t]+$/gm, '');
  const dest = path.join(root, p);
  if (check) {
    if (!fs.existsSync(dest) || comparable(p,read(p)) !== comparable(p,text)) throw new Error(`Stale generated Cisco content: ${p}. Run npm run cisco:generate.`);
  } else { fs.mkdirSync(path.dirname(dest), {recursive:true}); fs.writeFileSync(dest, text); }
};
const block = (html, name, content) => html.replace(new RegExp(`<!-- cisco:${name}:start -->[\\s\\S]*?<!-- cisco:${name}:end -->`), `<!-- cisco:${name}:start -->\n${content}\n<!-- cisco:${name}:end -->`);
const enrol = c => `/enrol/cisco/?course=${encodeURIComponent(c.id)}`;
const subjects = [...new Set(courses.map(c => c.subject))].sort();
let hub = read('cisco/index.html');
hub = block(hub, 'subjects', '<option value="">All subject areas</option>\n' + subjects.map(s=>`<option>${esc(s)}</option>`).join('\n'));
hub = block(hub, 'cards', courses.map(c => `<article class="cisco-course-card" data-sk-component="card" data-course-id="${c.id}" data-subject="${esc(c.subject)}">
  <h3 class="cisco-course-card__title">${esc(c.title)}</h3>
  <div class="cisco-course-card__metadata"><span class="cisco-course-card__subject">${esc(c.subject)}</span>${c.beta ? '<span class="cisco-course-card__beta">Beta · confirm availability</span>' : ''}</div>
  <p>${c.summary ? esc(c.summary) : 'Ask the Academy team about the current course version, language and study options.'}</p>
  ${c.hours ? `<p class="cisco-course-card__facts">${c.hours} hours estimated · ${esc(c.level)}<br>${esc(c.delivery)}</p>` : ''}
  <div class="cisco-card-actions">${c.summary ? `<a href="/cisco/${c.id}/" aria-label="View ${esc(c.title)} course details">View course details →</a>` : ''}<a href="${enrol(c)}" aria-label="Request ${esc(c.title)} enrolment">Request enrolment →</a></div>
</article>`).join('\n'));
write('cisco/index.html', hub);
write('enrol/cisco/index.html', block(read('enrol/cisco/index.html'), 'options', '<option value="">Select a course</option>\n'+subjects.map(s=>`<optgroup label="${esc(s)}">${courses.filter(c=>c.subject===s).map(c=>`<option data-course-id="${c.id}" value="${esc(c.title)}">${esc(c.title)}</option>`).join('')}</optgroup>`).join('\n')));
function head(title, description, route, index = true, structuredData = '') {
  let h = hub.slice(0, hub.indexOf('</head>'));
  return h.replace(/<title>.*?<\/title>/, `<title>${esc(title)} | Skunkworks Academy</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}">`)
    .replace(/<meta name="robots"[^>]*>/, `<meta name="robots" content="${index ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' : 'noindex, follow'}">`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="https://www.skunkworksacademy.com${route}">`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
    .replace(/<script defer src="catalogue.js"><\/script>/, '')
    .replace(/href="cisco.css"/, 'href="/cisco/cisco.css"')
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)} | Skunkworks Academy">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(description)}">`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="https://www.skunkworksacademy.com${route}">`)
    // Brand enforcement keeps these two shared assets at the end of the head.
    .replace(/(<link\b[^>]*data-skunkworks-brand-theme="canonical"[^>]*>)/, `${structuredData}\n$1`);
}
const start = '<body data-ad-inventory="ineligible" class="swa-learn-page" data-swa-section="learn"><a class="cisco-skip-link" href="#cisco-main">Skip to Cisco learning content</a><main id="cisco-main" class="cisco-page cisco-detail">';
const end = '<p class="cisco-trademark cisco-shell">Cisco and Cisco Networking Academy are trademarks of Cisco Systems, Inc.</p></main></body></html>\n';
const list = a => `<ul>${a.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`;
for (const c of courses.filter(c=>c.summary)) {
  const route = `/cisco/${c.id}/`;
  const json = JSON.stringify({'@context':'https://schema.org','@graph':[
    {'@type':'Course',name:c.title,description:c.summary,url:`https://www.skunkworksacademy.com${route}`,educationalLevel:c.level,timeRequired:`PT${c.hours}H`,provider:{'@type':'Organization',name:'Cisco Networking Academy',url:'https://www.netacad.com/'}},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Cisco courses',item:'https://www.skunkworksacademy.com/cisco/'},{'@type':'ListItem',position:2,name:c.title,item:`https://www.skunkworksacademy.com${route}`}]}]}).replace(/</g,'\\u003c');
  const related = c.next.map(id=>courses.find(n=>n.id===id));
  if (related.some(n=>!n)) throw new Error(`Unknown next course for ${c.id}`);
  write(`cisco/${c.id}/index.html`, `${head(c.title,c.summary,route,true,`<script type="application/ld+json">${json}</script>`)}\n</head>\n${start}
<section class="cisco-hero"><div class="cisco-shell">
  <nav aria-label="Breadcrumb"><a href="/cisco/#catalogue">Cisco courses</a> / <span>${esc(c.title)}</span></nav>
  <p class="cisco-eyebrow">${esc(c.subject)} · Cisco Networking Academy</p><h1>${esc(c.title)}</h1><p class="cisco-lead">${esc(c.summary)}</p>
  <dl class="cisco-facts"><div><dt>Estimated study time</dt><dd>${c.hours} hours</dd></div><div><dt>Level</dt><dd>${esc(c.level)}</dd></div><div><dt>Cisco course format</dt><dd>${esc(c.delivery)}</dd></div></dl>
  <div class="cisco-actions"><a class="cisco-button cisco-button--primary" data-sk-component="button" data-variant="primary" href="${enrol(c)}">Request enrolment</a><a class="cisco-button cisco-button--secondary" data-sk-component="button" data-variant="secondary" href="${esc(c.source)}" target="_blank" rel="noopener noreferrer">View official Cisco course ↗</a></div>
  <p class="cisco-detail-note">This is an enquiry, not an immediate class booking. We confirm dates, fees, language, version and included support before enrolment.</p>
</div></section>
<div class="cisco-shell cisco-detail-grid cisco-section">
  <div><section><h2>Is this course for you?</h2><p>${esc(c.audience)}</p><h3>Before you start</h3><p>${esc(c.prerequisites)}</p></section>
  <section><h2>What you will learn</h2>${list(c.outcomes)}</section>
  <section><h2>Topics and practical work</h2>${list(c.topics)}<p>${esc(c.practice)}</p><p>The estimated duration is study time, not a guaranteed class schedule. Allow additional time for practice and review.</p></section>
  <section><h2>Course completion and certification</h2><p>${esc(c.credential || 'Course completion recognitions depend on Cisco’s requirements for the course version you join. A course badge or completion certificate is not a professional certification.')}</p><p>Ask the Academy team which assessments, completion recognition and any separate exam costs apply to your chosen class.</p></section></div>
  <aside><section class="cisco-detail-panel" data-sk-component="card"><h2>Plan your learning</h2><ol><li>Send a course request using your contact email.</li><li>Confirm the delivery option, prerequisites, fees and available dates with our team.</li><li>Follow the confirmed account and class invitation steps.</li></ol><p>You can request help even if you do not have a Cisco account yet.</p><a href="${enrol(c)}">Request ${esc(c.title)} →</a></section>
  <section><h2>Explore your next step</h2><ul>${related.map(n=>`<li><a href="${n.summary ? `/cisco/${n.id}/` : enrol(n)}">${esc(n.title)}${n.summary ? '' : ' — enquire'}</a></li>`).join('')}</ul><p>Choose a sequence with your instructor based on your goals and readiness.</p></section></aside>
</div>
<section class="cisco-shell cisco-source"><h2>Course information sources</h2><p>Reviewed <time datetime="${c.reviewedOn}">4 December 2026</time> against <a href="${esc(c.source)}" target="_blank" rel="noopener noreferrer">Cisco’s official course listing</a>${c.supportingSource ? ` and <a href="${esc(c.supportingSource)}" target="_blank" rel="noopener noreferrer">Cisco’s published course catalogue</a>` : ''}. ${esc(c.sourceNote || 'Cisco may update content and delivery options; confirm your class details before enrolment.')}</p></section>
${end}`);
}
write('enrol/cisco/thank-you/index.html', `${head('Your Cisco enrolment request: next steps','What happens after requesting a Cisco Networking Academy class through Skunkworks Academy.','/enrol/cisco/thank-you/',false)}</head>\n${start}<section class="cisco-hero"><div class="cisco-shell"><p class="cisco-eyebrow">Cisco learning</p><h1>Your next steps</h1><p class="cisco-lead">After submitting the request form, look out for a reply from our training team.</p><p>We will review course availability, delivery options and account setup with you. A request does not confirm class placement, payment or course access.</p><p>If you reached this page without submitting the form, your request has not been sent. If you are unsure whether submission succeeded, contact <a href="mailto:training@skunkworksacademy.com">training@skunkworksacademy.com</a>.</p><div class="cisco-actions"><a class="cisco-button cisco-button--primary" data-sk-component="button" data-variant="primary" href="/cisco/#catalogue">Browse Cisco courses</a><a href="/enrol/cisco/">Return to the request form</a></div></div></section>${end}`);
console.log(`Cisco ${check ? 'checked' : 'generated'}: ${courses.length} cards and options; ${courses.filter(c=>c.summary).length} detailed courses.`);
