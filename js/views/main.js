import { merged } from '../validate.js';
import { storyRow } from './stories.js';
import { homeHub, liveCard, dutyHTML, openDay, planStats, kindOf, KINDS, legendHTML } from './hub.js';
import { isLeave, isFreeDay } from '../kinds.js';
import { canonical, samePeople, samePeopleLoose } from '../people.js';
// Acasă, Calendar, Detalii / Adăugare tură, Pontaj, Salariu, Rapoarte.
import { S, save, typeById, durationH, audit, newId } from '../store.js';
import { MONTHS, DOW, DOW_SHORT, DOW_MON, key, keyOf, parseKey, daysIn, addDays, monIndex, todayKey, shiftMonth, longDate } from '../dates.js';
import { monthNorm, dayInfo, shiftOf, spanOf, dayHours, isForced, restBefore, pontaj, recoveryBalance, holidayName, monthsWithData, swapOptions } from '../model.js';
import { calc, lei, STATUS } from '../salary.js';
import { bars, donut, legend, line, ring } from '../charts.js';
import { $, $$, esc, fmtH, toast, haptic, actions, ui, nav, openSheet, closeSheet, repaint, confirmSheet, busy, download, loadScript } from '../core.js';
import { ic, mark } from '../icons.js';
import { meritsSection } from './merits.js';
import { showCameo, shiftLine, myName } from './cameo.js';
import { fullName, setDay, setShift, isSwapped, timeLabel, status, dur, relDay, dShort, firstName, avatar, chip, pageHead, monthNav, empty, tasksHTML, noteCard, addNote, delNote, unread } from './shared.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const now = () => new Date();
const curYM = () => { const d = now(); return { y: d.getFullYear(), m: d.getMonth() }; };

/* ═════════════ ACASĂ ═════════════ */
export function viewHome() {
  const tk = todayKey(); const { y, m } = curYM();
  const st = status(); const p = pontaj(y, m); const sal = calc(y, m);
  const any = Object.keys(S.shifts).length > 0;
  const hello = firstName() ? `Salut, ${esc(firstName())}!` : 'Salut!';
  const role = [S.profile.functie, S.profile.grad].filter(Boolean).join(' · ') || 'Completează profilul';
  // next shift card
  let next;
  if (!any) {
    next = `<div class="next-card empty-next"><div class="nc-top"><span class="nc-label">${ic('cal')} Prima ta planificare</span></div>
      <p class="muted">Fă o poză planificării sau importă Excelul. Restul îl fac eu: calendar, ore, colegi și salariu.</p>
      <button class="btn primary" data-go="import">${ic('camera')} Încarcă planificarea</button></div>`;
  } else {
    const on = st.on; const sp = on ? st : st.next; const k = sp?.key;
    if (!sp) next = `<div class="next-card"><div class="nc-top"><span class="nc-label">${ic('cal')} Nicio tură viitoare</span></div><p class="muted">Încarcă luna următoare ca să-ți văd turele.</p></div>`;
    else {
      const s = shiftOf(k); const total = Math.max(0, (sp.e - sp.s) / 36e5 - s.brk / 60);
      const prog = on ? (Date.now() - sp.s) / (sp.e - sp.s) : 0;
      next = `<button class="next-card" data-go="tura/${k}" style="--c:${sp.t.color}">
        <div class="nc-top"><span class="nc-label">${ic(on ? 'zap' : 'cal')} ${on ? 'În tură acum' : 'Următoarea tură'}</span>
          <span class="pill ${on ? 'live' : 'ok'}">${on ? '<i class="live-dot"></i>În desfășurare' : 'Planificată'}</span></div>
        <div class="nc-date">${esc(relDay(k))}, ${dShort(k)} · <b>${s.start} – ${s.end}</b></div>
        <div class="nc-type">${esc(sp.t.name)} · ${fmtH(total)} ore${isForced(k) ? ' <span class="force-chip">Forțare</span>' : ''}</div>
        ${on ? `<div class="nc-prog"><i style="--p:${prog}"></i></div>` : ''}
        ${S.settings.countdown ? `<div class="nc-count"><span data-left="${(on ? sp.e : sp.s).getTime()}">${dur((on ? sp.e : sp.s) - Date.now())}</span> ${on ? 'până la final' : 'până începe'}</div>` : ''}
      </button>`;
    }
  }
  const pctNorm = p.norm.hours ? p.worked / p.norm.hours : 0;
  const stats = `<div class="stat-grid">
    <button class="stat" data-go="pontaj">${ring(pctNorm, { size: 46, stroke: 5, label: ic('clock') })}<b><span data-count="${p.worked}" data-fmt="h">0</span> h</b><span>Ore lucrate în ${MONTHS[m]}</span></button>
    <button class="stat" data-go="cal"><span class="stat-ic blue">${ic('cal')}</span><b data-count="${p.shifts}">0</b><span>Ture luna aceasta</span></button>
    <button class="stat" data-go="cal"><span class="stat-ic green">${ic('palm')}</span><b data-count="${p.freeDays + p.recDays}">0</b><span>Zile libere</span></button>
    <button class="stat money" data-go="salariu"><span class="stat-ic gold">${ic('wallet')}</span>${sal.hasProfile ? `<b><span data-count="${sal.card}" data-fmt="lei">0</span> <small>lei</small></b><span>Îți intră în cont</span>` : `<b class="sm">Scanează fluturașul</b><span>pentru estimare</span>`}</button>
  </div>`;
  const quick = [['schimb', 'swap', 'Schimb de tură'], ['cal', 'cal', 'Calendar'], ['pontaj', 'clock', 'Pontaj'], ['salariu', 'wallet', 'Salariu'], ['echipa', 'users', 'Echipă'], ['concedii', 'palm', 'Concedii'], ['merite', 'trophy', 'Merite'], ['rapoarte', 'chart', 'Rapoarte'], ['import', 'camera', 'Încarcă'], ['colegi', 'users', 'Colegi online']];
  // weekly hours (this month)
  const weeks = []; let wk = null;
  for (let d = 1; d <= daysIn(y, m); d++) { const k = key(y, m, d); const dt = parseKey(k); if (!wk || monIndex(dt) === 0) { wk = { label: `${d}`, value: 0 }; weeks.push(wk); } wk.value += dayHours(k).worked; }
  const curWeek = weeks.findIndex((w, i) => { const start = +w.label; const end = weeks[i + 1] ? +weeks[i + 1].label - 1 : daysIn(y, m); const td = now().getDate(); return td >= start && td <= end; });
  const segs = S.types.filter(t => p.per[t.id]).map(t => ({ label: t.name, value: p.per[t.id], color: t.color }));
  const hist = monthsWithData().slice(-6).map(mk => { const [yy, mm] = mk.split('-').map(Number); return { label: MONTHS[mm - 1].slice(0, 3), value: calc(yy, mm - 1).net }; });
  const strip = Array.from({ length: 10 }, (_, i) => { const k = addDays(tk, i); const d = parseKey(k); const t = typeById(S.shifts[k]);
    return `<button class="day-pill ${i === 0 ? 'is-today' : ''}" data-go="tura/${k}" style="--c:${t ? t.color : 'transparent'};--i:${i}"><span>${i === 0 ? 'Azi' : DOW_SHORT[d.getDay()]}</span><b>${d.getDate()}</b><em>${t ? esc(t.code) : '·'}</em>${isForced(k) ? '<i class="pf">F</i>' : ''}</button>`; }).join('');
  const n = unread();
  void hello; void role; void stats;
  void n; void homeTop; void homeNow;
  return `${homeHub(tk, storyRow(), carSVG())}
    <div class="home-body hx-body">
      ${any ? '' : next}
      ${any ? `<button class="hx-swap hx-chat" data-go="chat">${ic('chat')} Chat echipă${S.chatUnread ? `<span class="hx-chat-n">${S.chatUnread > 99 ? '99+' : S.chatUnread}</span>` : ''}</button>` : ''}
      ${st.on ? `<button class="ot-btn" data-act="ot-quick" data-k="${st.key}">${ic('clock')}<span>Am stat peste program</span>${dayInfo(st.key).extra ? `<b>+${fmtH(dayInfo(st.key).extra)} h</b>` : ''}</button>` : ''}
      <section class="card"><div class="card-head"><h2>Meniu rapid</h2></div>
        <div class="quick">${quick.map(([r, i, l], idx) => `<button class="q-item" data-go="${r}" style="--i:${idx}"><span class="q-ic">${ic(i)}</span><span>${l}</span></button>`).join('')}</div></section>
      ${any ? `<section class="card"><div class="card-head"><h2>Următoarele zile</h2><button class="link" data-go="cal">Calendar ${ic('right')}</button></div><div class="strip">${strip}</div></section>
      <section class="card"><div class="card-head"><h2>Ore lucrate pe săptămână</h2><span class="muted small">${MONTHS[m]}</span></div>${bars(weeks.map(w => ({ ...w, label: `${w.label}` })), { highlight: curWeek })}<p class="muted small">Săptămânile încep luni; eticheta e prima zi din lună a săptămânii.</p></section>
      <div class="two">
        <section class="card"><div class="card-head"><h2>Distribuția turelor</h2></div>${donut(segs, { center: String(p.shifts), sub: 'ture' })}${legend(segs)}</section>
        <section class="card night"><div class="card-head"><h2>Ore de noapte</h2></div><div class="big-num"><b data-count="${p.night}" data-fmt="h">0</b><span>h între 22:00–06:00</span></div><div class="nbar"><i style="--w:${p.worked ? Math.min(100, p.night / p.worked * 100) : 0}%"></i></div><p class="muted small">${fmtH(p.nightEligible)} h eligibile pentru spor (min. 3 h/tură)</p></section>
      </div>
      ${hist.length > 1 && sal.hasProfile ? `<section class="card"><div class="card-head"><h2>Evoluția salariului estimat</h2><button class="link" data-go="salariu">Detalii ${ic('right')}</button></div>${line(hist, { color: 'var(--gold)', fmt: v => lei(v) })}</section>` : ''}` : ''}
      <section class="card"><div class="card-head"><h2>Task-uri azi</h2><button class="link" data-go="tura/${tk}">Ziua ${ic('right')}</button></div>${tasksHTML(tk, true)}</section>
    </div>`;
}

