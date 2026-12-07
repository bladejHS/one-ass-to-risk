// Shift math: effective times per day (with overrides), hour splits, monthly time sheet (pontaj), forțare, recuperări.
import { baseKind } from './kinds.js';
import { S, typeById, mins } from './store.js';
import { key, parseKey, daysIn, addDays } from './dates.js';
import { splitHours, holidays, holidayName } from './hours.js';

export const dayInfo = k => S.days[k] || {};

/** The shift of a day with its real times (type defaults + day overrides). */
export function shiftOf(k) {
  const t = typeById(S.shifts[k]);
  if (!t) return null;
  const d = dayInfo(k);
  const start = d.start || t.start, end = d.end || t.end;
  return { t, start, end, brk: +(d.brk || 0), custom: !!(d.start || d.end) };
}
function at(k, hhmm) { const d = parseKey(k); const [h, m] = hhmm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; }
export function spanOf(k) {
  const s = shiftOf(k);
  if (!s || !s.start || !s.end) return null;
  const a = at(k, s.start); let b = at(k, s.end);
  if (b <= a) b = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1, b.getHours(), b.getMinutes());
  return { s: a, e: b, t: s.t };
}
/** Hours of one day: total (minus break), night, weekend, holiday, extra, compensable. */
export function dayHours(k) {
  const s = shiftOf(k); const d = dayInfo(k);
  const out = { worked: 0, night: 0, weekend: 0, holiday: 0, wh: 0, extra: +(d.extra || 0), nightEligible: 0, work: false };
  if (s && s.t.work && s.start && s.end) {
    const sp = splitHours(k, s.start, s.end);
    out.work = true;
    out.worked = Math.max(0, sp.total - s.brk / 60);
    out.night = sp.night; out.weekend = sp.weekend; out.holiday = sp.holiday; out.wh = sp.wh;
    out.nightEligible = sp.night >= 3 ? sp.night : 0;   // Legea 153/2017 art. 20: cel puțin 3 ore de noapte
  } else if (s && s.t.work) out.work = true;
  out.worked += out.extra;
  // hours owed back as free time (unless marked paid)
  out.compensable = d.paid ? 0 : out.wh + out.extra;   // before the monthly 60 h payment (see pontaj)
  out.paid = d.paid ? { holiday: out.holiday, weekend: out.wh - out.holiday, extra: out.extra } : null;
  return out;
}

export function restBefore(k) {
  const sp = spanOf(k); if (!sp || !sp.t.work) return null;
  const pp = spanOf(addDays(k, -1)); if (!pp || !pp.t.work) return null;
  return (sp.s - pp.e) / 36e5;
}
export const isForced = k => { const r = restBefore(k); return r != null && r < 12; };

/** Working days Mon–Fri without legal holidays × 8 h = monthly norm. */
export function monthNorm(y, m) {
  const H = holidays(y); let days = 0;
  for (let d = 1; d <= daysIn(y, m); d++) { const dow = new Date(y, m, d).getDay(); if (dow > 0 && dow < 6 && !H[key(y, m, d)]) days++; }
  return { days, hours: days * 8 };
}
export const normHoursPerDay = () => ({ '8': 8, '12': 12, '24': 24, '12/24': 12, '12/48': 12, '24/72': 24 }[S.profile.program] || 8);

