import { S, save, replaceState, typeById, durationH, newId, nextColor, PALETTE } from './store.js';
import { MONTHS, DOW, DOW_SHORT, DOW_MON, key, keyOf, parseKey, daysIn, addDays, monIndex, todayKey, shiftMonth, longDate } from './dates.js';
import { parseText, parseRows, resolveToken, detectMonth, rotation, fold, matchNames } from './parse.js';
import { photoToTable, cropURL } from './ocr.js';
import { splitHours, holidayName } from './hours.js';
import { buildICS } from './ics.js';
import { mark, ic, banner, flag } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtH = h => (Math.round(h * 10) / 10).toString().replace('.', ',');

const now0 = new Date();
const ui = {
  view: 'azi',
  cal: { y: now0.getFullYear(), m: now0.getMonth() },
  paint: null,          // type id while "pictez" mode is on ('' = șterge)
  listOnlyWork: false,
  imp: null,
};

/* ───────────── day info (patrol, swaps) ───────────── */
const dayInfo = k => S.days[k] || {};
function setDay(k, patch) {
  const d = { ...dayInfo(k), ...patch };
  for (const f of Object.keys(d)) if (d[f] === '' || d[f] == null || (Array.isArray(d[f]) && !d[f].length)) delete d[f];
  if (Object.keys(d).length) S.days[k] = d; else delete S.days[k];
}
function setShift(k, id) {
  const info = dayInfo(k);
  const prev = S.shifts[k] ?? null;
  if (!('orig' in info) && prev !== id && prev != null) setDay(k, { orig: prev });
  if (id) S.shifts[k] = id; else delete S.shifts[k];
  const after = dayInfo(k);
  if ('orig' in after && after.orig === (id || null)) setDay(k, { orig: null, swapWith: null });
}
const isSwapped = k => { const i = dayInfo(k); return 'orig' in i && i.orig !== (S.shifts[k] ?? null); };
function recentPartners() {
  const count = new Map();
  for (const d of Object.values(S.days)) for (const p of d.partners || []) count.set(p, (count.get(p) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
}

/* ───────────── time logic ───────────── */
function at(k, hhmm) { const d = parseKey(k); const [h, m] = hhmm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; }
function spanOf(k, t) {
  if (!t || !t.start || !t.end) return null;
  const s = at(k, t.start); let e = at(k, t.end);
  if (e <= s) e = new Date(e.getTime() + 864e5);
  return { s, e };
}
function status(now = new Date()) {
  const tk = keyOf(now);
  for (const k of [addDays(tk, -1), tk]) {
    const t = typeById(S.shifts[k]); const sp = spanOf(k, t);
    if (sp && now >= sp.s && now < sp.e) return { on: true, key: k, t, ...sp };
  }
  for (let i = 0; i < 120; i++) {
    const k = addDays(tk, i); const t = typeById(S.shifts[k]); const sp = spanOf(k, t);
    if (sp && t.work && sp.s > now) return { on: false, next: { key: k, t, ...sp } };
  }
  return { on: false, next: null };
}
function dur(ms) {
  const m = Math.max(0, Math.round(ms / 6e4));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d) return `${d}z ${h}h`;
  if (h) return `${h}h ${String(mm).padStart(2, '0')}m`;
  return `${mm} min`;
}
function monthStats(y, m) {
  const per = {}; let work = 0, swaps = 0, extra = 0, forced = 0;
  const h = { total: 0, night: 0, weekend: 0, holiday: 0 };
  const hol = [];
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]);
    if (isSwapped(k)) swaps++;
    extra += +(dayInfo(k).extra || 0);
    if (isForced(k)) forced++;
    if (!t) continue;
    per[t.id] = (per[t.id] || 0) + 1;
    if (t.work) {
      work++;
      const sp = splitHours(k, t.start, t.end);
      for (const f in h) h[f] += sp[f];
      if (sp.holiday) hol.push(k);
    }
  }
  return { per, hours: h.total + extra, planned: h.total, h, work, swaps, hol, extra, forced };
}
/** Hours of rest between yesterday's shift and today's (null if one of them isn't a timed work shift). */
function restBefore(k) {
  const t = typeById(S.shifts[k]); const sp = spanOf(k, t);
  if (!sp || !t.work) return null;
  const kp = addDays(k, -1); const tp = typeById(S.shifts[kp]); const pp = spanOf(kp, tp);
  if (!pp || !tp.work) return null;
  return (sp.s - pp.e) / 36e5;
}
/** Forțare: you start again less than 12 h after the previous shift ended (S2 → S1, S3 → S2 …). */
const isForced = k => { const r = restBefore(k); return r != null && r < 12; };
function forcedNote(k) {
  const r = restBefore(k); const tp = typeById(S.shifts[addDays(k, -1)]); const t = typeById(S.shifts[k]);
  return `${tp.name} → ${t.name}: doar ${fmtH(Math.max(0, r))} h pauză`;
}
const timeLabel = t => (t && t.start && t.end ? `${t.start} – ${t.end}` : '');