/* 2026-12-05, the user sent a design to implement ("Vreau să implementezi design-ul ăsta"): brand row with the
 * shield, a night banner with a patrol car, "Tură actuală", four tiles, the next shift and the swap button. The
 * state coat of arms and the "POLIȚIA" lettering from the picture are left out (official insignia): the app's own
 * shield and a car without inscriptions stand in. */
const isNightT = t => !!(t && t.work && t.start && (+t.start.slice(0, 2) >= 18 || +t.start.slice(0, 2) < 5));
const dmy = k => { const d = parseKey(k); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
const placeOf = () => S.profile.subunitate || S.profile.structura || S.profile.inspectorat || '';
function carSVG() {
  return `<svg class="hx-car" viewBox="0 0 300 140" aria-hidden="true"><defs>
    <linearGradient id="hxb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7FAFF"/><stop offset=".6" stop-color="#D6DEEB"/><stop offset="1" stop-color="#8E9BB3"/></linearGradient>
    <linearGradient id="hxw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B3F63"/><stop offset="1" stop-color="#0A1328"/></linearGradient>
    <linearGradient id="hxl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF6C9" stop-opacity=".55"/><stop offset="1" stop-color="#FFF6C9" stop-opacity="0"/></linearGradient>
    <radialGradient id="hxg"><stop offset="0" stop-color="#4D8DFF" stop-opacity=".9"/><stop offset="1" stop-color="#4D8DFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="hxr"><stop offset="0" stop-color="#FF4D5E" stop-opacity=".85"/><stop offset="1" stop-color="#FF4D5E" stop-opacity="0"/></radialGradient>
    <clipPath id="hxc"><path d="M22 96C22 84 30 78 44 76L88 70 118 46C124 41 132 38 142 38H196C206 38 214 42 220 48L246 72 272 78C282 80 288 86 288 96V104C288 108 285 110 281 110H28C24 110 22 107 22 103Z"/></clipPath></defs>
    <circle class="hx-glow b" cx="152" cy="34" r="46" fill="url(#hxg)"/><circle class="hx-glow r" cx="176" cy="34" r="40" fill="url(#hxr)"/>
    <path d="M286 84 L300 70 L300 108 Z" fill="url(#hxl)"/>
    <ellipse cx="152" cy="124" rx="136" ry="9" fill="#000" opacity=".55"/>
    <path d="M22 96C22 84 30 78 44 76L88 70 118 46C124 41 132 38 142 38H196C206 38 214 42 220 48L246 72 272 78C282 80 288 86 288 96V104C288 108 285 110 281 110H28C24 110 22 107 22 103Z" fill="url(#hxb)"/>
    <g clip-path="url(#hxc)"><rect x="0" y="86" width="300" height="11" fill="#1D4ED8"/><rect x="0" y="97" width="300" height="3" fill="#FACC15"/><rect x="0" y="104" width="300" height="8" fill="#1E293B" opacity=".35"/></g>
    <path d="M98 72 124 50C128 47 133 45 140 45H165V72Z" fill="url(#hxw)"/><path d="M171 45H194C202 45 207 48 212 53L232 72H171Z" fill="url(#hxw)"/>
    <path d="M168 45V108M100 74V108" stroke="#7C8AA5" stroke-width="1.2" opacity=".6"/>
    <rect x="148" y="40" width="9" height="2.4" rx="1.2" fill="#64748B"/><rect x="232" y="78" width="10" height="2.4" rx="1.2" fill="#64748B"/>
    <path d="M276 82h10v8h-10z" fill="#FFF8D6"/><path d="M24 84h7v9h-7z" fill="#EF4444"/>
    <rect x="140" y="31" width="44" height="7" rx="3" fill="#0F172A"/><rect class="hx-lb b" x="142" y="32" width="19" height="5" rx="2" fill="#3B82F6"/><rect class="hx-lb r" x="163" y="32" width="19" height="5" rx="2" fill="#EF4444"/>
    ${[78, 226].map(x => `<circle cx="${x}" cy="110" r="21" fill="#0B1220"/><circle cx="${x}" cy="110" r="13" fill="#64748B"/><circle cx="${x}" cy="110" r="9" fill="#CBD5E1"/><circle cx="${x}" cy="110" r="3" fill="#334155"/>`).join('')}
  </svg>`;
}
function homeTop(n) {
  const pr = S.profile; const nm = pr.nume ? cap(pr.nume.toLowerCase()) : (pr.prenume || '');
  const who = nm ? `${esc(pr.grad ? cap(pr.grad) : 'Agent')} ${esc(nm)}` : '';
  return `<section class="hx">
    <div class="hx-top">
      <span class="hx-logo">${mark('m-hx')}</span>
      <div class="hx-brand"><b>WorkShift</b><span>Management Ture</span></div>
      <button class="hx-bell" data-go="notificari" aria-label="Notificări">${ic('bell')}${n ? `<span class="badge">${n}</span>` : ''}</button>
      <button class="hx-av" data-go="profil" aria-label="Profil">${avatar(54)}</button>
    </div>
    ${storyRow()}
    <div class="hx-banner">
      <div class="hx-sky" aria-hidden="true"></div>
      <div class="hx-txt"><h1>Bun venit${who ? `,<br>${who}!` : '!'}</h1><p>Servim. Protejăm. Respectăm.</p><i class="hx-tri"></i></div>
      ${carSVG()}
    </div>
  </section>`;
}
function homeNow(tk, st, p, y, m) {
  const loc = placeOf(); const now = Date.now();
  const tT = typeById(S.shifts[tk]);
  let cur = null;
  if (st.on) cur = { k: st.key, t: st.t, title: 'Tură actuală', pill: ['live', 'Activă'] };
  else if (tT) { const sp = spanOf(tk); const done = sp && sp.e.getTime() <= now;
    cur = { k: tk, t: tT, title: 'Tura de azi', pill: !tT.work ? ['free', isLeave(tT) ? 'Concediu' : 'Liber'] : done ? ['done', 'Încheiată'] : ['plan', 'Programată'] }; }
  const s = cur && shiftOf(cur.k);
  const nowCard = cur ? `<button class="hx-now" data-go="tura/${cur.k}" style="--c:${cur.t.color}">
      <span class="hx-now-ic">${ic(cur.t.work ? 'cal' : 'palm')}</span>
      <div class="hx-now-t"><small>${cur.title}</small><b>${esc(cur.t.name)}</b>${s?.start ? `<strong>${s.start} – ${s.end}</strong>` : ''}${loc && cur.t.work ? `<span>${ic('pin')} ${esc(loc)}</span>` : ''}</div>
      <span class="hx-pill ${cur.pill[0]}"><i></i>${cur.pill[1]}</span></button>`
    : `<div class="hx-now"><span class="hx-now-ic">${ic('palm')}</span><div class="hx-now-t"><small>Azi</small><b>Nicio tură</b></div><span class="hx-pill free"><i></i>Liber</span></div>`;
  // the tiles
  let todayH = 0, todayP = 0;
  { const k = st.on ? st.key : tk; const sp = spanOf(k);
    if (sp && sp.t.work) { const len = (sp.e - sp.s) / 36e5; const done = Math.min(len, Math.max(0, (now - sp.s) / 36e5)); todayH = st.on ? done : sp.e.getTime() <= now ? dayHours(k).worked : 0; todayP = len ? Math.min(1, todayH / len) : 0; } }
  let nights = 0, freeLeft = 0;
  for (let d = 1; d <= daysIn(y, m); d++) { const k = key(y, m, d); const t = typeById(S.shifts[k]); const sk = shiftOf(k); if (sk && isNightT({ ...sk.t, start: sk.start })) nights++; if (k >= tk && isFreeDay(t)) freeLeft++; }
  const barsSvg = cls => `<svg class="hx-bars ${cls}" viewBox="0 0 40 30" aria-hidden="true">${[8, 13, 18, 23, 29].map((h, i) => `<rect x="${i * 8}" y="${30 - h}" width="5" height="${h}" rx="1.5"/>`).join('')}</svg>`;
  const tile = (icon, cls, label, val, extra) => `<div class="hx-tile ${cls}"><div class="hx-tl"><span class="hx-ti">${ic(icon)}</span><span>${label}</span></div><b>${val}</b>${extra}</div>`;
  const tiles = `<div class="hx-grid">
    ${tile('clock', 'blue', 'Ore lucrate astăzi', `${fmtH(todayH)}h`, `<div class="hx-prog"><i style="width:${Math.round(todayP * 100)}%"></i></div>`)}
    ${tile('cal', 'blue', 'Ture luna curentă', `<span data-count="${p.shifts}">0</span>`, barsSvg('blue'))}
    ${tile('moon', 'violet', 'Ture de noapte luna asta', `<span data-count="${nights}">0</span>`, barsSvg('violet'))}
    ${tile('palm', 'green', 'Zile libere rămase', `<span data-count="${freeLeft}">0</span>`, barsSvg('green'))}
  </div>`;
  // the next shift after the current one
  let nx = null;
  for (let i = 0; i < 62 && !nx; i++) { const k = addDays(tk, i); const sp = spanOf(k); if (sp && sp.t.work && sp.s.getTime() > now && k !== cur?.k) nx = { k, sp, s: shiftOf(k) }; }
  const nextRow = nx ? `<button class="hx-next" data-go="tura/${nx.k}" style="--c:${nx.sp.t.color}">
      <div class="hx-next-h"><b>Următoarea tură</b>${ic('right')}</div>
      <div class="hx-next-r"><span class="hx-next-ic">${ic('cal')}</span><div><b>${dmy(nx.k)} – ${esc(nx.sp.t.name)}</b><small>${nx.s.start ? `${nx.s.start} – ${nx.s.end}` : ''}${loc ? ` <i>|</i> ${esc(loc)}` : ''}</small></div><span class="hx-next-m ${isNightT({ ...nx.sp.t, start: nx.s.start }) ? 'night' : ''}">${ic(isNightT({ ...nx.sp.t, start: nx.s.start }) ? 'moon' : 'sun')}</span></div>
    </button>` : '';
  const unreadChat = S.chatUnread || 0;
  return `${nowCard}${tiles}${nextRow}<button class="hx-swap" data-go="schimb">${ic('swap')} Solicită schimb de tură</button><button class="hx-swap hx-chat" data-go="chat">${ic('chat')} Chat echipă${unreadChat ? `<span class="hx-chat-n">${unreadChat > 99 ? '99+' : unreadChat}</span>` : ''}</button>`;
}

/* ═════════════ CALENDAR ═════════════ */
export function viewCal() {
  ui.cal ||= curYM();
  const { y, m } = ui.cal; const v = ui.calView || 'month';
  if (v === 'month') return calMonth(y, m);
  const seg = `<div class="seg" role="tablist">${[['month', 'Lună'], ['week', 'Săptămână'], ['day', 'Zi']].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-act="calview" data-v="${k}" role="tab">${l}</button>`).join('')}<i class="seg-ind" style="--n:3;--x:${['month', 'week', 'day'].indexOf(v)}"></i></div>`;
  return `${seg}${v === 'week' ? calWeek() : calDay()}<button class="fab" data-act="add-shift" aria-label="Adaugă tură">${ic('plus')}</button>`;
}
/* 2026-12-05 design: one card with the month (days of the neighbouring months dimmed), a dot per day coloured by kind
 * (zi / noapte / liber / concediu) with the shift code under it, the legend, then the shifts of the chosen day. */
const CAT = { day: ['#3B82F6', 'Zi'], night: ['#8B5CF6', 'Noapte'], free: ['#22C55E', 'Liber'], leave: ['#F59E0B', 'Concediu'] };
const catOf = k => { const s = shiftOf(k); if (!s) return null; const t = s.t;
  if (isLeave(t)) return 'leave'; if (!t.work) return 'free'; return isNightT({ ...t, start: s.start }) ? 'night' : 'day'; };
function calMonth(y, m) {
  const lead = monIndex(new Date(y, m, 1)); const n = daysIn(y, m); const tk = todayKey(); const ym = key(y, m, 1).slice(0, 7);
  const sel = ui.sel && ui.sel.startsWith(ym) ? ui.sel : (tk.startsWith(ym) ? tk : key(y, m, 1));
  const prevN = daysIn(m ? y : y - 1, m ? m - 1 : 11);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<span class="cx-c out"><b>${prevN - lead + i + 1}</b></span>`);
  for (let d = 1; d <= n; d++) {
    const k = key(y, m, d); const t = typeById(S.shifts[k]); const c = kindOf(k); const hn = holidayName(k);
    cells.push(`<button class="cx-c ${c ? `k-${c}` : ''} ${k === tk ? 'today' : ''} ${k === sel ? 'sel' : ''} ${isSwapped(k) ? 'swapped' : ''} ${hn ? 'hol' : ''}" data-act="calday" data-k="${k}" style="--d:${c ? KINDS[c].c : 'transparent'};--i:${lead + d}" ${hn ? `title="${esc(hn)}"` : ''}>
      <b>${d}</b>${t ? `<i class="cx-dot"></i><small>${esc(t.code)}</small>` : ''}${isForced(k) ? '<em class="cx-f">F</em>' : ''}${isSwapped(k) ? '<em class="cx-sw">⇄</em>' : ''}</button>`);
  }
  for (let d = 1; cells.length % 7; d++) cells.push(`<span class="cx-c out"><b>${d}</b></span>`);
  const p = pontaj(y, m);
  return `${liveCard()}<section class="cx-card ${ui.calDir ? (ui.calDir > 0 ? 'slide-r' : 'slide-l') : ''}" id="cal">
      <div class="cx-head"><button class="cx-nav" data-act="calmonth" data-d="-1" aria-label="Luna anterioară">${ic('left')}</button><b>${cap(MONTHS[m])} ${y}</b><button class="cx-nav" data-act="calmonth" data-d="1" aria-label="Luna următoare">${ic('right')}</button></div>
      <div class="cx-dow">${DOW_MON.map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cx-grid">${cells.join('')}</div>
    </section>
    ${!tk.startsWith(ym) ? `<button class="cal-today" data-act="caltoday">${ic('today')} Înapoi la azi</button>` : ''}
    ${legendHTML()}
    <div id="cx-dayblk">${dayBlock(sel)}</div>
    <div class="cal-acts"><button class="cal-refresh" data-act="cal-refresh">${ic('loop')} Actualizează</button><button class="cal-refresh send" data-act="cal-send" data-m="${ym}">${ic('up')} Trimite echipei</button></div>
    ${calHero(y, m, p)}
    <section class="card"><div class="card-head"><h2>Tipuri de tură</h2><button class="chip-btn ${ui.paint != null ? 'on' : ''}" data-act="paint">${ic('brush')} ${ui.paint != null ? 'Gata' : 'Editare rapidă'}</button></div>
      ${ui.paint != null ? '<p class="muted small">Alege tipul și atinge zilele din calendar.</p>' : ''}
      <div class="legend ${ui.paint != null ? 'painting' : ''}">${S.types.map(t => `<button class="lg ${ui.paint === t.id ? 'on' : ''}" data-act="paintpick" data-id="${t.id}" style="--c:${t.color}"><i></i>${esc(t.code)}<span>${esc(t.name)}</span>${p.per[t.id] ? `<em>${p.per[t.id]}</em>` : ''}</button>`).join('')}${ui.paint != null ? `<button class="lg ${ui.paint === '' ? 'on' : ''}" data-act="paintpick" data-id="" style="--c:#94A3B8"><i></i>×<span>Șterge</span></button>` : ''}</div>
    </section>
    <p class="cal-hint">Atinge o zi ca să vezi turele · atinge-o din nou ca s-o deschizi · glisează pentru altă lună</p>`;
}
/** 2026-12-05 ("adaugă în calendar, în ziua respectivă, cu cine sunt de muncă"): the colleagues on my shift that day,
 *  from the planning (same shift) and the patrol partners I wrote down. */