/** Monthly time sheet. */
export function pontaj(y, m) {
  const r = { worked: 0, day: 0, night: 0, nightEligible: 0, weekend: 0, holiday: 0, wh: 0, extra: 0, compensable: 0, paidWeekend: 0, paidHoliday: 0, paidExtra: 0,
    shifts: 0, workDays: 0, freeDays: 0, leaveDays: 0, sickDays: 0, recDays: 0, per: {}, forced: 0, swaps: 0, holidaysWorked: [] };
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]);
    const h = dayHours(k);
    if (t) r.per[t.id] = (r.per[t.id] || 0) + 1;
    if (h.work) { r.workDays++; r.shifts++; }
    else if (baseKind(t) === 'CO') r.leaveDays++;
    else if (baseKind(t) === 'CM') r.sickDays++;
    else if (baseKind(t) === 'REC') r.recDays++;
    else r.freeDays++;
    r.worked += h.worked; r.night += h.night; r.nightEligible += h.nightEligible; r.weekend += h.weekend; r.holiday += h.holiday; r.wh += h.wh; r.extra += h.extra; r.compensable += h.compensable;
    if (h.paid) { r.paidWeekend += h.paid.weekend; r.paidHoliday += h.paid.holiday; r.paidExtra += h.paid.extra; }
    if (isForced(k)) r.forced++;
    if (h.holiday) r.holidaysWorked.push(k);
    const di = dayInfo(k); if ('orig' in di && di.orig !== (S.shifts[k] ?? null)) r.swaps++;
  }
  r.day = Math.max(0, r.worked - r.night - r.extra);
  // weekend + holiday hours paid this month (75%), at most WH_CAP; the rest is owed as free time
  r.whPaid = whPaidHours(y, m, r.wh);
  r.compensable = Math.max(0, r.compensable - Math.max(0, r.whPaid - (r.paidWeekend + r.paidHoliday)));
  r.recovered = recoveredIn(y, m);
  r.norm = monthNorm(y, m);
  return r;
}
export const WH_CAP = 60;
const mkey = (y, m) => key(y, m, 1).slice(0, 7);
/** Paid weekend/holiday hours for a month: what you typed or scanned, else everything worked up to 60 h. */
export function whPaidHours(y, m, whWorked) {
  const over = S.whPaid?.[mkey(y, m)];
  if (over != null && over !== '') return +over;
  if (whWorked == null) { whWorked = 0; for (let d = 1; d <= daysIn(y, m); d++) whWorked += dayHours(key(y, m, d)).wh; }
  return Math.min(WH_CAP, whWorked);
}
export function recoveredIn(y, m) {
  const mk = key(y, m, 1).slice(0, 7);
  let h = S.recov.filter(x => x.date.startsWith(mk)).reduce((a, x) => a + +x.hours, 0);
  for (let d = 1; d <= daysIn(y, m); d++) { const t = typeById(S.shifts[key(y, m, d)]); if (t && (t.recovery || t.id === 'REC')) h += normHoursPerDay(); }
  return h;
}
/** Free-time balance (Legea 141/2025 art. XVIII: compensare cu timp liber în 90 de zile). */
export function recoveryBalance(today) {
  const items = [];
  const paidLeft = {};
  for (const k of Object.keys(S.shifts).sort()) {
    const h = dayHours(k); if (h.compensable <= 0) continue;
    const mk = k.slice(0, 7); if (!(mk in paidLeft)) { const [yy, mm] = mk.split('-').map(Number); paidLeft[mk] = whPaidHours(yy, mm - 1); }
    const use = Math.min(paidLeft[mk], h.paid ? 0 : h.wh); paidLeft[mk] -= use;
    const owed = h.compensable - use; if (owed > 0.01) items.push({ key: k, hours: owed, due: addDays(k, 90) });
  }
  let recovered = S.recov.reduce((a, x) => a + +x.hours, 0);
  for (const k of Object.keys(S.shifts)) { const t = typeById(S.shifts[k]); if (t && (t.recovery || t.id === 'REC')) recovered += normHoursPerDay(); }
  const earned = items.reduce((a, x) => a + x.hours, 0);
  // oldest hours are recovered first
  let left = recovered; const open = [];
  for (const it of items) { const use = Math.min(left, it.hours); left -= use; if (it.hours - use > 0.01) open.push({ ...it, hours: it.hours - use }); }
  const expiring = open.filter(x => x.due >= today && parseKey(x.due) - parseKey(today) <= 14 * 864e5);
  const expired = open.filter(x => x.due < today);
  return { earned, recovered, owed: Math.max(0, earned - recovered), open, expiring, expired };
}
export { holidayName };
export const monthsWithData = () => [...new Set(Object.keys(S.shifts).map(k => k.slice(0, 7)))].sort();
export const fmtTime = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') + 'm' : ''}`; };
export { mins };

/* ── shift swaps: who can take my day without anyone getting a forțare ── */
function spanT(k, id, ov = {}) {
  const t = typeById(id); if (!t || !t.work) return null;
  const st = ov.start || t.start, en = ov.end || t.end; if (!st || !en) return null;
  const a = at(k, st); let b = at(k, en);
  if (b <= a) b = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1, b.getHours(), b.getMinutes());
  return { s: a, e: b };
}
/** Hours of rest between shift idA on day kA and shift idB on the next day kB (null if one of them isn't timed work). */
export function gap(kA, idA, kB, idB, ovA, ovB) { const a = spanT(kA, idA, ovA), b = spanT(kB, idB, ovB); return a && b ? (b.s - a.e) / 36e5 : null; }
const LEAVE = new Set(['CO', 'COS', 'CM', 'REC']);
/**
 * Everyone from the imported planning who has a different shift on day k.
 * For each: what I'd get, what they'd get, and the forțări (< 12 h rest) the swap would create.
 */
export function swapOptions(k) {
  const mineId = S.shifts[k] ?? null; const mineT = typeById(mineId);
  if (mineT && LEAVE.has(mineT.id)) return { list: [], reason: 'leave' };
  const prev = addDays(k, -1), next = addDays(k, 1);
  const myPrev = S.shifts[prev] ?? null, myNext = S.shifts[next] ?? null;
  const ov = d => dayInfo(d);
  const list = [];
  for (const [name, days] of Object.entries(S.roster || {})) {
    const theirs = days[k] ?? null; if (!theirs || theirs === mineId) continue;
    const tT = typeById(theirs); if (!tT || LEAVE.has(tT.id)) continue;
    if (!tT.work && !(mineT && mineT.work)) continue;           // nothing to swap
    const issues = [];
    const add = (who, from, to, h) => { if (h != null && h < 12) issues.push({ who, from, to, hours: Math.max(0, h) }); };
    // me: I would work `theirs` on day k
    add('tu', myPrev, theirs, gap(prev, myPrev, k, theirs, ov(prev)));
    add('tu', theirs, myNext, gap(k, theirs, next, myNext, {}, ov(next)));
    // them: they would work `mineId` on day k
    add(name, days[prev], mineId, gap(prev, days[prev], k, mineId));
    add(name, mineId, days[next], gap(k, mineId, next, days[next]));
    list.push({ name, theirs, mine: mineId, issues });
  }
  list.sort((a, b) => (a.issues.length - b.issues.length) || a.name.localeCompare(b.name, 'ro'));
  return { list, reason: Object.keys(S.roster || {}).length ? '' : 'noroster' };
}
