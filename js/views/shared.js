// Pieces used by several screens.
import { S, save, typeById, newId, audit } from '../store.js';
import { MONTHS, DOW, DOW_SHORT, key, keyOf, parseKey, addDays, todayKey, longDate } from '../dates.js';
import { dayInfo, spanOf, shiftOf, isForced, restBefore, recoveryBalance } from '../model.js';
import { $, $$, esc, fmtH, toast, haptic, actions, ui, nav } from '../core.js';
import { ic, mark } from '../icons.js';

export { dayInfo };
export function setDay(k, patch) {
  const d = { ...dayInfo(k), ...patch };
  for (const f of Object.keys(d)) if (d[f] === '' || d[f] == null || (Array.isArray(d[f]) && !d[f].length)) delete d[f];
  if (Object.keys(d).length) S.days[k] = d; else delete S.days[k];
}
export function setShift(k, id, why = 'Tură modificată') {
  const info = dayInfo(k); const prev = S.shifts[k] ?? null;
  if (!('orig' in info) && prev !== id && prev != null) setDay(k, { orig: prev });
  if (id) S.shifts[k] = id; else delete S.shifts[k];
  const after = dayInfo(k);
  if ('orig' in after && after.orig === (id || null)) setDay(k, { orig: null, swapWith: null });
  audit(`${why}: ${k} → ${typeById(id)?.name || 'nimic'}`);
}
export const isSwapped = k => { const i = dayInfo(k); return ('orig' in i && i.orig !== (S.shifts[k] ?? null)) || !!(S.cloudName && S.swapMarks?.[S.cloudName]?.[k]); };
/** Who I swapped with that day (team planning), for the orange marks. */
export const swappedWith = (name, k) => S.swapMarks?.[name]?.[k] || null;
export const timeLabel = s => (s && s.start && s.end ? `${s.start} – ${s.end}` : '');

/** What's happening now / next. */
export function status(now = new Date()) {
  const tk = keyOf(now);
  for (const k of [addDays(tk, -1), tk]) { const sp = spanOf(k); if (sp && sp.t.work && now >= sp.s && now < sp.e) return { on: true, key: k, ...sp }; }
  for (let i = 0; i < 120; i++) { const k = addDays(tk, i); const sp = spanOf(k); if (sp && sp.t.work && sp.s > now) return { on: false, next: { key: k, ...sp } }; }
  return { on: false, next: null };
}
export function dur(ms) {
  const m = Math.max(0, Math.round(ms / 6e4)); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d) return `${d}z ${h}h`; if (h) return `${h}h ${String(mm).padStart(2, '0')}m`; return `${mm} min`;
}
export const relDay = k => { const t = todayKey(); return k === t ? 'Azi' : k === addDays(t, 1) ? 'Mâine' : k === addDays(t, -1) ? 'Ieri' : `${DOW[parseKey(k).getDay()]}`; };
export const dShort = k => { const d = parseKey(k); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };

export const firstName = () => S.profile.prenume?.trim().split(/\s+/)[0] || '';
export const fullName = () => [S.profile.prenume, S.profile.nume].filter(Boolean).join(' ').trim();
export function avatar(size = 44) {
  const p = S.profile; const ini = (((p.prenume || '?')[0] || '') + ((p.nume || '')[0] || '')).toUpperCase();
  return p.foto ? `<img class="avatar" style="width:${size}px;height:${size}px" src="${p.foto}" alt="">` : `<span class="avatar ini" style="width:${size}px;height:${size}px;font-size:${size * 0.38}px">${esc(ini || '?')}</span>`;
}
export const chip = (t, small = false) => (t ? `<span class="tchip ${small ? 'sm' : ''}" style="--c:${t.color}">${esc(t.code)}</span>` : '');
export function pageHead(title, sub = '', right = '') {
  return `<header class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right}</header>`;
}
export function monthNav(y, m, act = 'mnav') {
  return `<div class="month-nav">
    <button class="icon-btn" data-act="${act}" data-d="-1" aria-label="Luna anterioară">${ic('left')}</button>
    <div class="mn-title"><b>${MONTHS[m][0].toUpperCase() + MONTHS[m].slice(1)}</b><small>${y}</small></div>
    <button class="icon-btn" data-act="${act}" data-d="1" aria-label="Luna următoare">${ic('right')}</button>
  </div>`;
}
export function empty(icon, title, text, btn = '') {
  return `<div class="empty"><div class="empty-ill">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn}</div>`;
}