function matesOn(k) {
  const mine = S.shifts[k]; const t = typeById(mine); if (!t || !t.work) return null;
  const me = fullName() || ''; const out = [];
  const add = n => { if (!n || (me && samePeople(n, me)) || (S.cloudName && samePeople(n, S.cloudName)) || out.some(o => samePeopleLoose(o, n))) return; out.push(n); };
  for (const [nm, days] of Object.entries(merged().roster)) if (days[k] === mine) add(nm);
  for (const n of dayInfo(k).partners || []) add(n);
  const faces = S.teamFaces || {};
  return out.sort((a, b) => a.localeCompare(b, 'ro')).map(n => ({ n, url: faces[n] || Object.entries(faces).find(([fn]) => samePeopleLoose(fn, n))?.[1] || '' }));
}
function matesHTML(k) {
  const ms = matesOn(k); if (!ms) return '';
  if (!ms.length) return `<div class="cx-mates"><small>${ic('users')} Cu cine ești de muncă</small><p class="muted small">${Object.keys(S.roster || {}).length ? 'Nimeni din planificare nu e pe aceeași tură cu tine.' : 'Încarcă planificarea ca să-ți văd colegii de tură.'}</p></div>`;
  return `<div class="cx-mates"><small>${ic('users')} Cu cine ești de muncă · ${ms.length}</small><div class="cx-mt">${ms.map((m, i) => `<span style="--j:${i}">${m.url ? `<img src="${esc(m.url)}" alt="">` : `<i>${esc(m.n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase())}</i>`}<b>${esc(m.n)}</b></span>`).join('')}</div></div>`;
}
function dayBlock(k) {
  const d = parseKey(k); const s = shiftOf(k); const c = catOf(k); const loc = placeOf();
  let card = '';
  if (s) {
    const sp = spanOf(k); const now = Date.now();
    const pill = c === 'leave' ? ['leave', 'Concediu'] : c === 'free' ? ['free', 'Liber'] : sp && now >= sp.s && now < sp.e ? ['live', 'Activă'] : sp && sp.e.getTime() <= now ? ['done', 'Încheiată'] : ['plan', 'Programată'];
    card = `<button class="cx-shift ${c}" data-go="tura/${k}" style="--d:${CAT[c][0]}">
      <span class="cx-si">${ic(c === 'night' ? 'moon' : c === 'day' ? 'sun' : 'palm')}</span>
      <div><b>${esc(s.t.name)}</b>${s.start ? `<strong>${s.start} – ${s.end}</strong>` : ''}${loc && s.t.work ? `<small>${esc(loc)}</small>` : ''}${isForced(k) ? '<span class="force-chip">Forțare</span>' : ''}</div>
      <span class="cx-pill ${pill[0]}">${pill[1]}</span></button>`;
  } else card = `<div class="cx-shift none"><span class="cx-si">${ic('cal')}</span><div><b>Nicio tură</b><small>Ziua nu e în planificare</small></div></div>`;
  const inc = S.swapIn || 0;
  const msgOn = S.settings.cameoFun !== false && S.settings.cameos !== false;
  return `<div class="cx-hrow"><h2 class="cx-h">Turele din ${d.getDate()} ${MONTHS[d.getMonth()]}</h2>
      <label class="switch-row cx-msg" title="Mesajele care apar când atingi o dată"><span><b>Mesaje</b></span><input type="checkbox" data-act="cx-msgs" ${msgOn ? 'checked' : ''}><i></i></label></div>${card}${matesHTML(k)}
    <button class="cx-add" data-act="add-shift">${ic('plus')} ${s ? 'Modifică sau adaugă tură' : 'Adaugă tură'}</button>
    <button class="cx-swaps" data-go="schimb"><span class="cx-sw-ic">${ic('users')}</span><div><b>Schimburi de ture</b><small>${inc ? `Ai ${inc} ${inc === 1 ? 'cerere' : 'cereri'} în așteptare` : 'Cere sau primește un schimb de tură'}</small></div>${ic('right')}</button>
    ${dutyHTML(k)}${dispatchHTML(k)}`;
}
// the messages that pop up when a date is touched (the jokes and the colleagues' lines), on/off right here
actions['cx-msgs'] = el => { S.settings.cameoFun = el.checked; S.settings.cameos = el.checked; save(); toast(el.checked ? 'Mesajele la atingerea datei sunt pornite' : 'Mesajele la atingerea datei sunt oprite'); };
actions['cal-filter'] = () => openSheet(() => `<div class="sheet-head"><div><h3>Afișare calendar</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="cx-fl">${[['month', 'Lună', 'cal'], ['week', 'Săptămână', 'list'], ['day', 'Zi', 'today']].map(([v, l, i]) => `<button class="cx-fo ${(ui.calView || 'month') === v ? 'on' : ''}" data-act="cx-view" data-v="${v}">${ic(i)} ${l}</button>`).join('')}
  <button class="cx-fo ${ui.paint != null ? 'on' : ''}" data-act="cx-paint">${ic('brush')} Editare rapidă</button></div>`);
