// Server only. Bindings come from staff-approved storage, never a public request.
// Each binding maps one public session to its ordered Outlook event IDs.
export async function outlookSchedule(feed, bindings, calendarId, token) {
  if (feed?.schema !== 'academy-public-schedule/v1' || !Array.isArray(feed.sessions) ||
      !(bindings instanceof Map) || !calendarId || !token) throw Error('Schedule configuration unavailable');
  const sessions = [];
  for (const session of feed.sessions) {
    if (!bindings.has(session.id) || session.status === 'cancelled') {
      sessions.push(session);
      continue;
    }
    const ids = bindings.get(session.id);
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length)
      throw Error('Invalid Outlook binding');
    const slots = [];
    let cancelled = false;
    for (const id of ids) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_+=-]+$/.test(id)) throw Error('Invalid event ID');
      const url = new URL('https://graph.microsoft.com/v1.0/me/calendars/' +
        encodeURIComponent(calendarId) + '/events/' + encodeURIComponent(id));
      url.searchParams.set('$select','start,end,isCancelled,sensitivity,isAllDay,type,categories');
      const response = await fetch(url, {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+token,Prefer:'outlook.timezone="UTC"'}});
      if (response.status === 404) break;
      if (!response.ok) throw Error('Outlook schedule unavailable');
      const event = await response.json();
      if (event.sensitivity !== 'normal' || event.type !== 'singleInstance' ||
          event.isAllDay !== false || !Array.isArray(event.categories) ||
          !event.categories.includes('Academy Public')) break;
      if (event.isCancelled === true) { cancelled = true; break; }
      if (event.isCancelled !== false) break;
      const dates = [event.start,event.end].map(value =>
        value?.timeZone === 'UTC' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value.dateTime)
          ? Date.parse(value.dateTime+'Z') : NaN);
      if (!(dates[1] > dates[0])) throw Error('Invalid Outlook dates');
      slots.push({start:new Date(dates[0]).toISOString(),end:new Date(dates[1]).toISOString()});
    }
    if (cancelled) sessions.push({...session,status:'cancelled'});
    else if (slots.length === ids.length) sessions.push({...session,slots:slots.sort((a,b)=>a.start.localeCompare(b.start))});
  }
  return {schema:feed.schema,sessions};
}