/* ── tasks ── */
function sortTasks(list) { return [...list].sort((a, b) => (a.done - b.done) || ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.c - b.c)); }
export function tasksHTML(k, compact = false) {
  const list = sortTasks(S.tasks[k] || []);
  return `<div class="tasks" data-tasks="${k}">
    ${list.map(t => `<div class="task ${t.done ? 'done' : ''}">
      <button class="tk-check" data-act="task-toggle" data-k="${k}" data-id="${t.id}" aria-label="Bifează">${ic('check')}</button>
      <div class="tk-body"><span class="tk-text">${esc(t.text)}</span>${t.time ? `<span class="tk-time">${ic('clock')}${t.time}</span>` : ''}</div>
      <button class="tk-del" data-act="task-del" data-k="${k}" data-id="${t.id}" aria-label="Șterge">${ic('x')}</button>
    </div>`).join('') || `<div class="empty-line">${compact ? 'Nimic de făcut azi.' : 'Niciun task în ziua asta.'}</div>`}
    <form class="task-add" data-k="${k}">
      <input name="text" placeholder="Task nou…" autocomplete="off" maxlength="140" aria-label="Task nou">
      <input name="time" type="time" aria-label="Ora">
      <button class="add-btn" aria-label="Adaugă task">${ic('plus')}</button>
    </form>
  </div>`;
}
export function refreshTasks(k) { $$(`[data-tasks="${k}"]`).forEach(box => { box.outerHTML = tasksHTML(k, !box.closest('.sheet')); }); }
actions['task-toggle'] = el => {
  const k = el.dataset.k; const t = (S.tasks[k] || []).find(x => x.id === el.dataset.id); if (!t) return;
  t.done = !t.done; save(); haptic(); el.closest('.task').classList.toggle('done', t.done); setTimeout(() => refreshTasks(k), 260);
};
actions['task-del'] = el => {
  const k = el.dataset.k; S.tasks[k] = (S.tasks[k] || []).filter(x => x.id !== el.dataset.id); if (!S.tasks[k].length) delete S.tasks[k]; save(); refreshTasks(k);
};
document.addEventListener('submit', e => {
  const f = e.target.closest('.task-add'); if (!f) return;
  e.preventDefault();
  const text = f.text.value.trim(); if (!text) { f.text.classList.add('shake'); setTimeout(() => f.text.classList.remove('shake'), 400); f.text.focus(); return; }
  const k = f.dataset.k;
  (S.tasks[k] ||= []).push({ id: newId(), text, time: f.time.value || '', done: false, c: Date.now() });
  save(); refreshTasks(k); toast('Task adăugat');
  $(`[data-tasks="${k}"] .task-add input[name=text]`)?.focus();
});

/* ── notes ── */
export function addNote(k, text) { text = String(text || '').trim(); if (!text || !k) return false; (S.notes[k] ||= []).push({ id: newId(), text, c: Date.now() }); save(); return true; }
export function delNote(k, id) { S.notes[k] = (S.notes[k] || []).filter(n => n.id !== id); if (!S.notes[k].length) delete S.notes[k]; save(); }
const timeOf = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const noteCard = (k, n, extra = '') => `<div class="note-card"><p>${esc(n.text)}</p><div class="nc-foot"><span>${timeOf(n.c)}${extra}</span><button data-act="note-del" data-k="${k}" data-id="${n.id}" aria-label="Șterge notița">${ic('trash')}</button></div></div>`;

/* ── notifications (generated locally from your data) ── */
export function refreshNotifs() {
  const now = new Date(); const tk = todayKey(); const have = new Set(S.notifs.map(n => n.id));
  const add = (id, kind, title, body, go = '') => { if (!have.has(id)) { S.notifs.unshift({ id, kind, title, body, go, read: false, c: Date.now() }); have.add(id); } };
  const st = status(now);
  const n = st.on ? null : st.next;
  if (n && n.s - now <= 60 * 6e4) add(`soon-${n.key}-${n.t.id}`, 'soon', 'Tura începe în curând', `${n.t.name} începe la ${shiftOf(n.key).start}, peste ${dur(n.s - now)}.`, `tura/${n.key}`);
  if (n && n.s - now < 24 * 36e5) add(`next-${n.key}-${n.t.id}`, 'shift', `${n.key === tk ? 'Azi' : 'Mâine'}: ${n.t.name}`, `Începe la ${shiftOf(n.key).start}. ${dur(n.s - now)} până atunci.`, `tura/${n.key}`);
  for (let i = 0; i < 7; i++) { const k = addDays(tk, i); if (isForced(k)) add(`force-${k}`, 'force', `Forțare ${dShort(k)}`, `Doar ${fmtH(restBefore(k))} h pauză între ture.`, `tura/${k}`); }
  const rb = recoveryBalance(tk);
  if (rb.expiring.length) add(`rec-${rb.expiring[0].key}`, 'rec', 'Ore de recuperat expiră curând', `${fmtH(rb.expiring.reduce((a, x) => a + x.hours, 0))} h trebuie compensate în următoarele 14 zile.`, 'recuperari');
  for (const s of S.swaps.filter(x => x.status === 'asteptare')) add(`swap-${s.id}`, 'swap', 'Schimb de tură în așteptare', `${dShort(s.date)} cu ${s.with}.`, 'echipa');
  if (S.notifs.length > 80) S.notifs.length = 80;
  save();
}
export const unread = () => S.notifs.filter(n => !n.read).length;

export function shiftRows(k) {
  const s = shiftOf(k); return s;
}
export { ic, mark, esc, fmtH, toast, haptic, actions, ui, nav, $, $$, longDate, MONTHS, DOW, DOW_SHORT, key, parseKey, addDays, todayKey, isForced, restBefore };