actions['cx-view'] = el => { ui.calView = el.dataset.v; closeSheet(); nav.refresh(0); };
actions['cx-paint'] = () => { closeSheet(); ui.calView = 'month'; actions.paint(); };
const mateShort = ps => ps[0].split(/\s+/)[0];
/** 2026-12-01 ("calendarul și mai spectaculos"): the month at a glance above the grid: hours against the norm in a
 *  ring, the counts that matter, and a ribbon with one stripe per day in the shift's colour. */
function calHero(y, m, p) {
  const nm = monthNorm(y, m).hours; const pct = nm ? Math.min(1, p.worked / nm) : 0; const tk = todayKey();
  const ribbon = Array.from({ length: daysIn(y, m) }, (_, i) => { const k = key(y, m, i + 1); const t = typeById(S.shifts[k]);
    return `<i class="${k === tk ? 'now' : ''}" style="--c:${t ? t.color : 'var(--surface3)'};--j:${i}"></i>`; }).join('');
  const st = (icon, v, l, cls = '', fmt = '') => `<div class="chs ${cls}"><span class="chs-ic">${ic(icon)}</span><b ${fmt ? `data-count="${v}" data-fmt="${fmt}"` : `data-count="${v}"`}>0</b><small>${l}</small></div>`;
  const C = 2 * Math.PI * 52;
  // the next shift, from now on (also from another month), with a live countdown (data-left, ticked by app.js)
  let nx = null; const now = Date.now();
  for (let i = -1; i < 62 && !nx; i++) { const kk = addDays(tk, i); const sp = spanOf(kk); if (sp && sp.t.work && sp.e.getTime() > now) nx = { k: kk, sp }; }
  const next = nx ? `<button class="chh-next" data-act="calgo" data-k="${nx.k}" style="--c:${nx.sp.t.color}">
      <span class="cn-dot"></span><span class="cn-l"><small>${nx.sp.s.getTime() <= now ? 'Ești în tură acum' : 'Următoarea tură'}</small><b>${esc(nx.sp.t.name)} · ${relDay(nx.k)}${relDay(nx.k) === 'Azi' || relDay(nx.k) === 'Mâine' ? '' : ` ${dShort(nx.k)}`}, ${String(nx.sp.s.getHours()).padStart(2, '0')}:${String(nx.sp.s.getMinutes()).padStart(2, '0')}</b></span>
      <span class="cn-r"><small>${nx.sp.s.getTime() <= now ? 'se termină în' : 'începe în'}</small><b data-left="${nx.sp.s.getTime() <= now ? nx.sp.e.getTime() : nx.sp.s.getTime()}">${dur((nx.sp.s.getTime() <= now ? nx.sp.e.getTime() : nx.sp.s.getTime()) - now)}</b></span></button>` : '';
  return `<section class="cal-hero">
    <div class="chh-mark" aria-hidden="true">${MONTHS[m].toUpperCase()}</div>
    <div class="chh-glow" aria-hidden="true"></div>
    ${next}
    <div class="chh-top">
      <div class="chh-ring"><svg viewBox="0 0 120 120"><defs><linearGradient id="chg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#70A9FF"/><stop offset="1" stop-color="#E8B94F"/></linearGradient></defs>
        <circle cx="60" cy="60" r="52" class="tr"/><circle cx="60" cy="60" r="52" class="pr" style="--C:${C};--off:${C * (1 - pct)}" transform="rotate(-90 60 60)"/></svg>
        <div class="chh-in"><b data-count="${p.worked}" data-fmt="h">0</b><span>din ${nm} h</span></div></div>
      <div class="chh-stats">
        ${st('cal', p.shifts, 'ture')}${st('moon', p.night, 'ore noapte', 'nt', 'h')}${st('sun', p.weekend, 'ore weekend', 'we', 'h')}${p.forced ? st('alert', p.forced, 'forțări', 'f') : st('star', p.holiday, 'ore sărbători', 'hl', 'h')}
      </div>
    </div>
    <div class="chh-ribbon" aria-hidden="true">${ribbon}</div>
  </section>`;
}
/** 2026-12-02 ("să apară și cine e schimbul 1/2/3"): everyone from the uploaded planning, grouped by the shift
 *  they work that day, you included. Only working shifts; leave and days off are left out. */
