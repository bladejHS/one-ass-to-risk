// Checking a planning (2026-12-02, the user: "un sistem să citească foarte bine planificarea și să verifice să nu
// existe erori. Dimachie Simone pe 6 decembrie figurează și de noapte și schimbul 1").
// The same person can be read twice from a photo (two rows, the name spelled a bit differently). Here the rows are
// grouped per person; a day where the rows disagree is a conflict the user settles once (S.rosterFix). Everything
// that shows colleagues uses merged() so nobody appears on two shifts the same day.
import { S, typeById } from './store.js';
import { canonical, samePeopleLoose } from './people.js';

/** Rows grouped per person: [{ name, rows: [rawName, ...] }]. */
export function people() {
  const groups = [];
  for (const raw of Object.keys(S.roster || {})) {
    const c = canonical(raw);
    const g = groups.find(x => samePeopleLoose(x.name, c) || x.rows.some(r => samePeopleLoose(r, raw)));
    if (g) { g.rows.push(raw); if (c.length < g.name.length && !S.team?.some(t => t.name === g.name)) g.name = c; } else groups.push({ name: c, rows: [raw] });
  }
  return groups;
}

/** One person per day: { name: { date: typeId } }, plus the conflicts found. */
export function merged() {
  const out = {}, conflicts = [];
  for (const g of people()) {
    const days = {}; const dates = new Set(g.rows.flatMap(r => Object.keys(S.roster[r] || {})));
    for (const d of dates) {
      const vals = [...new Set(g.rows.map(r => S.roster[r]?.[d]).filter(Boolean))];
      const fixed = S.rosterFix?.[g.name]?.[d];
      if (fixed !== undefined) { if (fixed) days[d] = fixed; continue; }
      if (vals.length > 1) {
        conflicts.push({ name: g.name, date: d, options: vals, rows: g.rows });
        // until settled: the row whose name is closest to the person (the exact spelling) wins
        const best = g.rows.find(r => r === g.name && S.roster[r]?.[d]) || g.rows.find(r => S.roster[r]?.[d]);
        days[d] = S.roster[best][d];
      } else if (vals.length) days[d] = vals[0];
    }
    out[g.name] = days;
  }
  return { roster: out, conflicts };
}

/** Everything worth a look after an import: conflicts, unknown codes, impossible sequences. */
export function issues() {
  const { roster, conflicts } = merged();
  const list = conflicts.map(c => ({ kind: 'conflict', ...c }));
  for (const [name, days] of Object.entries(roster)) {
    const dates = Object.keys(days).sort();
    for (let i = 1; i < dates.length; i++) {
      const a = typeById(days[dates[i - 1]]), b = typeById(days[dates[i]]);
      // a night shift (22–06) followed the next day by the morning shift (06–14) means no rest at all: a misread
      if (S.rosterFix?.[name]?.[dates[i]] !== undefined) continue;
      if (a?.end && b?.start && a.work && b.work && a.end === b.start && a.start > a.end && new Date(dates[i]) - new Date(dates[i - 1]) === 864e5)
        list.push({ kind: 'sequence', name, date: dates[i], options: [days[dates[i]]], note: `${a.code} urmat de ${b.code} fără pauză` });
    }
  }
  // days where the photo's totals (SCHIMB 1/2/3, LIBER) don't match what was read
  for (const k of S.readChecks?.bad || []) if (!S.readChecks.ok?.includes(k)) list.push({ kind: 'day', name: '', date: k, options: [] });
  return list;
}
export const dayOk = k => { if (!S.readChecks) return; (S.readChecks.ok ||= []).push(k); };
export const settle = (name, date, typeId) => { S.rosterFix ||= {}; (S.rosterFix[name] ||= {})[date] = typeId; };
