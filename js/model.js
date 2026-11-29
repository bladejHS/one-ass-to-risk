// Shift math: effective times per day (with overrides), hour splits, monthly time sheet (pontaj), forțare, recuperări.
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
  out.compensable = d.paid ? 0 : out.wh + out.extra;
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
  const r = { worked: 0, day: 0, night: 0, nightEligible: 0, weekend: 0, holiday: 0, extra: 0, compensable: 0, paidWeekend: 0, paidHoliday: 0, paidExtra: 0,
    shifts: 0, workDays: 0, freeDays: 0, leaveDays: 0, sickDays: 0, recDays: 0, per: {}, forced: 0, swaps: 0, holidaysWorked: [] };
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]);
    const h = dayHours(k);
    if (t) r.per[t.id] = (r.per[t.id] || 0) + 1;
    if (h.work) { r.workDays++; r.shifts++; }
    else if (t && t.id === 'CO') r.leaveDays++;
    else if (t && t.id === 'CM') r.sickDays++;
    else if (t && (t.recovery || t.id === 'REC')) r.recDays++;
    else r.freeDays++;
    r.worked += h.worked; r.night += h.night; r.nightEligible += h.nightEligible; r.weekend += h.weekend; r.holiday += h.holiday; r.extra += h.extra; r.compensable += h.compensable;
    if (h.paid) { r.paidWeekend += h.paid.weekend; r.paidHoliday += h.paid.holiday; r.paidExtra += h.paid.extra; }
    if (isForced(k)) r.forced++;
    if (h.holiday) r.holidaysWorked.push(k);
    const di = dayInfo(k); if ('orig' in di && di.orig !== (S.shifts[k] ?? null)) r.swaps++;
  }
  r.day = Math.max(0, r.worked - r.night - r.extra);
  r.recovered = recoveredIn(y, m);
  r.norm = monthNorm(y, m);
  return r;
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
  for (const k of Object.keys(S.shifts).sort()) { const h = dayHours(k); if (h.compensable > 0) items.push({ key: k, hours: h.compensable, due: addDays(k, 90) }); }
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