function crewHTML(k) {
  if (!Object.keys(S.roster || {}).length) return '';
  const groups = new Map();
  // one person once per day: names read twice from a planning (same person, different spelling) are merged
  const push = (id, name, me) => { const t = typeById(id); if (!t || !t.work) return; if (!groups.has(t.id)) groups.set(t.id, []); const g = groups.get(t.id);
    const dup = g.find(p => samePeopleLoose(p.name, name)); if (dup) { if (me) { dup.me = true; dup.name = name; } else if (name.length < dup.name.length && !dup.me) dup.name = name; return; }
    g.push({ name, me }); };
  const myName = fullName() || 'Tu';
  if (S.shifts[k]) push(S.shifts[k], myName, true);
  // only my colleagues (Echipă list + the online team), when I have a list
  const mates = [...(S.team || []).map(t => t.name), ...Object.keys(S.teamFaces || {})];
  const isMate = n => !mates.length || mates.some(m => samePeopleLoose(m, n));
  // one person, one shift a day: rows read twice from a photo are merged (validate.js)
  for (const [nm, days] of Object.entries(merged().roster)) if (days[k]) { if (S.shifts[k] && samePeople(nm, myName)) continue; push(days[k], nm, false); }
  const order = S.types.map(t => t.id); const now = Date.now();
  const faces = S.teamFaces || {};
  const faceUrl = n => faces[n] || Object.entries(faces).find(([fn]) => samePeopleLoose(fn, n))?.[1] || '';
  const face = p => { const url = p.me ? (S.profile.foto || faces[S.cloudName || ''] || '') : faceUrl(p.name);
    const ini = p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    return url ? `<img src="${esc(url)}" alt="">` : `<i>${esc(ini)}</i>`; };
  const rows = [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([id, ps], gi) => { const t = typeById(id);
    ps.sort((a, b) => (b.me - a.me) || a.name.localeCompare(b.name, 'ro'));
    // live: is this shift running right now?
    let live = '';
    if (t.start && t.end) { const s0 = new Date(`${k}T${t.start}:00`); let e0 = new Date(`${k}T${t.end}:00`); if (e0 <= s0) e0 = new Date(e0.getTime() + 864e5);
      if (now >= s0 && now < e0) { const pct = Math.round((now - s0) / (e0 - s0) * 100); live = `<div class="cw-live"><span>● Acum în tură</span><div class="cw-bar"><i style="width:${pct}%"></i></div><em>${pct}%</em></div>`; } }
    const night = t.start && (+t.start.slice(0, 2) >= 18 || +t.start.slice(0, 2) < 5);
    return `<div class="cw ${night ? 'night' : ''}" style="--c:${t.color};--i:${gi}">
      <div class="cw-head"><span class="cw-code">${esc(t.code)}</span><div class="cw-t"><b>${esc(t.name)}</b><small>${t.start ? `${t.start} – ${t.end}` : ''}</small></div><span class="cw-n">${ic('users')} ${ps.length}</span></div>
      ${live}
      <div class="cw-people">${ps.map((p, pi) => { const sw = S.swapMarks?.[p.me ? S.cloudName : p.name]?.[k]; return `<span class="cw-p ${p.me ? 'me' : ''} ${sw ? 'sw' : ''}" style="--j:${pi}" ${sw ? `title="Schimb cu ${esc(sw)}"` : ''}>${face(p)}<b>${esc(p.me ? 'Tu' : p.name)}</b>${sw ? '<em>⇄ schimb</em>' : ''}</span>`; }).join('')}</div></div>`; }).join('');
  return `<section class="crew"><h3>${ic('users')} Cine e pe schimburi</h3>${rows || '<p class="muted small">Nimeni din planificare nu lucrează în ziua asta.</p>'}</section>`;
}
/** Who is dispatcher on this day (team_dispatch, uploaded by the team's creator, 2026-12-07). */
function dispatchHTML(k) {
  const people = S.dispatch?.people; const has = people && Object.keys(people).length;
  const monthKnown = has && (S.dispatch.months || []).includes(k.slice(0, 7));
  if (!monthKnown) return S.dispatchOwner ? `<section class="disp"><h3>${ic('sheet')} Dispecer</h3><p class="muted small">Nu ai încărcat încă planificarea dispecerilor pentru luna asta.</p><button class="btn ghost wide" data-act="disp-upload">${ic('up')} Încarcă planificarea dispecerilor</button></section>` : '';
  const on = Object.entries(people).map(([name, row]) => ({ name, v: row[k] })).filter(x => x.v && x.v.w)
    .sort((a, b) => (a.v.s || '99').localeCompare(b.v.s || '99') || a.name.localeCompare(b.name, 'ro'));
  const ini = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const faces = S.teamFaces || {}; const faceUrl = n => faces[n] || Object.entries(faces).find(([fn]) => samePeopleLoose(fn, n))?.[1] || '';
  const now = Date.now();
  const live = v => { if (!v.s || !v.e) return false; const s0 = new Date(`${k}T${v.s}:00`); let e0 = new Date(`${k}T${v.e}:00`); if (e0 <= s0) e0 = new Date(e0.getTime() + 864e5); return now >= s0 && now < e0; };
  return `<section class="disp"><h3>${ic('sheet')} Dispecer${on.length > 1 ? 'i' : ''}${S.dispatchOwner ? `<button class="link" data-act="disp-upload">${ic('up')} Actualizează</button>` : ''}</h3>
    ${on.length ? on.map(x => { const url = faceUrl(x.name); return `<div class="disp-p ${live(x.v) ? 'live' : ''}" data-name="${esc(x.name)}">${url ? `<img src="${esc(url)}" alt="">` : `<i>${esc(ini(x.name))}</i>`}<div><b>${esc(x.name)}</b><small>${esc(x.v.c)}${x.v.s ? ` · ${esc(x.v.s)} – ${esc(x.v.e)}` : ''}${live(x.v) ? ' · <em>acum în tură</em>' : ''}</small></div></div>`; }).join('')
      : '<p class="muted small">Niciun dispecer în planificare în ziua asta.</p>'}</section>`;
}
function daySummary(k) {
  return `<div class="day-sum-wrap">${dayCard(k)}${crewHTML(k)}${dispatchHTML(k)}</div>`;
}
function dayCard(k) {
  const s = shiftOf(k); const h = dayHours(k); const info = dayInfo(k);
  return `<button class="day-sum" data-go="tura/${k}" style="--c:${s ? s.t.color : '#94A3B8'}">
    <div class="ds-l"><b>${esc(cap(longDate(k)))}</b><span>${s ? `${esc(s.t.name)}${s.start ? ` · ${s.start}–${s.end}` : ''}` : 'Neplanificat'}${h.worked ? ` · ${fmtH(h.worked)} h` : ''}</span>
    ${info.partners?.length ? `<span class="ds-p">${ic('users')} ${info.partners.map(esc).join(', ')}</span>` : ''}</div>${ic('right')}</button>`;
}
function calWeek() {
  const inCal = k => ui.cal && k.startsWith(key(ui.cal.y, ui.cal.m, 1).slice(0, 7));
  const base = ui.sel && inCal(ui.sel) ? ui.sel : inCal(todayKey()) ? todayKey() : key(ui.cal.y, ui.cal.m, 1); const d0 = parseKey(base); const mon = addDays(base, -monIndex(d0));
  const rows = Array.from({ length: 7 }, (_, i) => { const k = addDays(mon, i); const s = shiftOf(k); const sp = spanOf(k); const h = dayHours(k);
    let bar = '';
    if (sp) { const a = (sp.s.getHours() * 60 + sp.s.getMinutes()) / 1440; const len = Math.min(1 - a, (sp.e - sp.s) / 864e5); bar = `<div class="wk-bar"><i style="--a:${a};--l:${len};--c:${s.t.color}"></i>${len < (sp.e - sp.s) / 864e5 ? `<i class="cont" style="--a:0;--l:${(sp.e - sp.s) / 864e5 - len};--c:${s.t.color}"></i>` : ''}</div>`; }
    else bar = `<div class="wk-bar"></div>`;
    return `<button class="wk-row ${k === todayKey() ? 'is-today' : ''}" data-go="tura/${k}" style="--i:${i}"><div class="wk-d"><span>${DOW_SHORT[parseKey(k).getDay()]}</span><b>${parseKey(k).getDate()}</b></div>
      <div class="wk-main"><div class="wk-t">${s ? `${chip(s.t, true)} ${esc(s.t.name)}` : '<span class="muted">Neplanificat</span>'}${dayInfo(k).partners?.length ? `<span class="wk-mates">${ic('users')}${esc(dayInfo(k).partners.join(', '))}</span>` : ''}${isForced(k) ? ' <span class="force-chip">F</span>' : ''}<em>${h.worked ? `${fmtH(h.worked)} h` : ''}</em></div>${bar}</div></button>`; }).join('');
  const end = addDays(mon, 6);
  return `<div class="month-nav"><button class="icon-btn" data-act="calweek" data-d="-7" aria-label="Săptămâna anterioară">${ic('left')}</button><div class="mn-title"><b>${dShort(mon)} – ${dShort(end)}</b><small>Săptămâna</small></div><button class="icon-btn" data-act="calweek" data-d="7" aria-label="Săptămâna următoare">${ic('right')}</button></div>
    <div class="wk-scale"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div><div class="wk">${rows}</div>`;
}
function calDay() {
  const k = ui.sel && ui.cal && ui.sel.startsWith(key(ui.cal.y, ui.cal.m, 1).slice(0, 7)) ? ui.sel : (ui.cal && !todayKey().startsWith(key(ui.cal.y, ui.cal.m, 1).slice(0, 7)) ? key(ui.cal.y, ui.cal.m, 1) : todayKey());
  return `<div class="month-nav"><button class="icon-btn" data-act="calweek" data-d="-1" aria-label="Ziua anterioară">${ic('left')}</button><div class="mn-title"><b>${esc(cap(longDate(k)))}</b><small>${relDay(k)}</small></div><button class="icon-btn" data-act="calweek" data-d="1" aria-label="Ziua următoare">${ic('right')}</button></div>
    ${shiftCard(k)}${dutyHTML(k)}${dispatchHTML(k)}<section class="card"><div class="card-head"><h2>Task-uri</h2></div>${tasksHTML(k)}</section>`;
}

actions['cal-send'] = el => import('./online.js').then(m => m.pickPlanningTarget(el.dataset.m));
actions['cal-refresh'] = el => {
  el.classList.add('spin-on');
  import('../cloud.js').then(c => c.refreshPlanning()).then(r => {
    el.classList.remove('spin-on');
    if (!r.team) { confirmSheet('Actualizează planificarea', 'Nu ești într-o echipă, deci planificarea vine doar din ce încarci tu. Vrei să încarci una nouă (poză, Excel sau text)?', 'Încarcă', () => nav.go('import'), false); return; }
    toast(r.changed ? 'Planificarea e actualizată de la echipă' : 'Ai deja cea mai nouă planificare a echipei', 'ok'); nav.refresh(0, true);
  }).catch(e => { el.classList.remove('spin-on'); toast(e.message || 'Nu am putut actualiza', 'err'); });
};
actions.caltoday = () => { ui.cal = curYM(); ui.sel = todayKey(); nav.refresh(0); };
actions.calgo = el => nav.go(`tura/${el.dataset.k}`);
actions.calview = el => { ui.calView = el.dataset.v; nav.refresh(0); };
actions.calmonth = el => { const d = +el.dataset.d; ui.cal = shiftMonth(ui.cal.y, ui.cal.m, d); ui.calDir = d; nav.refresh(0, true); ui.calDir = 0; };
actions.calweek = el => { const cur = ui.sel && ui.cal && ui.sel.startsWith(key(ui.cal.y, ui.cal.m, 1).slice(0, 7)) ? ui.sel : (ui.cal && !todayKey().startsWith(key(ui.cal.y, ui.cal.m, 1).slice(0, 7)) ? key(ui.cal.y, ui.cal.m, 1) : todayKey()); ui.sel = addDays(cur, +el.dataset.d); const d = parseKey(ui.sel); ui.cal = { y: d.getFullYear(), m: d.getMonth() }; nav.refresh(+el.dataset.d > 0 ? 1 : -1); };
actions.calday = el => {
  const k = el.dataset.k;
  if (ui.paint != null) { setShift(k, ui.paint || null, 'Editare rapidă'); save(); haptic(); ui.sel = k; nav.refresh(0, true); return; }
  if (ui.sel === k) { openDay(k); return; }
  // the cameos: someone from the left comments a CM day or a forțare
  if (typeById(S.shifts[k])?.id === 'CM' || /^CM$/i.test(typeById(S.shifts[k])?.code || '')) showCameo('cm');
  else if (isForced(k)) showCameo('force');
  else if (S.settings.cameoFun !== false) { const t = typeById(S.shifts[k]); if (t?.work || ['L', 'CO', 'REC', 'CURS'].includes(t?.id)) { const dow = parseKey(k).getDay(); showCameo('me', { who: myName(), line: shiftLine(t.id, { weekend: dow === 0 || dow === 6, holiday: !!holidayName(k) }), tone: t.color }); } }
  ui.sel = k; $$('.cx-c.sel, .cell.sel').forEach(c => c.classList.remove('sel')); el.classList.add('sel');
  const blk = $('#cx-dayblk'); if (blk) blk.innerHTML = dayBlock(k);
  haptic(4);
};
actions.paint = () => { ui.paint = ui.paint != null ? null : (S.types[0]?.id ?? ''); nav.refresh(0); };
actions.paintpick = el => { if (ui.paint == null) return; ui.paint = el.dataset.id; nav.refresh(0); };