/* ───────────── shell ───────────── */
function shell() {
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="sky" aria-hidden="true"></div>
  <header class="top">
    <div class="brand">${banner('b-sm')}</div>
    <div class="top-r">${flag('f-patch')}<button class="icon-btn" data-act="settings" aria-label="Setări">${ic('gear')}</button></div>
  </header>
  <main id="view"></main>
  <nav class="tabs" role="tablist">
    ${[['azi', 'today', 'Azi'], ['cal', 'cal', 'Calendar'], ['list', 'list', 'Ture'], ['notes', 'note', 'Notițe'], ['imp', 'up', 'Încarcă']].map(([v, i, l]) =>
      `<button class="tab" data-tab="${v}" role="tab">${ic(i)}<span>${l}</span></button>`).join('')}
  </nav>
  <div id="sheet-root"></div>
  <div id="toast" role="status"></div>`);
}

function go(v, opts = {}) {
  const order = ['azi', 'cal', 'list', 'notes', 'imp'];
  const dir = order.indexOf(v) >= order.indexOf(ui.view) ? 1 : -1;
  ui.view = v;
  if (v !== 'cal') ui.paint = null;
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === v));
  render(opts.noAnim ? 0 : dir);
  if (!opts.keepScroll) window.scrollTo({ top: 0 });
}

function render(dir = 0) {
  const el = $('#view');
  el.innerHTML = { azi: viewAzi, cal: viewCal, list: viewList, notes: viewNotes, imp: viewImp }[ui.view]();
  el.classList.remove('enter-l', 'enter-r');
  if (dir) { void el.offsetWidth; el.classList.add(dir > 0 ? 'enter-r' : 'enter-l'); }
  after();
}

function after() {
  $$('[data-count]').forEach(countUp);
  if (ui.view === 'azi') tick();
}

function countUp(el) {
  const to = parseFloat(el.dataset.count); const dec = el.dataset.dec ? 1 : 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !to) { el.textContent = fmtH(to); return; }
  const t0 = performance.now(), D = 700;
  const step = t => { const p = Math.min(1, (t - t0) / D); const v = to * (1 - Math.pow(1 - p, 3)); el.textContent = dec ? fmtH(v) : Math.round(v); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ───────────── AZI ───────────── */
function viewAzi() {
  const tk = todayKey();
  const st = status();
  const tt = typeById(S.shifts[tk]);
  const info = st.on ? dayInfo(st.key) : dayInfo(tk);
  const any = Object.keys(S.shifts).length > 0;
  let hero;
  if (!any) {
    hero = `<section class="hero empty">
      <div class="eyebrow">Bine ai venit</div>
      <h1 class="h-title">Încarcă planificarea</h1>
      <p class="muted">Fă o poză planificării. Îți găsesc rândul, fac calendarul cu fiecare zi și tură și îi trec automat pe colegii din aceeași tură.</p>
      <button class="btn primary" data-tab-go="imp">${ic('up')} Încarcă luna</button>
    </section>`;
  } else if (st.on) {
    const p = (Date.now() - st.s) / (st.e - st.s);
    hero = heroCard({ t: st.t, eyebrow: 'În tură acum', sub: `${timeLabel(st.t)} · ${fmtH(durationH(st.t))} h`, ring: p, big: `<span data-left="${st.e.getTime()}">${dur(st.e - Date.now())}</span>`, bigLabel: 'până la final', key: st.key, info });
  } else {
    const n = st.next;
    const sub = tt ? (tt.start ? `${timeLabel(tt)}` : 'Toată ziua') : 'Nicio tură planificată azi';
    hero = heroCard({
      t: tt, eyebrow: tt ? (tt.work ? 'Azi' : 'Azi · fără serviciu') : 'Azi', sub, ring: null,
      big: n ? `<span data-left="${n.s.getTime()}">${dur(n.s - Date.now())}</span>` : '—',
      bigLabel: n ? `până la ${esc(n.t.name.toLowerCase())} · ${n.key === tk ? 'azi' : n.key === addDays(tk, 1) ? 'mâine' : longDate(n.key).split(',')[0].toLowerCase() + ' ' + parseKey(n.key).getDate()} ${n.t.start}` : 'nicio tură viitoare',
      key: tk, info: dayInfo(tk), title: tt ? tt.name : 'Liber de planificare',
    });
  }

  const strip = Array.from({ length: 14 }, (_, i) => {
    const k = addDays(tk, i); const d = parseKey(k); const t = typeById(S.shifts[k]);
    const tasks = (S.tasks[k] || []).filter(x => !x.done).length;
    return `<button class="day-pill ${i === 0 ? 'is-today' : ''}" data-day="${k}" style="--c:${t ? t.color : 'transparent'};--i:${i}">
      <span class="dp-dow">${i === 0 ? 'Azi' : DOW_SHORT[d.getDay()]}</span>
      <span class="dp-num">${d.getDate()}</span>
      <span class="dp-code">${t ? esc(t.code) : '·'}</span>
      ${tasks ? `<span class="dp-dot"></span>` : ''}${isSwapped(k) ? '<span class="dp-swap" title="Schimb de tură">⇄</span>' : ''}
    </button>`;
  }).join('');

  const m = new Date().getMonth();
  const ms = monthStats(new Date().getFullYear(), m);
  const tiles = S.types.filter(t => ms.per[t.id]).map(t => `<div class="tile" style="--c:${t.color}"><b data-count="${ms.per[t.id]}">0</b><span>${esc(t.name)}</span></div>`).join('');

  return `
  <div class="today-head stagger">
    <div class="date-serif">${esc(longDate(tk))}</div>
    <div class="muted small">${MONTHS[new Date().getMonth()]} ${new Date().getFullYear()}</div>
  </div>
  ${hero}
  <section class="block stagger" style="--d:1">
    <div class="block-head"><h2>Următoarele 14 zile</h2><button class="link" data-tab-go="cal">Calendar ${ic('right')}</button></div>
    <div class="strip">${strip}</div>
  </section>
  <section class="block stagger" style="--d:2">
    <div class="block-head"><h2>Task-uri azi</h2><button class="link" data-day="${tk}">Deschide ziua ${ic('right')}</button></div>
    ${tasksHTML(tk, true)}
  </section>
  ${any ? hoursCard(new Date().getFullYear(), m, 3) : ''}`;
}

function hoursCard(y, m, d = 0) {
  const ms = monthStats(y, m);
  const pm = shiftMonth(y, m, -1); const prev = monthStats(pm.y, pm.m);
  const diff = ms.hours - prev.hours;
  const tiles = S.types.filter(t => ms.per[t.id]).map(t => `<div class="tile" style="--c:${t.color}"><b data-count="${ms.per[t.id]}">0</b><span>${esc(t.name)}</span></div>`).join('');
  const bar = v => (ms.hours ? Math.round(v / ms.hours * 100) : 0);
  const kinds = [['night', 'moon', 'Noapte', '22:00–06:00', '#7B83FF'], ['weekend', 'cal', 'Weekend', 'sâmbătă și duminică', '#5AA9FF'], ['holiday', 'star', 'Sărbători', 'zile libere legale', '#FFB65C']];
  const hol = ms.hol.map(k => { const t = typeById(S.shifts[k]); const sp = splitHours(k, t.start, t.end); const dd = parseKey(k); return `<span class="hol-chip">${dd.getDate()} ${MONTHS[dd.getMonth()].slice(0, 3)} · ${esc(holidayName(k) || holidayName(addDays(k, 1)))} <b>${fmtH(sp.holiday)} h</b></span>`; }).join('');
  return `<section class="block hours stagger" style="--d:${d}">
    <div class="block-head"><h2>Ore · ${MONTHS[m]} ${y}</h2>${ms.swaps ? `<span class="tag">⇄ ${ms.swaps} schimb${ms.swaps > 1 ? 'uri' : ''}</span>` : ''}</div>
    <div class="h-total">
      <div><b data-count="${ms.hours}" data-dec="1">0</b><span>ore de serviciu · ${ms.work} ${ms.work === 1 ? 'tură' : 'ture'}</span></div>
      ${prev.hours ? `<em class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">${diff > 0 ? '+' : ''}${fmtH(diff)} h<small>față de ${MONTHS[pm.m]}</small></em>` : ''}
    </div>
    ${ms.extra || ms.forced ? `<div class="h-extra">${ms.extra ? `<span class="ot-chip">${ic('clock')} ${fmtH(ms.extra)} h suplimentare</span>` : ''}${ms.forced ? `<span class="force-chip big">${ms.forced} ${ms.forced === 1 ? 'forțare' : 'forțări'}</span>` : ''}</div>` : ''}
    <div class="h-grid">${kinds.map(([f, i, l, sub, c]) => `<div class="h-tile" style="--c:${c}">
      <div class="ht-top">${ic(i)}<span>${l}</span></div>
      <b><span data-count="${ms.h[f]}" data-dec="1">0</span><small> h</small></b>
      <div class="ht-bar"><i style="--w:${bar(ms.h[f])}%"></i></div>
      <small class="muted">${sub}</small>
    </div>`).join('')}</div>
    ${hol ? `<div class="hol-list">${hol}</div>` : ''}
    ${tiles ? `<div class="tiles">${tiles}</div>` : ''}
  </section>`;
}

function heroCard({ t, eyebrow, sub, ring, big, bigLabel, key: k, info, title }) {
  const c = t ? t.color : '#5B6B8C';
  const R = 52, C = 2 * Math.PI * R;
  const partners = info.partners || [];
  return `<section class="hero stagger" style="--c:${c}" data-day="${k}">
    <div class="hero-glow"></div>
    <div class="hero-row">
      <div class="hero-main">
        <div class="eyebrow">${esc(eyebrow)}${isSwapped(k) ? ' <span class="swap-chip">⇄ schimb</span>' : ''}${isForced(k) ? ' <span class="force-chip">Forțare</span>' : ''}</div>
        <h1 class="h-title">${esc(title || (t ? t.name : ''))}</h1>
        <div class="h-sub">${esc(sub)}</div>
      </div>
      <div class="hero-ring">
        <svg viewBox="0 0 120 120"><circle class="r-bg" cx="60" cy="60" r="${R}"/>
        ${ring != null ? `<circle class="r-fg" cx="60" cy="60" r="${R}" style="--C:${C};--off:${C * (1 - Math.min(1, Math.max(0, ring)))}"/>` : ''}</svg>
        <div class="ring-code">${t ? esc(t.code) : '—'}</div>
      </div>
    </div>
    <div class="hero-count"><div class="big">${big}</div><div class="muted small">${bigLabel}</div></div>
    <div class="hero-patrol">${ic('users')}<span>${partners.length ? `În patrulă cu <b>${partners.map(esc).join(', ')}</b>` : 'Adaugă cu cine ești în patrulă'}</span>${ic('right')}</div>
    ${t && t.work ? `<div class="hero-ot"><button class="ot-btn" data-act="ot-quick" data-k="${k}">${ic('clock')}<span>Am stat peste program</span>${info.extra ? `<b>+${fmtH(info.extra)} h</b>` : ''}</button></div>` : ''}
  </section>`;
}

function tick() {
  $$('[data-left]').forEach(el => { el.textContent = dur(+el.dataset.left - Date.now()); });
}
setInterval(() => {
  if (ui.view !== 'azi' || document.hidden) return;
  const st = status();
  const live = $('[data-left]');
  if (live && +live.dataset.left <= Date.now()) render(0); else tick();
  if (st.on) { const fg = $('.r-fg'); if (fg) { const C = 2 * Math.PI * 52; fg.style.setProperty('--off', C * (1 - (Date.now() - st.s) / (st.e - st.s))); } }
}, 20000);

/* ───────────── tasks ───────────── */
function sortTasks(list) { return [...list].sort((a, b) => (a.done - b.done) || ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : a.c - b.c)); }
function tasksHTML(k, compact = false) {
  const list = sortTasks(S.tasks[k] || []);
  return `<div class="tasks" data-tasks="${k}">
    ${list.map(t => `<div class="task ${t.done ? 'done' : ''}" data-task="${t.id}">
      <button class="tk-check" data-act="task-toggle" data-k="${k}" data-id="${t.id}" aria-label="Bifează">${ic('check')}</button>
      <div class="tk-body"><span class="tk-text">${esc(t.text)}</span>${t.time ? `<span class="tk-time">${ic('clock')}${t.time}</span>` : ''}</div>
      <button class="tk-del" data-act="task-del" data-k="${k}" data-id="${t.id}" aria-label="Șterge">${ic('x')}</button>
    </div>`).join('') || `<div class="empty-line">${compact ? 'Nimic de făcut azi. Adaugă un task mai jos.' : 'Niciun task în ziua asta.'}</div>`}
    <form class="task-add" data-k="${k}">
      <input name="text" placeholder="Task nou…" autocomplete="off" maxlength="140">
      <input name="time" type="time" aria-label="Ora">
      <button class="add-btn" aria-label="Adaugă">${ic('plus')}</button>
    </form>
  </div>`;
}
function refreshTasks(k) {
  $$(`[data-tasks="${k}"]`).forEach(box => { const compact = !box.closest('.sheet'); box.outerHTML = tasksHTML(k, compact); });
  if (ui.view !== 'imp') refreshBehind();
}
function refreshBehind() {
  // re-render the view under an open sheet without animation and keep scroll
  const y = window.scrollY; const el = $('#view');
  el.innerHTML = { azi: viewAzi, cal: viewCal, list: viewList, notes: viewNotes, imp: viewImp }[ui.view]();
  el.classList.remove('enter-l', 'enter-r');
  $$('[data-count]', el).forEach(c => { c.textContent = c.dataset.dec ? fmtH(+c.dataset.count) : c.dataset.count; });
  if (ui.view === 'azi') tick();
  window.scrollTo({ top: y });
}

/* ───────────── CALENDAR ───────────── */
function monthNav(y, m) {
  return `<div class="month-nav">
    <button class="icon-btn" data-act="mprev" aria-label="Luna anterioară">${ic('left')}</button>
    <div class="mn-title"><span class="date-serif">${MONTHS[m]}</span><small>${y}</small></div>
    <button class="icon-btn" data-act="mnext" aria-label="Luna următoare">${ic('right')}</button>
  </div>`;
}
function viewCal() {
  const { y, m } = ui.cal;
  const first = new Date(y, m, 1); const lead = monIndex(first);
  const n = daysIn(y, m); const tk = todayKey();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<div class="cell pad"></div>');
  for (let d = 1; d <= n; d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]);
    const tasks = (S.tasks[k] || []).filter(x => !x.done).length;
    const info = dayInfo(k);
    const dow = new Date(y, m, d).getDay();
    const hn = holidayName(k);
    cells.push(`<button class="cell ${k === tk ? 'is-today' : ''} ${t ? 'has' : ''} ${dow === 0 || dow === 6 ? 'we' : ''} ${hn ? 'hol' : ''}" ${hn ? `title="${esc(hn)}"` : ''} data-day="${k}" style="--c:${t ? t.color : 'transparent'};--i:${lead + d}">
      <span class="c-num">${d}</span>
      ${t ? `<span class="c-code">${esc(t.code)}</span>` : '<span class="c-code ghost">·</span>'}
      <span class="c-marks">${tasks ? '<i class="mk-task"></i>' : ''}${info.partners?.length ? '<i class="mk-pat"></i>' : ''}${isSwapped(k) ? '<i class="mk-swap">⇄</i>' : ''}${S.notes[k]?.length ? '<i class="mk-note"></i>' : ''}${dayInfo(k).extra ? '<i class="mk-ot"></i>' : ''}</span>${isForced(k) ? '<span class="c-force" title="Forțare">F</span>' : ''}
    </button>`);
  }
  const ms = monthStats(y, m);
  const legend = S.types.map(t => `<button class="lg ${ui.paint === t.id ? 'on' : ''}" data-paint="${t.id}" style="--c:${t.color}"><i></i>${esc(t.code)}<span>${esc(t.name)}</span>${ms.per[t.id] ? `<em>${ms.per[t.id]}</em>` : ''}</button>`).join('');
  return `<h1 class="plan-title">Planificare pe luna ${MONTHS[m].toUpperCase()} ${y}</h1>
  ${monthNav(y, m)}
  <div class="cal-sum"><span><b>${fmtH(ms.hours)}</b> ore</span><span><b>${fmtH(ms.h.night)}</b> noapte</span><span><b>${fmtH(ms.h.weekend)}</b> weekend</span>${ms.h.holiday ? `<span><b>${fmtH(ms.h.holiday)}</b> sărbători</span>` : ''}</div>
  <div class="cal" id="cal">
    <div class="dow">${DOW_MON.map(d => `<span>${d}</span>`).join('')}</div>
    <div class="grid">${cells.join('')}</div>
  </div>
  <section class="block">
    <div class="block-head"><h2>${ui.paint != null ? 'Pictează ture' : 'Legendă'}</h2>
      <button class="chip-btn ${ui.paint != null ? 'on' : ''}" data-act="paint">${ic('brush')} ${ui.paint != null ? 'Gata' : 'Editare rapidă'}</button></div>
    ${ui.paint != null ? '<p class="muted small">Alege tipul de tură și atinge zilele din calendar. „Șterge” golește ziua.</p>' : ''}
    <div class="cal-key"><span><i class="mk-task"></i>task</span><span><i class="mk-pat"></i>coleg</span><span><i class="mk-note"></i>notiță</span><span><i class="mk-hol"></i>sărbătoare</span><span><i class="mk-ot"></i>ore supl.</span><span class="fk">F forțare</span><span class="sw">⇄ schimb</span></div>
    <div class="legend ${ui.paint != null ? 'painting' : ''}">${legend}${ui.paint != null ? `<button class="lg ${ui.paint === '' ? 'on' : ''}" data-paint="" style="--c:#33405c"><i></i>×<span>Șterge</span></button>` : ''}</div>
  </section>`;
}

/* ───────────── LISTĂ ───────────── */
function viewList() {
  const { y, m } = ui.cal; const tk = todayKey();
  const rows = [];
  for (let d = 1; d <= daysIn(y, m); d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]);
    if (ui.listOnlyWork && !(t && t.work)) continue;
    const dt = new Date(y, m, d);
    const tasks = S.tasks[k] || []; const info = dayInfo(k);
    if (monIndex(dt) === 0 && rows.length) rows.push('<div class="wk-sep"></div>');
    rows.push(`<button class="row ${k === tk ? 'is-today' : ''}" data-day="${k}" style="--c:${t ? t.color : '#26324d'};--i:${d}">
      <div class="r-date"><span>${DOW_SHORT[dt.getDay()]}</span><b>${String(d).padStart(2, '0')}</b></div>
      <div class="r-bar"></div>
      <div class="r-main">
        <div class="r-title">${t ? esc(t.name) : '<span class="muted">Neplanificat</span>'}${isSwapped(k) ? ' <span class="swap-chip">⇄ schimb</span>' : ''}</div>
        <div class="r-sub">${[timeLabel(t), t && t.work && t.start ? fmtH(durationH(t)) + ' h' : '', info.partners?.length ? 'cu ' + info.partners.map(esc).join(', ') : ''].filter(Boolean).join(' · ') || '&nbsp;'}</div>
        ${holidayName(k) ? `<div class="r-hol">★ ${esc(holidayName(k))}</div>` : ''}
        ${isForced(k) || info.extra ? `<div class="r-flags">${isForced(k) ? `<span class="force-chip">Forțare · ${fmtH(restBefore(k))} h pauză</span>` : ''}${info.extra ? `<span class="ot-chip">+${fmtH(info.extra)} h suplimentare</span>` : ''}</div>` : ''}
        ${S.notes[k]?.length ? `<div class="r-note">${ic('note')}<span>${esc(S.notes[k][0].text.slice(0, 80))}</span>${S.notes[k].length > 1 ? ` <em>+${S.notes[k].length - 1}</em>` : ''}</div>` : ''}
        ${tasks.length ? `<div class="r-tasks">${tasks.slice(0, 2).map(x => `<span class="${x.done ? 'done' : ''}">${esc(x.text)}</span>`).join('')}${tasks.length > 2 ? `<span>+${tasks.length - 2}</span>` : ''}</div>` : ''}
      </div>
      <div class="r-code">${t ? esc(t.code) : ''}</div>
    </button>`);
  }
  return `${monthNav(y, m)}
  <div class="seg small-seg">
    <button class="${!ui.listOnlyWork ? 'on' : ''}" data-act="list-all">Toate zilele</button>
    <button class="${ui.listOnlyWork ? 'on' : ''}" data-act="list-work">Doar serviciu</button>
  </div>
  ${hoursCard(y, m)}
  <div class="rows" style="margin-top:14px">${rows.join('') || '<div class="empty-line">Nicio tură în luna asta.</div>'}</div>
  <button class="btn ghost wide" data-act="ics-month">${ic('down')} Pune luna în calendarul telefonului (.ics)</button>`;
}

/* ───────────── NOTIȚE ───────────── */
function addNote(k, text) {
  text = String(text || '').trim(); if (!text || !k) return false;
  (S.notes[k] ||= []).push({ id: newId(), text, c: Date.now() }); save(); return true;
}
function delNote(k, id) { S.notes[k] = (S.notes[k] || []).filter(n => n.id !== id); if (!S.notes[k].length) delete S.notes[k]; save(); }
const timeOf = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function noteCard(k, n, extra = '') {
  return `<div class="note-card"><p>${esc(n.text)}</p><div class="nc-foot"><span>${timeOf(n.c)}${extra}</span><button data-act="note-del" data-k="${k}" data-id="${n.id}" aria-label="Șterge notița">${ic('trash')}</button></div></div>`;
}
function notesOfDay(k) {
  const list = S.notes[k] || [];
  return list.length ? `<div class="notes-day">${list.map(n => noteCard(k, n)).join('')}</div>` : '';
}
function notesList() {
  const q = fold(ui.noteQ || '').toLowerCase();
  const days = Object.keys(S.notes).filter(k => S.notes[k]?.length).sort().reverse();
  const out = [];
  for (const k of days) {
    const list = S.notes[k].filter(n => !q || fold(n.text).toLowerCase().includes(q));
    if (!list.length) continue;
    const t = typeById(S.shifts[k]);
    const pats = dayInfo(k).partners?.length ? ' · cu ' + dayInfo(k).partners.map(esc).join(', ') : '';
    out.push(`<section class="nday" style="--c:${t ? t.color : '#5B6B8C'}">
      <button class="nday-head" data-day="${k}"><span class="date-serif">${esc(longDate(k))}</span>${t ? `<span class="nd-code">${esc(t.code)}</span>` : ''}${ic('right')}</button>
      ${list.map(n => noteCard(k, n, pats)).join('')}
    </section>`);
  }
  return out.join('') || `<div class="empty-line center">${q ? 'Nicio notiță găsită.' : 'Încă nu ai notițe. Scrie prima mai sus.'}</div>`;
}
function viewNotes() {
  const k = ui.noteDay || todayKey(); const t = typeById(S.shifts[k]);
  const total = Object.values(S.notes).reduce((a, l) => a + l.length, 0);
  return `<div class="page-head"><div class="eyebrow">Jurnal de serviciu</div><h1 class="h-title">Notițe</h1></div>
  <section class="block compose" style="--c:${t ? t.color : '#5B9BFF'}">
    <div class="cp-day">
      <label class="cp-date">${ic('cal')}<span class="date-serif">${esc(longDate(k))}</span><input type="date" id="note-date" value="${k}" aria-label="Ziua notiței"></label>
      ${t ? `<span class="nd-code">${esc(t.code)} · ${esc(t.name)}</span>` : ''}
    </div>
    <form class="note-add big" data-k="${k}"><textarea class="field note" name="text" rows="4" placeholder="Ce vrei să ții minte despre ziua asta?" maxlength="2000"></textarea>
    <button class="btn primary wide">${ic('check')} Salvează notița</button></form>
  </section>
  ${total ? `<div class="search">${ic('search')}<input id="note-search" value="${esc(ui.noteQ || '')}" placeholder="Caută în ${total} notițe…" autocomplete="off"></div>` : ''}
  <div id="notes-list">${notesList()}</div>`;
}

/* ───────────── DAY SHEET ───────────── */
function openDay(k) {
  const render1 = () => {
    const t = typeById(S.shifts[k]); const info = dayInfo(k);
    const orig = 'orig' in info ? typeById(info.orig) : null;
    const partners = info.partners || [];
    const sugg = recentPartners().filter(p => !partners.includes(p)).slice(0, 8);
    return `<div class="sheet-head" style="--c:${t ? t.color : '#5B6B8C'}">
      <div><div class="eyebrow">${k === todayKey() ? 'Azi' : 'Ziua'}</div><h3 class="date-serif">${esc(longDate(k))}</h3>
      <div class="muted small">${t ? `${esc(t.name)}${t.start ? ' · ' + timeLabel(t) : ''}` : 'Neplanificat'}</div>
      ${holidayName(k) ? `<div class="hol-line">★ ${esc(holidayName(k))}</div>` : ''}</div>
      <button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button>
    </div>
    <div class="sheet-body">
      <div class="sec-label">Tura</div>
      <div class="type-pick">
        ${S.types.map(x => `<button class="tp ${t && t.id === x.id ? 'on' : ''}" data-set-type="${x.id}" style="--c:${x.color}"><b>${esc(x.code)}</b><span>${esc(x.name)}</span>${x.start ? `<small>${x.start}–${x.end}</small>` : ''}</button>`).join('')}
        <button class="tp ${!t ? 'on' : ''}" data-set-type="" style="--c:#33405c"><b>—</b><span>Nimic</span></button>
      </div>
      ${'orig' in info && isSwapped(k) ? `<div class="swap-box">
        <div class="sw-top"><span class="swap-chip">⇄ Schimb de tură</span><span class="muted small">în planificare: <b>${orig ? esc(orig.name) : 'nimic'}</b></span></div>
        <input class="field" data-field="swapWith" value="${esc(info.swapWith || '')}" placeholder="Cu cine ai făcut schimb? (opțional)" maxlength="60">
        <button class="link" data-act="restore">Revino la tura din planificare</button>
      </div>` : ''}

      ${isForced(k) ? `<div class="force-box"><span class="force-chip">Forțare</span><span>${esc(forcedNote(k))}</span></div>` : ''}
      ${t && t.work ? `<div class="sec-label">Ore suplimentare</div>
      <div class="ot-row">
        <button class="ot-step" data-act="ot" data-d="-0.5" aria-label="Minus o jumătate de oră">−</button>
        <div class="ot-val"><b>${fmtH(info.extra || 0)}</b><span>ore în plus</span></div>
        <button class="ot-step" data-act="ot" data-d="0.5" aria-label="Plus o jumătate de oră">+</button>
        <div class="ot-quick">${[1, 2, 4].map(n => `<button data-act="ot" data-d="${n}">+${n} h</button>`).join('')}</div>
      </div>` : ''}

      <div class="sec-label">În patrulă cu</div>
      <div class="partners">
        ${partners.map((p, i) => `<span class="pchip">${esc(p)}<button data-act="p-del" data-i="${i}" aria-label="Scoate">${ic('x')}</button></span>`).join('')}
        <form class="p-add"><input name="p" placeholder="${partners.length ? 'Încă un coleg…' : 'Numele colegului…'}" maxlength="50" autocomplete="off"><button class="add-btn" aria-label="Adaugă">${ic('plus')}</button></form>
      </div>
      ${sugg.length ? `<div class="p-sugg">${sugg.map(p => `<button data-act="p-quick" data-p="${esc(p)}">+ ${esc(p)}</button>`).join('')}</div>` : ''}
      ${k !== todayKey() && (S.days[addDays(k, -1)]?.partners?.length) && !partners.length ? `<button class="link" data-act="p-copy">Aceiași colegi ca ieri</button>` : ''}

      <div class="sec-label">Task-uri</div>
      ${tasksHTML(k)}

      <div class="sec-label">Notițe</div>
      ${notesOfDay(k)}
      <form class="note-add" data-k="${k}"><textarea class="field note" name="text" rows="2" placeholder="Mașina, sectorul, ce s-a întâmplat…" maxlength="2000"></textarea><button class="add-btn" aria-label="Salvează notița">${ic('plus')}</button></form>
    </div>`;
  };
  openSheet(render1, sheet => {
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-set-type]');
      if (b) { setShift(k, b.dataset.setType || null); save(); repaint(); refreshBehind(); haptic(); return; }
      const a = e.target.closest('[data-act]'); if (!a) return;
      const info = dayInfo(k); const partners = [...(info.partners || [])];
      if (a.dataset.act === 'note-del') { delNote(k, a.dataset.id); repaint(); refreshBehind(); return; }
      if (a.dataset.act === 'ot') { const v = Math.max(0, Math.round(((dayInfo(k).extra || 0) + +a.dataset.d) * 2) / 2); setDay(k, { extra: v || null }); save(); repaint(); refreshBehind(); haptic(); return; }
      if (a.dataset.act === 'restore') { setShift(k, info.orig ?? null); setDay(k, { orig: null, swapWith: null }); save(); repaint(); refreshBehind(); }
      if (a.dataset.act === 'p-del') { partners.splice(+a.dataset.i, 1); setDay(k, { partners }); save(); repaint(); refreshBehind(); }
      if (a.dataset.act === 'p-quick') { partners.push(a.dataset.p); setDay(k, { partners }); save(); repaint(); refreshBehind(); }
      if (a.dataset.act === 'p-copy') { setDay(k, { partners: [...S.days[addDays(k, -1)].partners] }); save(); repaint(); refreshBehind(); }
    });
    sheet.addEventListener('submit', e => {
      if (e.target.matches('.note-add')) { e.preventDefault(); e.stopPropagation(); if (addNote(k, e.target.text.value)) { repaint(); refreshBehind(); } return; }
      if (!e.target.matches('.p-add')) return;
      e.preventDefault(); e.stopPropagation();
      const v = e.target.p.value.trim(); if (!v) return;
      const partners = [...(dayInfo(k).partners || [])];
      v.split(/\s*[,;]\s*/).filter(Boolean).forEach(p => { if (!partners.includes(p)) partners.push(p); });
      setDay(k, { partners }); save(); repaint(); refreshBehind();
      $('.p-add input', sheet)?.focus();
    });
    sheet.addEventListener('input', e => {
      const f = e.target.dataset.field; if (!f) return;
      setDay(k, { [f]: e.target.value }); save();
    });
    sheet.addEventListener('change', e => { if (e.target.dataset.field) refreshBehind(); });
  });
}

/* ───────────── sheet infra ───────────── */
let sheetRender = null;
function openSheet(renderFn, mount) {
  closeSheet(true);
  sheetRender = renderFn;
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-inner">${renderFn()}</div></div>`;
  document.documentElement.classList.add('locked');
  requestAnimationFrame(() => root.classList.add('open'));
  const sheet = $('.sheet', root);
  mount && mount(sheet);
  // drag down to close
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', e => { if ($('.sheet-inner', sheet).scrollTop <= 0 && e.target.closest('.grab, .sheet-head')) { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; } }, { passive: true });
  sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translate(-50%, ${dy}px)`; }, { passive: true });
  sheet.addEventListener('touchend', () => { if (y0 == null) return; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
}
function repaint() {
  const inner = $('#sheet-root .sheet-inner'); if (!inner || !sheetRender) return;
  const st = inner.scrollTop; inner.innerHTML = sheetRender(); inner.scrollTop = st;
}
function closeSheet(instant) {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  sheetRender = null;
  document.documentElement.classList.remove('locked');
  if (instant) { root.innerHTML = ''; root.classList.remove('open'); return; }
  root.classList.remove('open');
  setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 380);
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400);
}
function haptic() { try { navigator.vibrate && navigator.vibrate(8); } catch { /* */ } }
function confirmSheet(title, text, okLabel, onOk) {
  openSheet(() => `<div class="sheet-head"><div><h3>${esc(title)}</h3></div><button class="icon-btn" data-act="close">${ic('x')}</button></div>
    <div class="sheet-body"><p class="muted">${esc(text)}</p><div class="btn-row"><button class="btn ghost" data-act="close">Renunță</button><button class="btn danger" data-act="ok">${esc(okLabel)}</button></div></div>`,
    sheet => sheet.addEventListener('click', e => { if (e.target.closest('[data-act="ok"]')) { closeSheet(true); onOk(); } }));
}

/* ───────────── IMPORT ───────────── */
function defaultImpMonth() {
  const d = new Date(); return d.getDate() >= 20 ? shiftMonth(d.getFullYear(), d.getMonth(), 1) : { y: d.getFullYear(), m: d.getMonth() };
}
function imp() {
  if (!ui.imp) {
    const { y, m } = defaultImpMonth();
    ui.imp = { tab: 'photo', y, m, src: null, srcName: '', thumb: '', text: '', res: null, me: -1, qMe: S.prefName || '', geo: null, map: {}, over: {}, busy: null, rot: { pat: [], start: key(y, m, 1), months: 1 } };
  }
  return ui.imp;
}
const labelsOf = I => (I.res ? I.res.candidates.map(c => c.label) : []);
function pickNames() {
  const I = imp(); const L = labelsOf(I);
  if (L.length <= 1) { I.me = L.length ? 0 : -1; return; }
  const me = I.qMe ? matchNames(L, I.qMe) : [];
  I.me = me.length ? me[0] : -1;
}
function reparse() {
  const I = imp(); const ctx = { year: I.y, month: I.m };
  I.map = {}; I.over = {};
  if (!I.src) { I.res = null; return; }
  I.res = I.src.rows ? parseRows(I.src.rows, ctx) : parseText(I.src.text, ctx);
  pickNames();
}
function monthPicker(I) {
  const years = [I.y - 1, I.y, I.y + 1];
  return `<div class="mp">
    <select data-imp="m">${MONTHS.map((n, i) => `<option value="${i}" ${i === I.m ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <select data-imp="y">${years.map(y => `<option ${y === I.y ? 'selected' : ''}>${y}</option>`).join('')}</select>
  </div>`;
}
function viewImp() {
  const I = imp();
  const tabs = [['photo', 'camera', 'Poză'], ['file', 'file', 'Excel'], ['text', 'text', 'Text'], ['rot', 'loop', 'Rotație']];
  let body = '';
  if (I.tab === 'photo') {
    body = `<label class="drop ${I.thumb ? 'has-img' : ''}">
      <input type="file" id="photo-in" accept="image/*">
      ${I.thumb ? `<img class="thumb" src="${I.thumb}" alt="">` : `<span class="drop-ic">${ic('camera')}</span>`}
      <b>${I.thumb ? 'Altă poză' : 'Fă o poză sau alege din galerie'}</b>
      <span class="muted small">Poza cu toată planificarea (merge și întoarsă). Citesc tabelul celulă cu celulă, găsesc rândul tău și colegii care sunt în aceeași tură cu tine.</span>
    </label>
    ${I.busy ? `<div class="progress"><div class="pg-top"><span>${esc(I.busy.label)}</span><b>${Math.round(I.busy.p * 100)}%</b></div><div class="pg-bar"><i style="width:${Math.round(I.busy.p * 100)}%"></i></div></div>` : ''}`;
  } else if (I.tab === 'file') {
    body = `<label class="drop">
      <input type="file" id="file-in" accept=".xlsx,.xls,.xlsm,.ods,.csv,.txt,.tsv">
      <span class="drop-ic">${ic('file')}</span>
      <b>${I.srcName && !I.thumb ? esc(I.srcName) : 'Alege planificarea'}</b>
      <span class="muted small">Excel (.xlsx, .xls), .ods sau .csv — tabelul cu zilele 1…31 pe un rând și turele pe rândul fiecăruia.</span>
    </label>`;
  } else if (I.tab === 'text') {
    body = `<textarea class="field big-ta" id="imp-text" rows="7" placeholder="Lipește planificarea. Merge oricum:
1 S1
2 S2
3 L
— sau pe un rând: S1 S2 S3 L L N Z …
— sau copiat direct din Excel.">${esc(I.text)}</textarea>
    <button class="btn primary wide" data-act="imp-parse">${ic('check')} Citește textul</button>`;
  } else {
    const R = I.rot;
    body = `<p class="muted small">Construiește ciclul atingând turele în ordine (ex: S1 · S2 · S3 · L · L).</p>
      <div class="rot-pat">${R.pat.map((id, i) => { const t = typeById(id); return t ? `<button class="rp" data-act="rot-del" data-i="${i}" style="--c:${t.color}">${esc(t.code)}</button>` : ''; }).join('') || '<span class="muted small">Ciclul e gol</span>'}</div>
      <div class="rot-add">${S.types.map(t => `<button class="lg" data-rot-add="${t.id}" style="--c:${t.color}"><i></i>${esc(t.code)}</button>`).join('')}</div>
      <div class="rot-opts">
        <label>Prima zi a ciclului<input type="date" class="field" data-rot="start" value="${R.start}"></label>
        <label>Câte luni<select class="field" data-rot="months">${[1, 2, 3, 6].map(n => `<option ${n === R.months ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <button class="btn primary wide" data-act="rot-go" ${R.pat.length ? '' : 'disabled'}>${ic('loop')} Generează</button>`;
  }
  return `<div class="page-head"><div class="eyebrow">Planificare</div><h1 class="h-title">Încarcă luna</h1></div>
  <div class="seg seg4">${tabs.map(([v, i, l]) => `<button class="${I.tab === v ? 'on' : ''}" data-imp-tab="${v}">${ic(i)} ${l}</button>`).join('')}</div>
  ${I.tab !== 'rot' ? `<div class="mp-row"><span class="muted small">Luna planificării</span>${monthPicker(I)}</div>` : ''}
  <section class="block">${body}</section>
  <div id="preview">${I.tab !== 'rot' ? previewHTML() : ''}</div>`;
}

function nameDyn(I, which) {
  const L = labelsOf(I);
  const q = I.qMe, sel = I.me;
  const hits = q ? matchNames(L, q) : [];
  const exact = sel >= 0 && fold(L[sel]).toLowerCase() === fold(q).toLowerCase();
  const show = q && !exact ? hits.slice(0, 6) : [];
  return `<div class="nb-found">${sel >= 0 ? `<span class="muted small">Rândul găsit:</span> <b>${esc(L[sel])}</b>` : q ? '<span class="warn-t small">Nu găsesc numele în planificare</span>' : ''}</div>
    ${show.length > 1 || (show.length === 1 && show[0] !== sel) ? `<div class="nb-sugg">${show.map(i => `<button data-pick-name="${which}" data-i="${i}" class="${i === sel ? 'on' : ''}">${esc(L[i])}</button>`).join('')}</div>` : ''}
    ${q && !hits.length && sel < 0 ? `<div class="nb-all"><span class="muted small">Alege rândul tău din ce am citit:</span>${L.map((l, i) => `<button data-pick-name="${which}" data-i="${i}"><b>${esc(l)}</b><span>${I.res.candidates[i].entries.slice(0, 8).map(e => esc(e.raw)).join(' ')}</span></button>`).join('')}</div>` : ''}`;
}
function nameBox(I, which) {
  const q = I.qMe, sel = I.me;
  return `<div class="namebox" data-nb="${which}">
    <label class="nb-label">${which === 'me' ? 'Numele tău' : 'Coleg de patrulă <span class="muted">(opțional)</span>'}</label>
    <div class="nb-input ${sel >= 0 ? 'ok' : q ? 'bad' : ''}">${ic(which === 'me' ? 'user' : 'users')}
      <input data-name="${which}" value="${esc(q)}" placeholder="${which === 'me' ? 'ex: Bet sau Beteringhe' : 'primele litere din nume'}" autocomplete="off" autocapitalize="words" spellcheck="false">
      <span class="nb-ok">${ic('check')}</span></div>
    <div class="nb-dyn">${nameDyn(I, which)}</div>
  </div>`;
}
function updateNames() {
  const I = imp();
  for (const w of ['me']) {
    const box = $(`[data-nb="${w}"]`); if (!box) continue;
    const q = I.qMe, sel = I.me;
    $('.nb-input', box).className = `nb-input ${sel >= 0 ? 'ok' : q ? 'bad' : ''}`;
    $('.nb-dyn', box).innerHTML = nameDyn(I, w);
  }
  const b = $('#pv-body'); if (b) b.innerHTML = previewBody();
}

function resolveEntries(c) {
  return c.entries.map(e => ({ ...e, r: e.raw === '?' ? { unread: true, raw: '?' } : resolveToken(e.raw, S.types, S.aliases) }));
}
function idOfResolved(I, r) {
  if (!r || r.unread) return null;
  if (!r.unknown) return r.id;
  const mv = I.map[r.raw] ?? 'new';
  return mv === 'skip' ? null : mv === 'new' ? `new:${r.raw}` : mv;
}
function finalId(I, e) {
  if (e.key in I.over) return I.over[e.key] || null;
  return idOfResolved(I, e.r);
}
const NOT_PERSON = /SCHIMB|LIBER|TOTAL|NUMELE|PRENUMELE|^\s*(CO|CM|COS|L)\s*$|^Rândul/i;
const isPerson = label => !NOT_PERSON.test(label) && (fold(label).match(/[a-z]{3,}/gi) || []).length >= 2;
/** Everyone else in the table who has the same work shift as me, per day → { key: [names] } */
function crewByDay(I) {
  const out = {};
  if (I.me < 0) return out;
  const R = I.res; if (!R || R.candidates.length < 2) return out;
  const mine = resolveEntries(R.candidates[I.me]);
  const others = R.candidates.map((c, i) => ({ c, i })).filter(({ c, i }) => i !== I.me && isPerson(c.label))
    .map(({ c }) => ({ name: prettyName(c.label), by: Object.fromEntries(resolveEntries(c).map(e => [e.key, e])) }));
  for (const e of mine) {
    const a = finalId(I, e); const t = typeById(a);
    if (!a || (t && !(t.work && t.start))) continue;
    const names = others.filter(o => o.by[e.key] && idOfResolved(I, o.by[e.key].r) === a).map(o => o.name);
    if (names.length) out[e.key] = names;
  }
  return out;
}
const titleCase = s => s.toLowerCase().replace(/(^|[\s-])([a-zăâîșț])/g, (m, p, c) => p + c.toUpperCase());

function previewHTML() {
  const I = imp(); const R = I.res;
  if (!R) return '';
  if (!R.candidates.length) return `<div class="block warn">Nu am găsit ture în ce ai încărcat. ${I.thumb ? 'Încearcă o poză mai apropiată și dreaptă, doar cu tabelul, cu lumină bună.' : 'Verifică luna sau trimite-mi un exemplu de planificare și adaptez citirea.'}</div>`;
  const multi = R.candidates.length > 1;
  const names = multi ? `<section class="block names">
      <div class="block-head"><h2>Cine ești în tabel?</h2><span class="tag">${R.candidates.length} rânduri</span></div>
      ${nameBox(I, 'me')}
    </section>` : '';
  return `${names}<div id="pv-body">${previewBody()}</div>`;
}
function previewBody() {
  const I = imp(); const R = I.res;
  if (I.me < 0) return `<p class="muted small center">Scrie primele litere din numele tău ca să-ți văd turele.</p>`;
  const c = R.candidates[I.me];
  const resolved = resolveEntries(c);
  const unknown = [...new Map(resolved.filter(e => e.r && e.r.unknown && !(e.key in I.over)).map(e => [e.r.raw, e.r])).values()];
  const crew = crewByDay(I);
  const together = new Set(Object.keys(crew));
  const mapRows = unknown.map(u => {
    const v = I.map[u.raw] ?? 'new';
    return `<div class="map-row"><span class="raw">${esc(u.raw)}</span>${ic('right')}
      <select data-map="${esc(u.raw)}"><option value="new" ${v === 'new' ? 'selected' : ''}>Tip nou: ${esc(u.suggest.name)}</option>${S.types.map(t => `<option value="${t.id}" ${v === t.id ? 'selected' : ''}>${esc(t.code)} · ${esc(t.name)}</option>`).join('')}<option value="skip" ${v === 'skip' ? 'selected' : ''}>Ignoră</option></select></div>`;
  }).join('');
  const byMonth = {};
  for (const e of resolved) (byMonth[e.key.slice(0, 7)] ||= []).push(e);
  if (!Object.keys(byMonth).length) byMonth[key(I.y, I.m, 1).slice(0, 7)] = [];
  const grids = Object.entries(byMonth).slice(0, 3).map(([mk, es]) => {
    const [y, m] = mk.split('-').map(Number); const lead = monIndex(new Date(y, m - 1, 1));
    const map = Object.fromEntries(es.map(e => [e.key, e]));
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<i></i>';
    for (let d = 1; d <= daysIn(y, m - 1); d++) {
      const k = key(y, m - 1, d); const e = map[k] || { key: k, r: null };
      const id = finalId(I, e);
      const t = id && id.startsWith('new:') ? { color: '#FFB65C', code: id.slice(4, 8) } : typeById(id);
      const unread = !(k in I.over) && e.r && e.r.unread;
      cells += `<button data-pv="${k}" class="${k in I.over ? 'edited' : ''} ${together.has(k) ? 'mate' : ''} ${unread ? 'unread' : ''}" style="--c:${t ? t.color : 'transparent'}"><em>${d}</em>${t ? esc(String(t.code).slice(0, 4)) : unread ? '?' : ''}</button>`;
    }
    return `<div class="pv"><div class="pv-title">${MONTHS[m - 1]} ${y}</div><div class="pv-dow">${DOW_MON.map(d => `<b>${d}</b>`).join('')}</div><div class="pv-grid">${cells}</div></div>`;
  }).join('');
  const keys = new Set([...resolved.map(e => e.key), ...Object.keys(I.over)]);
  const all = new Map(resolved.map(e => [e.key, e]));
  const cnt = [...keys].filter(k => finalId(I, all.get(k) || { key: k, r: null })).length;
  return `<section class="block">
    <div class="block-head"><h2>Turele tale</h2><span class="tag">${cnt} zile</span></div>
    ${grids}
    ${(() => { const u = resolved.filter(e => e.r && e.r.unread && !(e.key in I.over)).length; return u ? `<div class="unread-box">${u} ${u === 1 ? 'zi nu a putut fi citită' : 'zile nu au putut fi citite'} (marcate cu ?). Atinge-le și alege tura — îți arăt celula din poză.</div>` : ''; })()}
    <p class="muted small">Atinge o zi ca s-o corectezi${I.geo ? ' — îți arăt și celula din poză' : ''}.</p>
    ${I.geo ? photoStrip(I, c) : ''}
    ${crewSummary(crew)}
    ${unknown.length ? `<div class="sec-label">Coduri noi găsite</div><p class="muted small">Spune-mi ce înseamnă — țin minte pentru lunile următoare.</p><div class="maps">${mapRows}</div>` : ''}
    <button class="btn primary wide" data-act="imp-apply">${ic('check')} Aplică planificarea</button>
    <p class="muted small center">Se înlocuiește doar luna asta. Lunile trecute, task-urile, colegii și notițele rămân.</p>
  </section>`;
}
function geoRow(I, c) {
  if (!I.geo || !I.src?.rows) return -1;
  const i = I.src.rows.findIndex((r, j) => j > 0 && fold(r[0]) && fold(r[0]) === fold(c.label));
  return i > 0 ? i - 1 : -1;
}
function cellBox(I, k) {
  const R = I.res; const c = R?.candidates[I.me]; if (!c) return null;
  const r = geoRow(I, c); if (r < 0) return null;
  const d = +k.slice(8); const col = I.geo.dayCols[d - 1];
  return col == null ? null : I.geo.boxes[r][col];
}
function photoStrip(I, c) {
  const r = geoRow(I, c); if (r < 0) return '';
  const g = I.geo, row = g.boxes[r];
  const n = Math.min(g.dayCols.length, daysIn(I.y, I.m));
  const b0 = row[g.dayCols[0]], b1 = row[g.dayCols[n - 1]];
  const url = cropURL(g, b0.x0 - 2, Math.min(b0.y0, b1.y0) - 3, b1.x1 + 2, Math.max(b0.y1, b1.y1) + 3, 1.4);
  return `<div class="strip-photo"><div class="sec-label">Rândul tău din poză — compară</div>
    <div class="sp-scroll"><div class="sp-nums">${Array.from({ length: n }, (_, i) => `<span style="left:${((row[g.dayCols[i]].x0 + row[g.dayCols[i]].x1) / 2 - b0.x0 + 2) * 1.4}px">${i + 1}</span>`).join('')}</div><img src="${url}" alt="Rândul tău din poză"></div></div>`;
}
function crewSummary(crew) {
  const keys = Object.keys(crew); if (!keys.length) return '';
  const count = new Map(); for (const k of keys) for (const n of crew[k]) count.set(n, (count.get(n) || 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]);
  return `<div class="crew"><div class="sec-label">Colegi în aceeași tură — îi adaug automat la „În patrulă cu”</div>
    <div class="crew-list">${top.map(([n, c]) => `<span class="crew-chip"><b>${esc(titleCase(n))}</b><em>${c} ${c === 1 ? 'tură' : 'ture'}</em></span>`).join('')}</div></div>`;
}
function refreshPreview() { const b = $('#pv-body'); if (b) b.innerHTML = previewBody(); else { const p = $('#preview'); if (p) p.innerHTML = previewHTML(); } }

function pvPick(k) {
  const I = imp();
  const bx = cellBox(I, k);
  const crop = bx ? cropURL(I.geo, bx.x0 - (bx.x1 - bx.x0) * 0.6, bx.y0 - (bx.y1 - bx.y0) * 0.3, bx.x1 + (bx.x1 - bx.x0) * 0.6, bx.y1 + (bx.y1 - bx.y0) * 0.3, 3) : '';
  openSheet(() => `<div class="sheet-head"><div><div class="eyebrow">Corectează</div><h3 class="date-serif">${esc(longDate(k))}</h3></div><button class="icon-btn" data-act="close">${ic('x')}</button></div>
    <div class="sheet-body">${crop ? `<div class="cell-crop"><img src="${crop}" alt="Celula din poză"><span>Așa scrie în poză</span></div>` : ''}<div class="type-pick">${S.types.map(x => `<button class="tp" data-pv-set="${x.id}" style="--c:${x.color}"><b>${esc(x.code)}</b><span>${esc(x.name)}</span></button>`).join('')}
    <button class="tp" data-pv-set="" style="--c:#33405c"><b>—</b><span>Nimic</span></button></div></div>`,
  sheet => sheet.addEventListener('click', e => { const b = e.target.closest('[data-pv-set]'); if (!b) return; I.over[k] = b.dataset.pvSet; closeSheet(); refreshPreview(); }));
}

// "Ag. sef Beteringhe Felix-Andrei" → "Beteringhe Felix-Andrei"
function prettyName(label) {
  const t = String(label).split(/\s+/).filter(w => !/^(ag|ags|agent|asp|aspirant|sef|pr|principal|insp|inspector|sinsp|subinsp|subinspector|comisar|cms|asist|ofiter|subof|sg|sgt|sergent|cap|cpl|frt|plt|maistru|m|mm|lt|slt|cpt|nr|crt|\d+)\.?$/i.test(fold(w)));
  return titleCase(t.join(' ') || label);
}

function applyImport() {
  const I = imp(); const R = I.res; if (!R || I.me < 0) return;
  const c = R.candidates[I.me];
  const resolved = resolveEntries(c);
  const crew = crewByDay(I);
  const created = {};
  const keys = new Set([...resolved.map(e => e.key), ...Object.keys(I.over)]);
  const months = new Set([...keys].map(k => k.slice(0, 7)));
  if (R.kind !== 'list') for (const mk of months) for (const k of Object.keys(S.shifts)) if (k.startsWith(mk)) delete S.shifts[k];
  for (const e of resolved) if (e.r && e.r.unknown) {
    const mv = I.map[e.r.raw] ?? 'new';
    if (mv === 'skip') continue;
    if (mv === 'new' && !created[e.r.raw]) { const nt = { id: 'T' + newId(), ...e.r.suggest, color: nextColor() }; S.types.push(nt); created[e.r.raw] = nt.id; }
    S.aliases[e.r.raw] = mv === 'new' ? created[e.r.raw] : mv;
  }
  let n = 0;
  const all = new Map(resolved.map(e => [e.key, e]));
  for (const k of keys) {
    let id = finalId(I, all.get(k) || { key: k, r: null });
    if (id && id.startsWith('new:')) id = created[id.slice(4)];
    if (!id) continue;
    S.shifts[k] = id; n++;
    if ('orig' in dayInfo(k)) setDay(k, { orig: null, swapWith: null });
    if (crew[k]) { const p = [...(dayInfo(k).partners || [])]; for (const nm of crew[k]) if (!p.includes(nm)) p.push(nm); setDay(k, { partners: p }); }
  }
  if (R.candidates.length > 1) S.prefName = I.qMe.trim() || c.label;
  save();
  const mk = [...months].sort()[0] || key(I.y, I.m, 1).slice(0, 7);
  const [y, m] = mk.split('-').map(Number);
  ui.cal = { y, m: m - 1 };
  ui.imp = null;
  const nCrew = Object.keys(crew).length;
  toast(`Gata — ${n} zile${nCrew ? ` · colegi în ${nCrew} ture` : ''}`);
  go('cal');
}

async function loadXLSX() {
  if (window.XLSX) return window.XLSX;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Nu am putut încărca cititorul de Excel')); document.head.appendChild(s); });
  return window.XLSX;
}
function sheetRows(XLSX, ws) {
  if (!ws || !ws['!ref']) return [];
  const rg = XLSX.utils.decode_range(ws['!ref']); const rows = [];
  for (let r = rg.s.r; r <= Math.min(rg.e.r, rg.s.r + 400); r++) {
    const row = [];
    for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 80); c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      let v = '';
      if (cell) {
        if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
          const p = XLSX.SSF.parse_date_code(cell.v);
          const pd = n => String(n).padStart(2, '0');
          v = p.y < 1900 ? `${pd(p.H)}:${pd(p.M)}` : `${p.y}-${pd(p.m)}-${pd(p.d)}`;
        } else if (cell.t === 'n') v = String(Math.round(cell.v * 100) / 100);
        else if (cell.t === 'b') v = '';
        else v = cell.w ?? String(cell.v ?? '');
      }
      row.push(v);
    }
    rows.push(row);
  }
  return rows;
}
function afterLoad(srcText) {
  const I = imp();
  const det = detectMonth(srcText);
  if (det) { I.m = det.month; if (det.year) I.y = det.year; }
  reparse();
  render(0);
  requestAnimationFrame(() => {
    $('#preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
async function handleFile(file) {
  const I = imp();
  I.srcName = file.name; I.thumb = ''; I.geo = null;
  try {
    if (/\.(csv|txt|tsv)$/i.test(file.name)) {
      const text = await file.text();
      I.src = { text }; afterLoad(`${file.name} ${text.slice(0, 600)}`); return;
    }
    toast('Citesc fișierul…');
    const XLSX = await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    let best = null;
    for (const name of wb.SheetNames.slice(0, 15)) {
      const r = sheetRows(XLSX, wb.Sheets[name]);
      const res = parseRows(r, { year: I.y, month: I.m });
      const score = res.candidates.reduce((a, c) => Math.max(a, c.entries.length), 0) + (res.kind === 'grid' ? 5 : 0);
      if (!best || score > best.score) best = { name, rows: r, score };
    }
    const rows = best ? best.rows : [];
    I.src = { rows };
    afterLoad(`${file.name} ${best ? best.name : ''} ${rows.slice(0, 8).flat().join(' ')}`);
  } catch (err) {
    toast(err.message || 'Fișierul nu a putut fi citit');
  }
}
async function handlePhoto(file) {
  const I = imp();
  I.srcName = file.name; I.res = null; I.src = null;
  if (I.thumb) URL.revokeObjectURL(I.thumb);
  I.thumb = URL.createObjectURL(file);
  I.busy = { p: 0, label: 'Pregătesc poza' };
  render(0);
  let last = 0;
  try {
    const res = await photoToTable(file, (p, label) => {
      I.busy = { p, label };
      if (Date.now() - last < 120 && p < 1) return; last = Date.now();
      const bar = $('.pg-bar i'); const lab = $('.pg-top span'); const pct = $('.pg-top b');
      if (bar) { bar.style.width = `${Math.round(p * 100)}%`; lab.textContent = label; pct.textContent = `${Math.round(p * 100)}%`; }
    });
    I.busy = null;
    I.src = { rows: res.rows }; I.geo = res.geo;
    afterLoad('');
  } catch (err) {
    I.busy = null; render(0);
    toast(err.message || 'Nu am putut citi poza');
  }
}

/* ───────────── SETTINGS ───────────── */
function openSettings() {
  const renderS = () => `<div class="sheet-head"><div><div class="eyebrow">Setări</div><h3>Ture și date</h3></div><button class="icon-btn" data-act="close">${ic('x')}</button></div>
  <div class="sheet-body">
    <div class="sec-label">Tipuri de tură</div>
    <div class="types">
      ${S.types.map(t => `<div class="type-ed" data-tid="${t.id}" style="--c:${t.color}">
        <button class="swatch" data-act="t-color" aria-label="Schimbă culoarea"></button>
        <div class="te-fields">
          <div class="te-row"><input class="field te-code" data-tf="code" value="${esc(t.code)}" maxlength="6" aria-label="Cod"><input class="field" data-tf="name" value="${esc(t.name)}" maxlength="40" aria-label="Nume"></div>
          <div class="te-row"><input class="field" type="time" data-tf="start" value="${t.start}" aria-label="Început"><span class="muted">–</span><input class="field" type="time" data-tf="end" value="${t.end}" aria-label="Sfârșit">
          <label class="tg"><input type="checkbox" data-tf="work" ${t.work ? 'checked' : ''}><span>Serviciu</span></label></div>
        </div>
        <button class="icon-btn subtle" data-act="t-del" aria-label="Șterge tipul">${ic('trash')}</button>
      </div>`).join('')}
    </div>
    <button class="btn ghost wide" data-act="t-add">${ic('plus')} Tip nou de tură</button>

    <div class="sec-label">Calendar</div>
    <button class="btn ghost wide" data-act="ics-all">${ic('down')} Exportă toate turele în calendarul telefonului (.ics)</button>

    <div class="sec-label">Backup</div>
    <div class="btn-row">
      <button class="btn ghost" data-act="bk-out">${ic('down')} Salvează backup</button>
      <label class="btn ghost">${ic('up')} Restaurează<input type="file" accept=".json,application/json" data-act="bk-in" hidden></label>
    </div>
    <p class="muted small">Datele stau doar pe telefonul tău. Pe iPhone, aplicația de pe ecranul principal are memorie separată de Safari — fă backup înainte s-o ștergi.</p>
    <div class="sec-label">Zona periculoasă</div>
    <button class="btn danger-ghost wide" data-act="wipe-month">Golește turele din ${MONTHS[ui.cal.m]} ${ui.cal.y}</button>
    <p class="muted small center ver">One Ass To Risk · v1</p>
  </div>`;
  openSheet(renderS, sheet => {
    sheet.addEventListener('input', e => {
      const f = e.target.dataset.tf; if (!f) return;
      const t = typeById(e.target.closest('[data-tid]').dataset.tid); if (!t) return;
      t[f] = f === 'work' ? e.target.checked : e.target.value; save();
    });
    sheet.addEventListener('change', e => {
      if (e.target.dataset.tf) refreshBehind();
      if (e.target.dataset.act === 'bk-in' && e.target.files[0]) {
        e.target.files[0].text().then(txt => { replaceState(JSON.parse(txt)); closeSheet(); go(ui.view); toast('Backup restaurat'); }).catch(err => toast(err.message || 'Backup invalid'));
      }
    });
    sheet.addEventListener('click', e => {
      const a = e.target.closest('[data-act]'); if (!a) return;
      const row = a.closest('[data-tid]'); const t = row && typeById(row.dataset.tid);
      switch (a.dataset.act) {
        case 't-color': { const i = PALETTE.indexOf(t.color); t.color = PALETTE[(i + 1) % PALETTE.length]; save(); repaint(); refreshBehind(); break; }
        case 't-add': S.types.push({ id: 'T' + newId(), name: 'Tură nouă', code: 'T', start: '', end: '', color: nextColor(), work: true }); save(); repaint(); break;
        case 't-del': {
          const used = Object.values(S.shifts).filter(v => v === t.id).length;
          const doIt = () => { S.types = S.types.filter(x => x.id !== t.id); for (const [k, v] of Object.entries(S.shifts)) if (v === t.id) delete S.shifts[k]; for (const [a2, v] of Object.entries(S.aliases)) if (v === t.id) delete S.aliases[a2]; save(); refreshBehind(); openSettings(); };
          if (used) confirmSheet('Șterg tipul?', `„${t.name}” apare în ${used} zile. Zilele acelea rămân goale.`, 'Șterge', doIt); else doIt();
          break;
        }
        case 'ics-all': downloadICS(Object.keys(S.shifts).concat(Object.keys(S.tasks)), 'one-ass-to-risk.ics'); break;
        case 'bk-out': download(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), `one-ass-to-risk-backup-${todayKey()}.json`); break;
        case 'wipe-month': {
          const mk = key(ui.cal.y, ui.cal.m, 1).slice(0, 7);
          confirmSheet('Golești luna?', `Șterg turele din ${MONTHS[ui.cal.m]} ${ui.cal.y}. Task-urile și notele rămân.`, 'Golește', () => { for (const k of Object.keys(S.shifts)) if (k.startsWith(mk)) delete S.shifts[k]; save(); go(ui.view, { noAnim: true }); toast('Luna a fost golită'); });
          break;
        }
      }
    });
  });
}

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function downloadICS(keys, name) {
  const uniq = [...new Set(keys)].sort();
  if (!uniq.length) { toast('Nu ai ture de exportat'); return; }
  download(new Blob([buildICS(S, uniq)], { type: 'text/calendar' }), name);
}

/* ───────────── events ───────────── */
function bind() {
  document.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]'); if (tab) { go(tab.dataset.tab); return; }
    const tg = e.target.closest('[data-tab-go]'); if (tg) { go(tg.dataset.tabGo); return; }
    if (e.target.closest('#sheet-root')) { if (e.target.closest('[data-act="close"]')) closeSheet(); return; }

    const otq = e.target.closest('[data-act="ot-quick"]');
    if (otq) { openDay(otq.dataset.k); setTimeout(() => $('.ot-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 420); return; }
    const day = e.target.closest('[data-day]');
    if (day) {
      if (ui.view === 'cal' && ui.paint != null && day.classList.contains('cell')) {
        setShift(day.dataset.day, ui.paint || null); save(); haptic();
        const t = typeById(ui.paint);
        day.style.setProperty('--c', t ? t.color : 'transparent');
        day.classList.toggle('has', !!t);
        $('.c-code', day).textContent = t ? t.code : '·'; $('.c-code', day).classList.toggle('ghost', !t);
        day.classList.remove('pop'); void day.offsetWidth; day.classList.add('pop');
        return;
      }
      openDay(day.dataset.day); return;
    }
    const p = e.target.closest('[data-paint]');
    if (p) { if (ui.paint != null) { ui.paint = p.dataset.paint; render(0); } return; }
    const it = e.target.closest('[data-imp-tab]'); if (it) { imp().tab = it.dataset.impTab; render(0); return; }
    const pn = e.target.closest('[data-pick-name]');
    if (pn) { const I = imp(); const w = pn.dataset.pickName; const i = +pn.dataset.i; const lab = I.res.candidates[i].label; I.qMe = prettyName(lab); I.me = i; I.over = {}; const inp = $(`[data-name="${w}"]`); if (inp) inp.value = I.qMe; updateNames(); haptic(); return; }
    const pv = e.target.closest('[data-pv]'); if (pv) { pvPick(pv.dataset.pv); return; }
    const ra = e.target.closest('[data-rot-add]'); if (ra) { imp().rot.pat.push(ra.dataset.rotAdd); render(0); return; }

    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'settings') openSettings();
    if (act === 'note-del') { delNote(a.dataset.k, a.dataset.id); $('#notes-list').innerHTML = notesList(); toast('Notița a fost ștearsă'); }
    if (act === 'mprev' || act === 'mnext') { const d = act === 'mprev' ? -1 : 1; ui.cal = shiftMonth(ui.cal.y, ui.cal.m, d); render(d); }
    if (act === 'paint') { ui.paint = ui.paint != null ? null : (S.types[0]?.id ?? ''); render(0); }
    if (act === 'list-all' || act === 'list-work') { ui.listOnlyWork = act === 'list-work'; render(0); }
    if (act === 'ics-month') { const { y, m } = ui.cal; const ks = Array.from({ length: daysIn(y, m) }, (_, i) => key(y, m, i + 1)); downloadICS(ks.filter(k => S.shifts[k] || S.tasks[k]?.length), `ture-${MONTHS[m]}-${y}.ics`); }
    if (act === 'imp-parse') { const I = imp(); I.text = $('#imp-text').value; I.src = { text: I.text }; I.srcName = ''; const det = detectMonth(I.text); if (det) { I.m = det.month; if (det.year) I.y = det.year; } reparse(); render(0); $('#preview')?.scrollIntoView({ behavior: 'smooth' }); }
    if (act === 'imp-apply') applyImport();
    if (act === 'rot-del') { imp().rot.pat.splice(+a.dataset.i, 1); render(0); }
    if (act === 'rot-go') {
      const R = imp().rot; const entries = rotation(R.pat, R.start, R.months);
      for (const e2 of entries) { S.shifts[e2.key] = e2.id; if ('orig' in dayInfo(e2.key)) setDay(e2.key, { orig: null, swapWith: null }); }
      save(); const [y, m] = R.start.split('-').map(Number); ui.cal = { y, m: m - 1 }; ui.imp = null;
      toast(`Gata — ${entries.length} zile generate`); go('cal');
    }
  });

  // tasks: delegated on document so they work in the view and in sheets
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act="task-toggle"],[data-act="task-del"]'); if (!a) return;
    e.stopPropagation();
    const k = a.dataset.k; const list = S.tasks[k] || [];
    const t = list.find(x => x.id === a.dataset.id); if (!t) return;
    if (a.dataset.act === 'task-toggle') { t.done = !t.done; haptic(); }
    else S.tasks[k] = list.filter(x => x !== t);
    if (!S.tasks[k]?.length) delete S.tasks[k];
    save();
    if (a.dataset.act === 'task-toggle') { const row = a.closest('.task'); row.classList.toggle('done', t.done); setTimeout(() => refreshTasks(k), 260); } else refreshTasks(k);
  }, true);
  document.addEventListener('submit', e => {
    const nf = e.target.closest('#view .note-add');
    if (nf) { e.preventDefault(); if (addNote(nf.dataset.k, nf.text.value)) { nf.text.value = ''; $('#notes-list').innerHTML = notesList(); toast('Notiță salvată'); haptic(); } else nf.text.focus(); return; }
    const f = e.target.closest('.task-add'); if (!f) return;
    e.preventDefault();
    const text = f.text.value.trim(); if (!text) { f.text.focus(); return; }
    const k = f.dataset.k;
    (S.tasks[k] ||= []).push({ id: newId(), text, time: f.time.value || '', done: false, c: Date.now() });
    save(); refreshTasks(k);
    const tf = $(`[data-tasks="${k}"] .task-add input[name=text]`, f.closest(".sheet") || document); tf && tf.focus();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'file-in' && el.files[0]) { handleFile(el.files[0]); el.value = ''; return; }
    if (el.id === 'note-date' && el.value) { ui.noteDay = el.value; const txt = $('#view .note-add textarea')?.value || ''; render(0); const ta = $('#view .note-add textarea'); if (ta) ta.value = txt; return; }
    if (el.id === 'photo-in' && el.files[0]) { handlePhoto(el.files[0]); el.value = ''; return; }
    const I = ui.imp;
    if (I && el.dataset.imp === 'm') { I.m = +el.value; reparse(); $('#preview').innerHTML = previewHTML(); }
    if (I && el.dataset.imp === 'y') { I.y = +el.value; reparse(); $('#preview').innerHTML = previewHTML(); }
    if (I && el.dataset.map != null) { I.map[el.dataset.map] = el.value; refreshPreview(); }
    if (I && el.dataset.rot) { I.rot[el.dataset.rot] = el.dataset.rot === 'months' ? +el.value : el.value; }
  });
  document.addEventListener('input', e => {
    const I = ui.imp;
    if (I && e.target.dataset.name) {
      const prevMe = I.me;
      I.qMe = e.target.value;
      pickNames(); if (I.me !== prevMe) I.over = {}; updateNames();
    }
    if (I && e.target.id === 'imp-text') I.text = e.target.value;
    if (e.target.id === 'note-search') { ui.noteQ = e.target.value; $('#notes-list').innerHTML = notesList(); }
  });

  // swipe months on calendar/list
  let sx = null, sy = null;
  $('#view').addEventListener('touchstart', e => { if (!['cal', 'list'].includes(ui.view)) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('#view').addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && e.target.closest('#cal, .rows')) { const d = dx < 0 ? 1 : -1; ui.cal = shiftMonth(ui.cal.y, ui.cal.m, d); render(d); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.view === 'azi' && !$('#sheet-root').innerHTML) render(0); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
}

/* ───────────── intro ───────────── */
function intro() {
  const el = $('#intro'); if (!el) return Promise.resolve();
  let seen = false; try { seen = sessionStorage.getItem('oatr:intro') === '1'; sessionStorage.setItem('oatr:intro', '1'); } catch { /* */ }
  if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.remove(); return Promise.resolve(); }
  $('.i-mark', el).innerHTML = mark('m-intro'); $('.i-banner', el).innerHTML = banner('b-intro'); $('.i-flag', el).innerHTML = flag('f-intro');
  el.classList.add('play');
  return new Promise(res => {
    const done = () => { if (el.classList.contains('out')) return; el.classList.add('out'); res(); setTimeout(() => el.remove(), 700); };
    setTimeout(done, 3100);
    el.addEventListener('click', done);
  });
}

/* ───────────── boot ───────────── */
shell();
bind();
go('azi', { noAnim: true });
intro().then(() => { $('#view').classList.add('enter-r'); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
