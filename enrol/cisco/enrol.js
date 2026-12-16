(() => {
  'use strict';
  const select = document.getElementById('course');
  const search = document.getElementById('courseSearch');
  const id = document.getElementById('courseId');
  const help = document.getElementById('courseHelp');
  if (!select || !search || !id || !help) return;
  const groups = [...select.querySelectorAll('optgroup')].map(g => ({label:g.label,options:[...g.querySelectorAll('option')].map(o=>o.cloneNode(true))}));
  const all = groups.flatMap(g=>g.options);
  const requested = new URL(location.href).searchParams.get('course');
  const match = all.find(o=>o.dataset.courseId === requested);
  function sync() { id.value = select.selectedOptions[0]?.dataset.courseId || ''; }
  if (match) { select.value = match.value; help.textContent = `Selected: ${match.textContent}. Availability, fees, language and version are confirmed by the training team.`; }
  else if (requested) help.textContent = 'That course link was not recognised. Please choose a course from the catalogue.';
  sync();
  select.addEventListener('change', () => {
    sync();
    help.textContent = select.value
      ? `Selected: ${select.selectedOptions[0].textContent}. Availability, fees, language and version are confirmed by the training team.`
      : 'Choose a course from the catalogue. Availability, fees, language and version are confirmed by the training team.';
  });
  search.hidden = false;
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase(); const selected = select.value;
    const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = 'Select a course';
    select.replaceChildren(placeholder); let count = 0;
    for (const group of groups) {
      const options = group.options.filter(o => o.value === selected || `${o.textContent} ${group.label}`.toLowerCase().includes(q));
      if (!options.length) continue;
      const el = document.createElement('optgroup'); el.label = group.label;
      el.append(...options.map(o=>o.cloneNode(true))); select.append(el); count += options.length;
    }
    select.value = selected; sync();
    help.textContent = `${count} courses shown${selected ? '; your selected course is retained' : ''}. Clear the search to see all courses.`;
  });
})();