/* ═════════════ DETALII TURĂ ═════════════ */
function shiftCard(k) {
  const s = shiftOf(k); const h = dayHours(k); const info = dayInfo(k); const hn = holidayName(k);
  const dow = parseKey(k).getDay(); const we = dow === 0 || dow === 6;
  const icon = !s ? 'cal' : s.t.work ? (s.start && (+s.start.slice(0, 2) >= 18 || +s.start.slice(0, 2) < 5) ? 'moon' : 'sun') : 'palm';
  const rows = [
    ['Tip tură', s ? s.t.name : '—'], ['Sâmbătă / Duminică', we ? 'Da' : 'Nu'], ['Sărbătoare legală', hn || 'Nu'],
    ['Pauză', s && s.brk ? `${s.brk} min` : '—'], ['Ore de noapte', `${fmtH(h.night)} h`], ['Ore de weekend', `${fmtH(h.weekend)} h`],
    ['Ore în sărbători', `${fmtH(h.holiday)} h`], ['Ore suplimentare', `${fmtH(h.extra)} h`],
  ];
  return `<section class="shift-card" style="--c:${s ? s.t.color : '#94A3B8'}">
      <div class="sc-glow"></div>
      <div class="sc-top"><span class="sc-ic">${ic(icon)}</span><div><b>${s ? esc(s.t.name) : 'Neplanificat'}</b><span>${esc(cap(longDate(k)))}</span></div></div>
      ${s && s.start ? `<div class="sc-time">${s.start} – ${s.end}</div><div class="sc-sub">${fmtH(h.worked)} ore${s.custom ? ' · ore modificate' : ''}</div>` : `<div class="sc-sub">${s ? 'Fără program orar' : 'Adaugă o tură pentru ziua asta'}</div>`}
      <div class="sc-tags">${isForced(k) ? `<span class="force-chip">Forțare · ${fmtH(restBefore(k))} h pauză</span>` : ''}${isSwapped(k) ? '<span class="swap-chip">⇄ schimb de tură</span>' : ''}${info.paid ? '<span class="pill gold">Ore marcate plătite</span>' : ''}</div>
    </section>
    <section class="card info-list">${rows.map(([a, b]) => `<div class="il-row"><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</section>`;
}
export function viewShift(k) {
  const s = shiftOf(k); const info = dayInfo(k); const partners = info.partners || [];
  return `${shiftCard(k)}
    <div class="btn-row"><button class="btn primary" data-act="edit-shift" data-k="${k}">${ic('pencil')} ${s ? 'Modifică tura' : 'Adaugă tură'}</button>${s ? `<button class="btn ghost" data-act="del-shift" data-k="${k}">${ic('trash')} Șterge</button>` : ''}</div>
    ${swapCard(k)}
    ${s && s.t.work ? `<section class="card"><div class="card-head"><h2>Ore suplimentare</h2></div>
      <div class="ot-row"><button class="ot-step" data-act="ot" data-k="${k}" data-d="-0.5" aria-label="Minus jumătate de oră">−</button><div class="ot-val"><b>${fmtH(info.extra || 0)}</b><span>ore în plus</span></div><button class="ot-step" data-act="ot" data-k="${k}" data-d="0.5" aria-label="Plus jumătate de oră">+</button>
      <div class="ot-quick">${[1, 2, 4].map(n => `<button data-act="ot" data-k="${k}" data-d="${n}">+${n} h</button>`).join('')}</div></div>
      <label class="switch-row"><span><b>Orele acestei zile au fost plătite</b><small>Implicit primești timp liber în 90 de zile. Bifează doar dacă nu s-au compensat și ți s-au aprobat la plată.</small></span><input type="checkbox" data-act="paid" data-k="${k}" ${info.paid ? 'checked' : ''}><i></i></label>
    </section>` : ''}
    <section class="card"><div class="card-head"><h2>În patrulă cu</h2></div>
      <div class="partners">${partners.map((p, i) => `<span class="pchip">${esc(p)}<button data-act="p-del" data-k="${k}" data-i="${i}" aria-label="Scoate">${ic('x')}</button></span>`).join('')}
      <form class="p-add" data-k="${k}"><input name="p" placeholder="${partners.length ? 'Încă un coleg…' : 'Numele colegului…'}" maxlength="50" autocomplete="off" aria-label="Coleg"><button class="add-btn" aria-label="Adaugă">${ic('plus')}</button></form></div></section>
    ${meritsSection(k)}
    <section class="card"><div class="card-head"><h2>Task-uri</h2></div>${tasksHTML(k)}</section>
    <section class="card"><div class="card-head"><h2>Notițe</h2></div><div class="notes-day">${(S.notes[k] || []).map(n => noteCard(k, n)).join('')}</div>
      <form class="note-add" data-k="${k}"><textarea class="field note" name="text" rows="2" placeholder="Ce vrei să ții minte despre ziua asta?" maxlength="2000" aria-label="Notiță"></textarea><button class="add-btn" aria-label="Salvează notița">${ic('plus')}</button></form></section>`;
}
actions.ot = el => { const k = el.dataset.k; const v = Math.max(0, Math.round(((dayInfo(k).extra || 0) + +el.dataset.d) * 2) / 2); setDay(k, { extra: v || null }); audit(`Ore suplimentare ${k}: ${v} h`); save(); haptic(); nav.refresh(0, true); };
actions['ot-quick'] = el => { nav.go(`tura/${el.dataset.k}`); };
actions.paid = el => { setDay(el.dataset.k, { paid: el.checked || null }); audit(`Ore ${el.dataset.k} marcate ${el.checked ? 'plătite' : 'timp liber'}`); save(); toast(el.checked ? 'Marcate ca plătite' : 'Revin la timp liber'); };
actions['p-del'] = el => { const k = el.dataset.k; const p = [...(dayInfo(k).partners || [])]; p.splice(+el.dataset.i, 1); setDay(k, { partners: p }); save(); nav.refresh(0, true); };
actions['note-del'] = el => { delNote(el.dataset.k, el.dataset.id); toast('Notiță ștearsă'); nav.refresh(0, true); };
actions['del-shift'] = el => confirmSheet('Ștergi tura?', 'Ziua rămâne fără tură. Task-urile și notițele rămân.', 'Șterge', () => { setShift(el.dataset.k, null, 'Tură ștearsă'); save(); toast('Tură ștearsă'); nav.refresh(0, true); });
document.addEventListener('submit', e => {
  const pa = e.target.closest('.p-add');
  if (pa) { e.preventDefault(); const k = pa.dataset.k; const v = pa.p.value.trim(); if (!v) return; const p = [...(dayInfo(k).partners || [])]; v.split(/\s*[,;]\s*/).filter(Boolean).forEach(x => { if (!p.includes(x)) p.push(x); }); setDay(k, { partners: p }); save(); nav.refresh(0, true); return; }
  const na = e.target.closest('.note-add');
  if (na && na.dataset.k) { e.preventDefault(); if (addNote(na.dataset.k, na.text.value)) { toast('Notiță salvată'); nav.refresh(0, true); } else na.text.focus(); }
});

/* ── who can I swap this day with (no forțare for either of us) ── */
const tName = id => typeById(id)?.name || 'liber';
const tCode = id => typeById(id) || { code: 'L', color: '#94A3B8' };
const initials = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
function swapCard(k) {
  if (k < todayKey()) return '';
  const { list, reason } = swapOptions(k);
  const pending = new Set(S.swaps.filter(x => x.date === k && x.status === 'asteptare').map(x => x.with));
  let body;
  if (reason === 'noroster') body = `<p class="muted small">Încarcă planificarea (poză sau Excel) ca să văd turele colegilor și să-ți spun cu cine poți schimba.</p><button class="btn ghost wide" data-go="import">${ic('camera')} Încarcă planificarea</button>`;
  else if (reason === 'leave') body = '<p class="muted small">Ești în concediu în ziua asta.</p>';
  else if (!list.length) body = '<p class="muted small">Toți colegii au aceeași tură ca tine în ziua asta sau sunt în concediu.</p>';
  else {
    const ok = list.filter(x => !x.issues.length), forced = list.filter(x => x.issues.length);
    const row = (o, i) => {
      const mine = tCode(o.mine), theirs = tCode(o.theirs);
      const btn = pending.has(o.name) ? '<div class="sw-sent">Cerere trimisă — în așteptare</div>'
        : `<button class="btn ${o.issues.length ? 'danger-ghost' : 'primary'} sm wide" data-act="swap-ask" data-k="${k}" data-name="${esc(o.name)}" data-theirs="${o.theirs}" data-forced="${o.issues.length ? 1 : ''}">${o.issues.length ? `${ic('alert')} Acceptă` : `${ic('swap')} Cere schimb`}</button>`;
      return `<div class="sw-opt ${o.issues.length ? 'forced' : 'ok'}" style="--i:${i}">
        <div class="sw-top"><span class="avatar ini" style="width:38px;height:38px;font-size:13px">${esc(initials(o.name))}</span>
          <div class="sw-m"><b>${esc(o.name)}</b><span>are <i class="tchip sm" style="--c:${theirs.color}">${esc(theirs.code)}</i> ${esc(tName(o.theirs))}</span></div>
          ${o.issues.length ? '<span class="pill bad">Forțare</span>' : '<span class="pill ok">Fără forțare</span>'}</div>
        <div class="sw-swap"><span>Tu iei <b style="color:${theirs.color}">${esc(theirs.code)}</b></span>${ic('swap')}<span>${esc(o.name.split(' ')[0])} ia <b style="color:${mine.color}">${esc(mine.code)}</b></span></div>
        ${o.issues.length ? `<ul class="sw-issues">${o.issues.map(x => `<li>${x.who === 'tu' ? 'Tu' : esc(x.who)}: ${esc(tName(x.from))} → ${esc(tName(x.to))}, doar <b>${fmtH(x.hours)} h</b> pauză</li>`).join('')}</ul>` : ''}
        ${btn}</div>`;
    };
    body = `${ok.length ? `<div class="sec-label">Fără forțare (${ok.length})</div>${ok.map(row).join('')}` : '<p class="muted small">Nu există schimb fără forțare în ziua asta.</p>'}
      ${forced.length ? `<details class="sw-more" ${ok.length ? '' : 'open'}><summary>Cu forțare (${forced.length}) — doar dacă accepți</summary>${forced.map((o, i) => row(o, i + ok.length)).join('')}</details>` : ''}`;
  }
  return `<section class="card" id="swap"><div class="card-head"><h2>Cu cine poți face schimb</h2>${list.length ? `<span class="tag">${list.filter(x => !x.issues.length).length} fără forțare</span>` : ''}</div>${body}</section>`;
}
actions['swap-ask'] = el => {
  const k = el.dataset.k; const forced = !!el.dataset.forced;
  S.swaps.unshift({ id: newId(), date: k, with: el.dataset.name, mine: S.shifts[k] || null, theirs: el.dataset.theirs, note: forced ? 'Forțare acceptată' : 'Fără forțare', forced, status: 'asteptare', c: Date.now() });
  audit(`Schimb cerut ${k} cu ${el.dataset.name}${forced ? ' (forțare acceptată)' : ''}`); save(); haptic(12);
  toast(forced ? 'Ai acceptat forțarea — cererea e salvată' : 'Cerere de schimb salvată'); nav.refresh(0, true);
};

/* ── add / edit shift (sheet) ── */
export function shiftSheet(k0) {
  const st = { k: k0 || ui.sel || todayKey(), id: S.shifts[k0] ?? S.types[0].id, start: '', end: '', brk: '', rep: 'none', reps: 4, err: '' };
  if (k0) { const s = shiftOf(k0); if (s) { st.start = dayInfo(k0).start || ''; st.end = dayInfo(k0).end || ''; st.brk = dayInfo(k0).brk || ''; } }
  const render = () => { const t = typeById(st.id);
    return `<div class="sheet-head"><div><h3>${k0 && S.shifts[k0] ? 'Modifică tura' : 'Adaugă tură'}</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body">
      <label class="field-l"><span>Data</span><input type="date" class="field" data-f="k" value="${st.k}"></label>
      <div class="sec-label">Tipul turei</div>
      <div class="type-pick">${S.types.map(x => `<button class="tp ${st.id === x.id ? 'on' : ''}" data-f="id" data-v="${x.id}" style="--c:${x.color}"><b>${esc(x.code)}</b><span>${esc(x.name)}</span>${x.start ? `<small>${x.start}–${x.end}</small>` : ''}</button>`).join('')}</div>
      ${t && t.work ? `<div class="sec-label">Program (lasă gol pentru orele standard ${t.start ? `${t.start}–${t.end}` : ''})</div>
      <div class="f3"><label class="field-l"><span>Început</span><input type="time" class="field" data-f="start" value="${st.start}"></label><label class="field-l"><span>Sfârșit</span><input type="time" class="field" data-f="end" value="${st.end}"></label><label class="field-l"><span>Pauză (min)</span><input type="number" min="0" max="240" step="5" inputmode="numeric" class="field" data-f="brk" value="${st.brk}"></label></div>` : ''}
      <div class="sec-label">Repetă</div>
      <div class="seg small">${[['none', 'O dată'], ['daily', 'Zilnic'], ['weekly', 'Săptămânal']].map(([v, l]) => `<button class="${st.rep === v ? 'on' : ''}" data-f="rep" data-v="${v}">${l}</button>`).join('')}</div>
      ${st.rep !== 'none' ? `<label class="field-l"><span>De câte ori</span><input type="number" min="2" max="60" class="field" data-f="reps" value="${st.reps}" inputmode="numeric"></label>` : ''}
      <div class="form-err ${st.err ? 'show' : ''}" role="alert">${esc(st.err)}</div>
      <button class="btn primary wide" data-act="save-shift" data-busy="Salvez">${ic('check')} Salvează tura</button>
    </div>`; };
  openSheet(render, sheet => {
    sheet.addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; st.err = ''; repaint(); });
    sheet.addEventListener('input', e => { const f = e.target.dataset.f; if (f) st[f] = e.target.value; });
    sheet.addEventListener('click', e => {
      const sv = e.target.closest('[data-act="save-shift"]'); if (!sv) return;
      if (!st.k) { st.err = 'Alege data.'; repaint(); return; }
      if ((st.start && !st.end) || (!st.start && st.end)) { st.err = 'Completează și începutul, și sfârșitul (sau lasă-le goale).'; repaint(); return; }
      if (st.start && st.start === st.end) { st.err = 'Începutul și sfârșitul nu pot fi la aceeași oră.'; repaint(); return; }
      if (st.brk && (+st.brk < 0 || +st.brk > 240)) { st.err = 'Pauza trebuie să fie între 0 și 240 de minute.'; repaint(); return; }
      const n = st.rep === 'none' ? 1 : Math.max(2, Math.min(60, +st.reps || 2)); const step = st.rep === 'weekly' ? 7 : 1;
      busy(sv, async () => {
        for (let i = 0; i < n; i++) { const k = addDays(st.k, i * step); setShift(k, st.id, k0 ? 'Tură modificată' : 'Tură adăugată'); setDay(k, { start: st.start || null, end: st.end || null, brk: st.brk ? +st.brk : null }); }
        save(); await new Promise(r => setTimeout(r, 250));
      }).then(() => { setTimeout(() => { closeSheet(); toast(n > 1 ? `${n} ture salvate` : 'Tură salvată'); const d = parseKey(st.k); ui.cal = { y: d.getFullYear(), m: d.getMonth() }; ui.sel = st.k; nav.refresh(0, true); }, 500); });
    });
  });
}
actions['add-shift'] = () => shiftSheet(null);
actions['edit-shift'] = el => shiftSheet(el.dataset.k);

/* ═════════════ PONTAJ ═════════════ */
export function viewPontaj() {
  ui.pm ||= curYM(); const { y, m } = ui.pm; const mode = ui.pmode || 'luna';
  const seg = `<div class="seg">${[['luna', 'Luna curentă'], ['istoric', 'Istoric']].map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-act="pmode" data-v="${k}">${l}</button>`).join('')}<i class="seg-ind" style="--n:2;--x:${mode === 'luna' ? 0 : 1}"></i></div>`;
  if (mode === 'istoric') {
    const yr = ui.py || y;
    const months = Array.from({ length: 12 }, (_, i) => ({ i, p: pontaj(yr, i) })).filter(x => x.p.shifts || x.p.worked);
    const tot = months.reduce((a, x) => { for (const f of ['worked', 'night', 'weekend', 'holiday', 'extra', 'shifts']) a[f] = (a[f] || 0) + x.p[f]; return a; }, {});
    return `${pageHead('Pontaj', 'Ore lucrate și drepturi de timp liber')}${seg}
      <div class="month-nav"><button class="icon-btn" data-act="pyear" data-d="-1" aria-label="Anul anterior">${ic('left')}</button><div class="mn-title"><b>${yr}</b><small>Anual</small></div><button class="icon-btn" data-act="pyear" data-d="1" aria-label="Anul următor">${ic('right')}</button></div>
      ${months.length ? `<section class="card">${bars(Array.from({ length: 12 }, (_, i) => ({ label: MONTHS[i].slice(0, 1).toUpperCase(), value: pontaj(yr, i).worked })))}</section>
      <div class="stat-grid three"><div class="stat"><b>${fmtH(tot.worked)}</b><span>ore în ${yr}</span></div><div class="stat"><b>${tot.shifts}</b><span>ture</span></div><div class="stat"><b>${fmtH(tot.night)}</b><span>ore noapte</span></div></div>
      <section class="card table-card"><table class="tbl"><thead><tr><th>Luna</th><th>Ore</th><th>Noapte</th><th>Weekend</th><th>Sărb.</th><th>Supl.</th></tr></thead><tbody>
      ${months.map(({ i, p }) => `<tr data-act="pgo" data-y="${yr}" data-m="${i}"><td>${cap(MONTHS[i])}</td><td>${fmtH(p.worked)}</td><td>${fmtH(p.night)}</td><td>${fmtH(p.weekend)}</td><td>${fmtH(p.holiday)}</td><td>${fmtH(p.extra)}</td></tr>`).join('')}
      </tbody></table></section>` : empty('chart', 'Niciun pontaj în anul ăsta', 'Încarcă o planificare ca să-ți calculez orele.', `<button class="btn primary" data-go="import">${ic('camera')} Încarcă planificarea</button>`)}`;
  }
  const p = pontaj(y, m); const rb = recoveryBalance(todayKey());
  const rows = [['Ore lucrate', p.worked, 'h', 'clock'], ['Ore de zi', p.day, 'h', 'sun'], ['Ore de noapte', p.night, 'h', 'moon'], ['Ore de weekend', p.weekend, 'h', 'cal'], ['Ore în sărbători legale', p.holiday, 'h', 'star'], ['Ore suplimentare', p.extra, 'h', 'zap'], ['Ore recuperate', p.recovered, 'h', 'recover'], ['Ore de recuperat (total)', rb.owed, 'h', 'history'], ['Zile lucrate', p.workDays, '', 'briefcase'], ['Zile libere', p.freeDays + p.recDays, '', 'palm'], ['Concediu de odihnă', p.leaveDays, 'zile', 'palm'], ['Concediu medical', p.sickDays, 'zile', 'alert']];
  return `${pageHead('Pontaj', 'Ore lucrate și drepturi de timp liber')}${seg}${monthNav(y, m, 'pmonth')}
    ${calHero(y, m, p)}
    <p class="tiles-note">Norma lunii: ${p.norm.days} zile lucrătoare × 8 h = ${p.norm.hours} h</p>
    <div class="pm-tiles">${rows.map(([l, v, u, i], idx) => `<div class="pmt ${v ? '' : 'zero'}" style="--i:${idx};--k:${['#4D94FF', '#E8B94F', '#A78BFA', '#38BDF8', '#E8B94F', '#F59E0B', '#20B879', '#F97316', '#4D94FF', '#20B879', '#2DD4BF', '#EF4444'][idx]}"><span class="pmt-ic">${ic(i)}</span><b>${u === 'h' ? fmtH(v) : v}<small>${u === 'h' ? ' h' : u ? ' ' + u : ''}</small></b><span class="pmt-l">${l}</span></div>`).join('')}</div>
    <button class="menu-row card" data-go="recuperari"><span class="mr-ic">${ic('recover')}</span><span class="mr-t"><b>Recuperări</b><small>${fmtH(rb.owed)} h de compensat cu timp liber</small></span>${ic('right')}</button>
    ${p.forced ? `<div class="note-box warn">${ic('alert')} ${p.forced} ${p.forced === 1 ? 'forțare' : 'forțări'} luna aceasta (sub 12 h pauză între ture).</div>` : ''}
    <section class="card"><div class="card-head"><h2>Exportă raportul</h2></div><div class="btn-row three"><button class="btn ghost" data-act="exp" data-f="pdf" data-busy="PDF">${ic('pdf')} PDF</button><button class="btn ghost" data-act="exp" data-f="xlsx" data-busy="Excel">${ic('sheet')} Excel</button><button class="btn ghost" data-act="exp" data-f="csv" data-busy="CSV">${ic('down')} CSV</button></div></section>`;
}
actions.pmode = el => { ui.pmode = el.dataset.v; nav.refresh(0); };
actions.pmonth = el => { ui.pm = shiftMonth(ui.pm.y, ui.pm.m, +el.dataset.d); nav.refresh(+el.dataset.d); };
actions.pyear = el => { ui.py = (ui.py || ui.pm.y) + +el.dataset.d; nav.refresh(+el.dataset.d); };
actions.pgo = el => { ui.pm = { y: +el.dataset.y, m: +el.dataset.m }; ui.pmode = 'luna'; nav.refresh(0); };

/* ═════════════ RAPOARTE ═════════════ */
export function viewReports() {
  const tab = ui.repTab; const { y, m } = curYM();
  let months = [];
  if (tab === 'luna') months = [{ y, m }];
  else if (tab === 'trim') { const q = Math.floor(m / 3) * 3; months = [0, 1, 2].map(i => ({ y, m: q + i })); }
  else months = Array.from({ length: 12 }, (_, i) => ({ y, m: i }));
  const ps = months.map(x => ({ ...x, p: pontaj(x.y, x.m), c: calc(x.y, x.m) }));
  const sum = f => ps.reduce((a, x) => a + x.p[f], 0);
  const label = tab === 'luna' ? `${MONTHS[m]} ${y}` : tab === 'trim' ? `T${Math.floor(m / 3) + 1} ${y}` : `${y}`;
  const prevM = shiftMonth(y, m, -1); const prevWorked = pontaj(prevM.y, prevM.m).worked;
  const chg = tab === 'luna' && prevWorked ? (sum('worked') - prevWorked) / prevWorked * 100 : null;
  const dayBars = tab === 'luna' ? (() => { const arr = [0, 0, 0, 0, 0, 0, 0]; for (let d = 1; d <= daysIn(y, m); d++) arr[monIndex(new Date(y, m, d))] += dayHours(key(y, m, d)).worked; return DOW_MON.map((l, i) => ({ label: l, value: arr[i] })); })() : ps.map(x => ({ label: MONTHS[x.m].slice(0, 3), value: x.p.worked }));
  const tiles = [['moon', sum('night'), 'Noapte'], ['cal', sum('weekend'), 'Weekend'], ['star', sum('holiday'), 'Sărbători'], ['zap', sum('extra'), 'Suplimentare'], ['recover', ps.reduce((a, x) => a + x.p.recovered, 0), 'Recuperate'], ['briefcase', sum('shifts'), 'Ture']];
  return `${pageHead('Rapoarte', label)}
    <div class="seg">${[['luna', 'Lună'], ['trim', 'Trimestru'], ['an', 'An']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="rtab" data-v="${k}">${l}</button>`).join('')}<i class="seg-ind" style="--n:3;--x:${['luna', 'trim', 'an'].indexOf(tab)}"></i></div>
    ${planStats()}
    <section class="card"><div class="card-head"><h2>Ore lucrate</h2>${chg != null ? `<span class="trend ${chg >= 0 ? 'up' : 'down'}">${ic('trend')} ${chg >= 0 ? '+' : ''}${chg.toFixed(0)}%</span>` : ''}</div>
      <div class="big-num"><b data-count="${sum('worked')}" data-fmt="h">0</b><span>h</span></div>${bars(dayBars)}</section>
    <div class="stat-grid three">${tiles.map(([i, v, l]) => `<div class="stat"><span class="stat-ic">${ic(i)}</span><b>${i === 'briefcase' ? v : fmtH(v) + ' h'}</b><span>${l}</span></div>`).join('')}</div>
    ${ps.some(x => x.c.hasProfile) && ps.length > 1 ? `<section class="card"><div class="card-head"><h2>Evoluție salarială estimată</h2></div>${line(ps.map(x => ({ label: MONTHS[x.m].slice(0, 3), value: x.c.net })), { color: 'var(--gold)', fmt: v => lei(v) })}</section>` : ''}
    <section class="card"><div class="card-head"><h2>Exportă</h2></div><div class="btn-row three"><button class="btn ghost" data-act="exp" data-f="pdf" data-what="rep" data-busy="PDF">${ic('pdf')} PDF</button><button class="btn ghost" data-act="exp" data-f="xlsx" data-what="rep" data-busy="Excel">${ic('sheet')} Excel</button><button class="btn ghost" data-act="exp" data-f="csv" data-what="rep" data-busy="CSV">${ic('down')} CSV</button></div></section>`;
}
actions.rtab = el => { ui.repTab = el.dataset.v; nav.refresh(0); };

/* ═════════════ EXPORT (PDF / Excel / CSV) ═════════════ */
function exportRows(what) {
  if (what === 'sal') {
    const { y, m } = ui.sm; const c = calc(y, m);
    return { title: `Salariu ${MONTHS[m]} ${y}`, head: ['Componentă', 'Statut', 'Sumă (lei)', 'Sursă'], rows: [...c.comp.map(x => [x.name, STATUS[x.status].label, Math.round(x.amount), `${x.source} ${x.article}`]), ['Total brut realizat', '', Math.round(c.brutRealizat), ''], ...c.deductions.map(x => [x.name, STATUS[x.status].label, -Math.round(x.amount), `${x.source} ${x.article}`]), ['Rest de plată', '', Math.round(c.net), ''], ['Norme hrană + echipare', '', Math.round(c.hrana + c.echipare), ''], ['Total pe card', '', Math.round(c.card), '']] };
  }
  if (what === 'rep') {
    const { y } = curYM();
    return { title: `Raport ${y}`, head: ['Luna', 'Ore lucrate', 'Ture', 'Noapte', 'Weekend', 'Sărbători', 'Suplimentare', 'Recuperate'], rows: Array.from({ length: 12 }, (_, i) => { const p = pontaj(y, i); return [cap(MONTHS[i]), +p.worked.toFixed(1), p.shifts, +p.night.toFixed(1), +p.weekend.toFixed(1), +p.holiday.toFixed(1), +p.extra.toFixed(1), +p.recovered.toFixed(1)]; }) };
  }
  const { y, m } = ui.pm || curYM();
  const rows = [];
  for (let d = 1; d <= daysIn(y, m); d++) { const k = key(y, m, d); const s = shiftOf(k); const h = dayHours(k);
    rows.push([`${String(d).padStart(2, '0')}.${String(m + 1).padStart(2, '0')}.${y}`, DOW[parseKey(k).getDay()], s ? s.t.name : '', s && s.start ? `${s.start}-${s.end}` : '', +h.worked.toFixed(2), +h.night.toFixed(2), +h.weekend.toFixed(2), +h.holiday.toFixed(2), +h.extra.toFixed(2), isForced(k) ? 'da' : '']); }
  return { title: `Pontaj ${MONTHS[m]} ${y}`, head: ['Data', 'Ziua', 'Tura', 'Program', 'Ore', 'Noapte', 'Weekend', 'Sărbători', 'Suplimentare', 'Forțare'], rows };
}
const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ȘșŞş]/g, c => (c === 'Ș' || c === 'Ş' ? 'S' : 's')).replace(/[ȚțŢţ]/g, c => (c === 'Ț' || c === 'Ţ' ? 'T' : 't'));
actions.exp = el => busy(el, async () => {
  const { title, head, rows } = exportRows(el.dataset.what || 'pontaj'); const f = el.dataset.f;
  const name = title.toLowerCase().replace(/\s+/g, '-');
  if (f === 'csv') { const csv = [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n'); download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${name}.csv`); }
  else if (f === 'xlsx') { const XLSX = await loadScript('vendor/xlsx.full.min.js', 'XLSX'); const ws = XLSX.utils.aoa_to_sheet([[title], [], head, ...rows]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'WorkShift'); XLSX.writeFile(wb, `${name}.xlsx`); }
  else {
    const J = await loadScript('vendor/jspdf.umd.min.js', 'jspdf'); const doc = new J.jsPDF({ orientation: head.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(); let yy = 48;
    doc.setFillColor(7, 26, 53); doc.rect(0, 0, W, 34, 'F'); doc.setTextColor(255); doc.setFontSize(12); doc.text('WorkShift', 28, 22); doc.setTextColor(232, 185, 79); doc.text('Turele tale, mereu sub control!', W - 28, 22, { align: 'right' });
    doc.setTextColor(7, 26, 53); doc.setFontSize(16); doc.text(plain(title), 28, yy); yy += 22;
    const cw = (W - 56) / head.length; doc.setFontSize(9);
    const rowOut = (r, bold) => { if (yy > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); yy = 40; } if (bold) { doc.setFillColor(238, 243, 251); doc.rect(28, yy - 11, W - 56, 16, 'F'); } r.forEach((c, i) => doc.text(plain(String(c)).slice(0, Math.floor(cw / 4.6)), 30 + i * cw, yy)); yy += 16; };
    rowOut(head, true); rows.forEach(r => rowOut(r));
    doc.setFontSize(8); doc.setTextColor(120); doc.text(plain('Generat de WorkShift. Valorile salariale sunt estimari; fluturasul oficial este cel valabil.'), 28, doc.internal.pageSize.getHeight() - 20);
    doc.save(`${name}.pdf`);
  }
  audit(`Export ${f.toUpperCase()}: ${title}`);
});
