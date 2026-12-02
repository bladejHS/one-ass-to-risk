// Who is who among colleagues (2026-12-02, the user: "când încarc următoarea planificare să nu se adauge colegi noi;
// aplicația să deducă cine este acel coleg după ce îi corectez eu numele"). A name read from a planning is matched to
// a colleague I already have: by the corrections I made (aliases), by the same words in another order or without the
// grade, or by a near spelling (a letter or two misread in a photo).
import { S, save } from './store.js';
import { nameScore } from './parse.js';

const RANKS = new Set(['ag', 'agt', 'agent', 'sef', 'princ', 'pr', 'ppal', 'principal', 'as', 'asp', 'aspirant', 'insp', 'inspector', 'sinsp', 'subinsp', 'subinspector', 'sub', 'ins', 'cms', 'comisar', 'chestor', 'cpt', 'lt', 'slt', 'mr', 'pol', 'politie', 'nr', 'crt']);
export const personKey = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(w => w.length > 1 && !RANKS.has(w)).sort().join(' ');
/** Equal names, or one name's words all inside the other's ("Fulea" ~ "Fulea Ion"). */
export const samePerson = (a, b) => { if (!a || !b) return false; if (a === b) return true; const A = a.split(' '), B = b.split(' '); const [x, y] = A.length <= B.length ? [A, B] : [B, A]; return x.some(w => w.length >= 3) && x.every(w => y.includes(w)); };

const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
/** Near spelling: every word of the shorter name has a partner word at most 1 letter off (2 for long words). */
export const nearPerson = (a, b) => { const A = a.split(' '), B = b.split(' '); const [x, y] = A.length <= B.length ? [A, B] : [B, A];
  const close = (w, v) => v === w || (w.length >= 4 && v.length >= 4 && lev(w, v) <= (Math.max(w.length, v.length) >= 8 ? 2 : 1))
    // a short form of the first name: Gabi ~ Gabriel, Cos ~ Cosmin
    || (Math.min(w.length, v.length) >= 3 && (v.startsWith(w) || w.startsWith(v)));
  // the family name must match closely; first names may be short forms
  return x.some(w => w.length >= 4) && x.every(w => y.some(v => close(w, v))); };

/** The colleague I already have for a name read from a planning, or null. */
export function knownAs(raw) {
  const k = personKey(raw); if (!k) return null;
  const al = S.nameAlias || {};
  if (al[k]) return al[k];
  const team = (S.team || []).map(t => ({ n: t.name, k: personKey(t.name) }));
  const exact = team.filter(t => samePerson(t.k, k)); if (exact.length === 1) return exact[0].n;
  for (const [ak, to] of Object.entries(al)) if (samePerson(ak, k) || nearPerson(ak, k)) return to;
  const near = team.filter(t => nearPerson(t.k, k)); if (near.length === 1) return near[0].n;
  if (near.length > 1) { const best = near.map(t => ({ ...t, s: nameScore(t.n, raw) })).sort((a, b) => b.s - a.s); if (best[0].s > best[1].s + .5) return best[0].n; }
  const loose = team.filter(t => samePeopleLoose(t.n, raw)); if (loose.length === 1) return loose[0].n;
  return null;
}
/** The name to use: my colleague if I have them, else the name as read. */
export const canonical = raw => knownAs(raw) || raw;
/** A correction I made: next time this spelling (or a close one) is the same colleague. */
export function rememberAlias(from, to) {
  if (!from || !to || from === to) return;
  S.nameAlias ||= {};
  S.nameAlias[personKey(from)] = to;
  for (const [k, v] of Object.entries(S.nameAlias)) if (v === from) S.nameAlias[k] = to;
  save();
}

/** Two names that are the same colleague (exact, subset, near spelling, or a grade glued to the name: "Agstaicut"). */
export function samePeople(a, b) {
  const x = personKey(a), y = personKey(b); if (!x || !y) return false;
  if (samePerson(x, y) || nearPerson(x, y)) return true;
  const unglue = k => k.split(' ').map(w => w.replace(/^(ag|agt|insp|sinsp|asp|pr)(?=[a-z]{4,})/, '')).sort().join(' ');
  const ux = unglue(x), uy = unglue(y); return samePerson(ux, uy) || nearPerson(ux, uy);
}

/** Looser, for one shift on one day (two different people with the same family name on the same shift is rare):
 *  the family name matches and the first names start the same (Gabi ~ Gabriel). */
export function samePeopleLoose(a, b) {
  if (samePeople(a, b)) return true;
  const unglue = n => personKey(n).split(' ').map(w => w.replace(/^(ag|agt|insp|sinsp|asp|pr)(?=[a-z]{4,})/, '')).filter(Boolean);
  const A = unglue(a), B = unglue(b); if (!A.length || !B.length) return false;
  const near = (w, v) => w === v || (w.length >= 4 && v.length >= 4 && lev(w, v) <= (Math.max(w.length, v.length) >= 8 ? 2 : 1));
  const fam = A.find(w => w.length >= 4 && B.some(v => near(w, v))); if (!fam) return false;
  const restA = A.filter(w => w !== fam), restB = B.filter(v => !near(fam, v));
  if (!restA.length || !restB.length) return true;
  return restA.some(w => restB.some(v => w.slice(0, 3) === v.slice(0, 3)));
}

/** How sure the match is: 'sure' (my correction or the same words), 'guess' (near spelling / short form), 'new'. */
export function matchName(raw) {
  const k = personKey(raw); if (!k) return { name: raw, how: 'new' };
  const al = S.nameAlias || {};
  if (al[k]) return { name: al[k], how: 'sure' };
  const team = (S.team || []).map(t => ({ n: t.name, k: personKey(t.name) }));
  const exact = team.filter(t => samePerson(t.k, k)); if (exact.length === 1) return { name: exact[0].n, how: 'sure' };
  const g = knownAs(raw); if (g) return { name: g, how: 'guess' };
  const loose = team.filter(t => samePeopleLoose(t.n, raw)); if (loose.length === 1) return { name: loose[0].n, how: 'guess' };
  // the read itself looks unsure: a grade glued to the name, a lonely letter, digits
  const odd = /\d/.test(raw) || personKey(raw).split(' ').length < 2 || /^(ag|agt|insp|sinsp|asp)[a-z]{4,}/i.test(raw.trim().split(/\s+/)[0] || '');
  return { name: raw, how: odd ? 'guess' : 'new' };
}
