/* Progressive enhancement: the generated catalogue remains usable without JavaScript. */
(() => {
  'use strict';
  const search = document.getElementById('cisco-course-search');
  const subject = document.getElementById('cisco-subject-filter');
  const summary = document.getElementById('cisco-catalogue-summary');
  const more = document.getElementById('cisco-catalogue-more');
  const empty = document.getElementById('cisco-catalogue-empty');
  if (!search || !subject || !summary || !more || !empty) return;
  const form = search.closest('form');
  const cards = [...document.querySelectorAll('[data-course-id]')];
  const batch = 18;
  let limit = batch;
  const matches = c => (!subject.value || c.dataset.subject === subject.value) && `${c.querySelector('h3').textContent} ${c.dataset.subject}`.toLowerCase().includes(search.value.trim().toLowerCase());
  function render(sync = false) {
    const filtered = cards.filter(matches);
    const visible = new Set(filtered.slice(0, limit));
    cards.forEach(c => { c.hidden = !visible.has(c); });
    summary.textContent = `Showing ${visible.size} of ${filtered.length} matching courses (${cards.length} in the catalogue).`;
    more.hidden = visible.size >= filtered.length;
    empty.hidden = filtered.length !== 0;
    if (sync) {
      const url = new URL(location.href);
      for (const [key,value] of [['q',search.value.trim()],['subject',subject.value]]) {
        if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
      }
      history.replaceState(null,'',url);
    }
  }
  function restore() {
    const params = new URL(location.href).searchParams;
    search.value = params.get('q') || '';
    subject.value = params.get('subject') || '';
    if (subject.selectedIndex < 0) subject.value = '';
    limit = batch; render();
  }
  form.hidden = false;
  form.addEventListener('submit', e => { e.preventDefault(); limit = batch; render(true); });
  search.addEventListener('input', () => { limit = batch; render(true); });
  subject.addEventListener('change', () => { limit = batch; render(true); });
  form.addEventListener('reset', e => { e.preventDefault(); search.value = ''; subject.value = ''; limit = batch; render(true); search.focus(); });
  more.addEventListener('click', () => {
    const next = cards.filter(matches)[limit];
    limit += batch; render(); next?.querySelector('a')?.focus();
  });
  window.addEventListener('popstate', restore);
  restore();
})();
