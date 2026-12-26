import { DatabaseSync } from 'node:sqlite';
import { isAbsolute } from 'node:path';
import { outlookSchedule } from './outlook-public-schedule.mjs';

// Use the existing persistent schedule volume. Call link only after staff authorisation.
export function openLinks(path) {
  if (!isAbsolute(path)) throw Error('Persistent schedule database required');
  const db = new DatabaseSync(path, {open:false});
  db.open();
  db.exec(`CREATE TABLE IF NOT EXISTS academy_outlook_links (
    calendar TEXT NOT NULL, session TEXT NOT NULL, events TEXT NOT NULL,
    actor TEXT NOT NULL, changed TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(calendar,session))`);
  return {
    link(calendar, session, ids, actor) {
      if (![calendar,session,actor].every(v=>typeof v==='string' && v.trim()) ||
          !Array.isArray(ids) || !ids.length || new Set(ids).size!==ids.length ||
          !ids.every(id=>typeof id==='string' && /^[a-zA-Z0-9_+=-]+$/.test(id)))
        throw Error('Invalid calendar assignment');
      db.prepare(`INSERT INTO academy_outlook_links(calendar,session,events,actor)
        VALUES(?,?,?,?) ON CONFLICT(calendar,session) DO UPDATE SET
        events=excluded.events, actor=excluded.actor, changed=CURRENT_TIMESTAMP`)
        .run(calendar,session,JSON.stringify(ids),actor);
    },
    async project(feed,calendar,token) {
      const rows=db.prepare('SELECT session,events FROM academy_outlook_links WHERE calendar=?').all(calendar);
      const links=new Map(rows.map(r=>[r.session,JSON.parse(r.events)]));
      return outlookSchedule(feed,links,calendar,token);
    },
    close(){db.close();}
  };
}
