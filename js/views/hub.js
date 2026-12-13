// 2026-12-13, the user's "Police Hub" brief and home picture: Acasă laid out like the picture (welcome banner, active
// planning, next shift, four shortcuts, operative status, salary, alarm, useful info) and a shift calendar with a live
// shift card, seven kinds of day, "Colegi în serviciu", a day sheet, planning statistics and notifications.
// Everything comes from the saved planning, the team planning and the payslips; nothing here is invented. The state
// coat of arms and the "POLIȚIA" lettering from the picture are left out on purpose (official insignia).
import { S, save, typeById } from '../store.js';
import { MONTHS, DOW, key, addDays, todayKey, parseKey, daysIn, monIndex, shiftMonth, longDate } from '../dates.js';
import { shiftOf, spanOf, dayHours, pontaj, holidayName } from '../model.js';
import { calc, RULESETS } from '../salary.js';
import { $, $$, esc, fmtH, actions, ui, nav, openSheet, closeSheet, reduced, haptic } from '../core.js';
import { ic, mark } from '../icons.js';
import { status, dur, relDay, fullName, avatar, unread } from './shared.js';
import { merged } from '../validate.js';
import { samePeople, samePeopleLoose } from '../people.js';
import { isLeave, baseKind } from '../kinds.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dm = k => { const d = parseKey(k); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`; };
const ini = n => String(n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const isNight = (start) => !!start && (+start.slice(0, 2) >= 18 || +start.slice(0, 2) < 5);

/* ── the seven kinds of day, each with its own colour and mark ── */
export const KINDS = {
  day: { c: '#3B82F6', l: 'Zi', i: 'sun' },
  night: { c: '#8B5CF6', l: 'Noapte', i: 'moon' },
  h24: { c: '#06B6D4', l: '24 de ore', i: 'clock' },
  free: { c: '#22C55E', l: 'Liber', i: 'palm' },
  leave: { c: '#F59E0B', l: 'Concediu', i: 'palm' },
  rec: { c: '#14B8A6', l: 'Recuperare', i: 'recover' },
  swap: { c: '#F97316', l: 'Schimb de tură', i: 'swap' },
};
export function kindOf(k) {
  const s = shiftOf(k); if (!s) return null; const t = s.t;
  if (baseKind(t) === 'REC') return 'rec';
  if (isLeave(t)) return 'leave';
  if (!t.work) return 'free';
  const sp = spanOf(k);
  if (sp && (sp.e - sp.s) / 36e5 >= 20) return 'h24';
  return isNight(s.start) ? 'night' : 'day';
}
export const legendHTML = () => `<div class="ph-legend">${Object.entries(KINDS).map(([k, v]) => `<span class="k-${k}" style="--d:${v.c}"><i></i>${v.l}</span>`).join('')}</div>`;

/* ── faces and grades of the team (from the online team, cached on the device) ── */
const faceOf = n => { const f = S.teamFaces || {}; return f[n] || Object.entries(f).find(([fn]) => samePeopleLoose(fn, n))?.[1] || ''; };
const gradeOf = n => { const g = S.teamGrades || {}; const v = g[n] || Object.entries(g).find(([gn]) => samePeopleLoose(gn, n))?.[1];
  if (v) return v; const t = (S.team || []).find(x => samePeopleLoose(x.name, n)); return t?.role && t.role !== 'Coleg de tură' ? t.role : ''; };
const face = (url, name, cls = '') => url ? `<img class="du-av ${cls}" src="${esc(url)}" alt="">` : `<span class="du-av ini ${cls}">${esc(ini(name))}</span>`;
const placeOf = () => S.profile.subunitate || S.profile.structura || S.profile.inspectorat || '';

/* ═════════════ ACASĂ ═════════════ */
export function homeHub(tk, storyRow) {
  const st = status(); const n = unread(); const pr = S.profile;
  const nm = pr.nume ? cap(pr.nume.toLowerCase()) : (pr.prenume || '');
  const who = nm ? `${esc(pr.grad ? cap(pr.grad) : 'Agent')} ${esc(nm)}!` : '';
  const { y, m } = { y: new Date().getFullYear(), m: new Date().getMonth() };
  // this week, Monday to Sunday: hours already worked against the hours planned
  const mon = addDays(tk, -monIndex(parseKey(tk))); let planned = 0, done = 0; const now = Date.now();
  for (let i = 0; i < 7; i++) { const k = addDays(mon, i); const h = dayHours(k).worked; planned += h; const sp = spanOf(k);
    if (sp && sp.t.work) done += sp.e.getTime() <= now ? h : sp.s.getTime() < now ? Math.min(h, (now - sp.s) / 36e5) : 0; }
  const wPct = planned ? Math.min(1, done / planned) : 0;
  const sun = addDays(mon, 6); const m0 = parseKey(mon), m1 = parseKey(sun); const range = m0.getMonth() === m1.getMonth() ? `${m0.getDate()} – ${m1.getDate()} ${MONTHS[m1.getMonth()].slice(0, 3)}` : `${m0.getDate()} ${MONTHS[m0.getMonth()].slice(0, 3)} – ${m1.getDate()} ${MONTHS[m1.getMonth()].slice(0, 3)}`;
  const nx = st.on ? { key: st.key, s: st.s, e: st.e, t: st.t } : st.next;
  const plan = `<section class="ph-plan">
      <button class="ph-plan-l" data-go="pontaj"><span class="ph-plan-ic">${ic('cal')}</span><span class="ph-plan-t"><small>Planificare activă</small><b><span data-count="${done}" data-fmt="h">0</span>h <i>/ ${fmtH(planned)}h</i></b>
        <span class="ph-bar"><i style="--p:${wPct}"></i></span><small>Săptămâna ${range}</small></span></button>
      <button class="ph-plan-r" ${nx ? `data-go="tura/${nx.key}"` : 'data-go="cal"'}><span class="ph-plan-ic2">${ic('clock')}</span><span class="ph-plan-t"><small>${st.on ? 'În tură acum' : 'Următoarea tură'}</small>
        ${nx ? `<b>${esc(cap(DOW[parseKey(nx.key).getDay()]))}, ${dm(nx.key)}</b><em>${hm(nx.s)} – ${hm(nx.e)}</em>` : '<b>—</b><em>Nicio tură viitoare</em>'}</span></button>
    </section>`;
  const tiles = `<div class="ph-tiles">${[['cal', 'cal', 'Planificare ture'], ['salariu', 'wallet', 'Salariu & Venituri'], ['rapoarte', 'chart', 'Rapoarte & Statistici'], ['setari', 'gear', 'Setări']]
    .map(([r, i, l], j) => `<button class="ph-tile" data-go="${r}" style="--i:${j}"><span>${ic(i)}</span><b>${l}</b></button>`).join('')}</div>`;
  return `<section class="ph-hero">
      <div class="ph-photo" aria-hidden="true"></div>
      <div class="ph-top"><span class="ph-logo">${mark('m-hx')}</span><div class="ph-brand"><b>WorkShift</b><span>Profesionalism. Integritate. Siguranță.</span></div>
        <button class="ph-bell" data-go="notificari" aria-label="Notificări">${ic('bell')}${n ? `<span class="badge">${n > 9 ? '9+' : n}</span>` : ''}</button>
        <button class="ph-me" data-go="profil" aria-label="Profil">${avatar(40)}</button></div>
      <div class="ph-hello"><span>Bine ai revenit${who ? ',' : '!'}</span>${who ? `<h1>${who}</h1>` : ''}<p>„Împreună pentru o societate mai sigură.”</p></div>
    </section>
    ${storyRow}
    <div class="ph-body">
      ${plan}${tiles}
      ${opStatus(st, tk)}
      ${salaryCard(y, m)}
      <button class="ph-alarm" data-go="patrula"><span class="ph-siren" aria-hidden="true"><i></i></span><span class="ph-al-t"><b>ALARMĂ</b><small>Solicită imediat sprijin!</small></span><span class="ph-al-b">Activează Alarma ${ic('right')}</span></button>
      <div class="ph-sec"><h2>${ic('bulb')} Informații Utile</h2><button class="link" data-go="notificari">Vezi toate <span class="arr">→</span></button></div>
      <div class="ph-tiles small">${[['ph-legis', 'scale', 'Legislație'], ['ph-proc', 'file', 'Proceduri'], ['colegi', 'phone', 'Contacte'], ['notificari', 'info', 'Anunțuri']]
        .map(([r, i, l], j) => `<button class="ph-tile" ${r.startsWith('ph-') ? `data-act="${r}"` : `data-go="${r}"`} style="--i:${j + 4}"><span>${ic(i)}</span><b>${l}</b></button>`).join('')}</div>
    </div>`;
}
/** "Status operativ": on duty / next shift, and how many people from the planning are working right now. */
function opStatus(st, tk) {
  const now = new Date();
  let onNow = 0;
  for (const days of Object.values(merged().roster)) for (const k of [addDays(tk, -1), tk]) {
    const t = typeById(days[k]); if (!t || !t.work || !t.start || !t.end) continue;
    const a = new Date(`${k}T${t.start}:00`); let b = new Date(`${k}T${t.end}:00`); if (b <= a) b = new Date(b.getTime() + 864e5);
    if (now >= a && now < b) { onNow++; break; }
  }
  const sleeping = !!S.settings.sleeping;
  const [cls, title, sub] = st.on ? ['on', 'Disponibil pentru misiuni', `Statut actual: Activ · până la ${hm(st.e)}`]
    : st.next ? ['off', 'Liber', `Statut actual: Liber · tura ${relDay(st.next.key).toLowerCase()} la ${hm(st.next.s)}`] : ['off', 'Liber', 'Statut actual: Liber'];
  return `<div class="ph-sec"><h2><i class="ph-dot ${cls}"></i> Status Operativ</h2>${st.on ? `<span class="ph-live">Live <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/></svg></span>` : ''}</div>
    <button class="ph-status ${cls}" data-go="patrula"><span class="ph-shield"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="sh" d="M12 2.5 20 5.5v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6Z"/>${st.on ? '<path class="ck" d="m8 12 3 3 5-6"/>' : '<path class="ck" d="M9 12h6"/>'}</svg></span><span class="ph-st-t"><b>${title}${sleeping ? ' · somn' : ''}</b><small>${esc(sub)}</small></span>
      <span class="ph-st-r">${ic('users')}<small>Echipaj<br>disponibil: ${onNow}</small></span></button>`;
}
function salaryCard(y, m) {
  const c = calc(y, m); const pm = shiftMonth(y, m, -1); const p = calc(pm.y, pm.m);
  const last = Object.keys(S.payslips || {}).sort().pop();
  const ch = c.hasProfile && p.hasProfile && p.card ? (c.card - p.card) / p.card * 100 : null;
  const right = last ? (() => { const [ly, lm] = last.split('-').map(Number); return `<span class="ph-sal-r"><small>Ultima plată</small><b>${cap(MONTHS[lm - 1])} ${ly}</b><em>${ic('check')} Finalizată</em></span>`; })()
    : '<span class="ph-sal-r"><small>Ultima plată</small><b>—</b><em class="no">Scanează fluturașul</em></span>';
  return `<div class="ph-sec"><h2><span class="ph-coins" aria-hidden="true"><i></i><i></i><i></i></span> Situație Salarială</h2></div>
    <button class="ph-sal" data-go="salariu"><span class="ph-sal-l"><small>Salariu luna curentă</small>${c.hasProfile ? `<b><span data-count="${c.card}" data-fmt="lei">0</span> lei</b>` : '<b class="no">—</b>'}
      ${ch != null ? `<em class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '↑ +' : '↓ '}${ch.toFixed(0)}% față de luna trecută</em>` : `<em>${c.hasProfile ? 'estimare din turele lunii' : 'fără fluturaș scanat'}</em>`}</span>
      ${right}${ic('right')}</button>`;
}
actions['ph-proc'] = () => {
  const steps = [
    ['alert', 'Alarmă', 'Patrula → ții apăsat butonul 1 secundă. Colegii din tură primesc notificare, harta și Waze.'],
    ['swap', 'Schimb de tură', 'Alegi ziua, alegi colegul, trimiți. Programul se schimbă doar după ce colegul acceptă.'],
    ['camera', 'Planificarea nouă', 'Acasă → Încarcă: poză, Excel sau text. Se înlocuiește doar luna încărcată.'],
    ['clock', 'Ore peste program', 'În tură: „Am stat peste program”. Orele intră în pontaj și la recuperări (90 de zile).'],
    ['wallet', 'Fluturașul', 'Salariu → Scanează fluturașul. Suma estimată se calibrează după el.'],
  ];
  openSheet(() => `<div class="sheet-head"><div><h3>Proceduri</h3><p class="muted small">Cum faci lucrurile importante în aplicație</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body ph-legis">${steps.map(([i, t, d], n) => `<div class="ph-lg ph-pr" style="--i:${n}"><b>${ic(i)} ${esc(t)}</b><small>${esc(d)}</small></div>`).join('')}</div>`);
};
actions['ph-legis'] = () => {
  const seen = new Set(); const rows = [];
  for (const r of Object.values(RULESETS[0].rules)) { const id = `${r.source}|${r.article}`; if (!r.source || seen.has(id) || /fluturașul tău$/.test(r.source)) continue; seen.add(id); rows.push(r); }
  openSheet(() => `<div class="sheet-head"><div><h3>Legislație</h3><p class="muted small">Ce folosește aplicația la ore și salariu · ${esc(RULESETS[0].title)}</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body ph-legis">${rows.map((r, i) => `<div class="ph-lg" style="--i:${i}"><b>${esc(r.name)}</b><span>${esc(r.source)}${r.article && r.article !== '—' ? ` · ${esc(r.article)}` : ''}</span>${r.condition ? `<small>${esc(r.condition)}</small>` : ''}</div>`).join('')}
      <p class="muted small">Textul oficial al legilor îl găsești pe legislatie.just.ro.</p></div>`);
};

/* ═════════════ CALENDAR: tura în desfășurare, live ═════════════ */
export function liveCard() {
  const st = status(); const now = Date.now();
  if (!st.on && !st.next) return '';
  const sp = st.on ? { key: st.key, s: st.s, e: st.e, t: st.t } : st.next;
  const k = kindOf(sp.key) || 'day'; const len = sp.e - sp.s;
  const pct = st.on ? Math.min(1, (now - sp.s) / len) : 0;
  return `<button class="ph-livec ${st.on ? 'on' : ''}" data-act="ph-day" data-k="${sp.key}" style="--d:${KINDS[k].c}" data-live-s="${sp.s.getTime()}" data-live-e="${sp.e.getTime()}">
      <div class="lv-top"><span class="lv-st"><i></i>${st.on ? 'În serviciu' : 'Urmează'}</span><span class="lv-date">${esc(cap(DOW[parseKey(sp.key).getDay()]))}, ${parseKey(sp.key).getDate()} ${MONTHS[parseKey(sp.key).getMonth()]}</span></div>
      <div class="lv-mid"><span class="lv-ic">${ic(KINDS[k].i)}</span><div><b>${esc(sp.t.name)}</b><small>Începe ${hm(sp.s)} · se termină ${hm(sp.e)}</small></div>
        <div class="lv-left"><small>${st.on ? 'Timp rămas' : 'Începe în'}</small><b class="lv-cd">${clock((st.on ? sp.e : sp.s) - now)}</b></div></div>
      <div class="lv-bar"><i style="--p:${pct}"></i></div>
    </button>`;
}
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60;
  return h >= 48 ? `${Math.floor(h / 24)}z ${h % 24}h` : `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
// one ticker for the live cards, only while one is on screen and the page is visible
setInterval(() => {
  if (document.hidden) return; const cards = $$('[data-live-s]'); if (!cards.length) return; const now = Date.now();
  for (const el of cards) {
    const s = +el.dataset.liveS, e = +el.dataset.liveE; const on = now >= s && now < e;
    if (now >= e || on !== el.classList.contains('on')) { if (ui.route === 'cal') nav.refresh(0, true); return; }
    const cd = $('.lv-cd', el); if (cd) cd.textContent = clock((on ? e : s) - now);
    const bar = $('.lv-bar i', el); if (bar && on) bar.style.setProperty('--p', Math.min(1, (now - s) / (e - s)));
  }
}, 1000);

/* ═════════════ COLEGI ÎN SERVICIU ═════════════ */
const ST = { on: ['În serviciu', 0], soon: ['Urmează să intre', 1], plan: ['Programat', 2], done: ['A terminat serviciul', 3], leave: ['Concediu', 4], off: ['Liber', 5] };
function personStatus(k, t, now) {
  if (!t) return null;
  if (!t.work) return isLeave(t) ? 'leave' : 'off';
  if (!t.start || !t.end) return 'plan';
  const a = new Date(`${k}T${t.start}:00`); let b = new Date(`${k}T${t.end}:00`); if (b <= a) b = new Date(b.getTime() + 864e5);
  return now < a ? 'soon' : now < b ? 'on' : 'done';
}
/** Everyone in the planning that day (the user's own planning or the team's), one row per person. */
export function dutyPeople(k) {
  const now = new Date(); const me = fullName() || 'Tu'; const out = [];
  const add = (name, id, isMe) => { const t = typeById(id); const st = personStatus(k, t, now); if (!st) return;
    const dup = out.find(p => samePeopleLoose(p.name, name)); if (dup) { if (isMe) Object.assign(dup, { me: true }); return; }
    out.push({ name, t, st, me: isMe }); };
  if (S.shifts[k]) add(me, S.shifts[k], true);
  for (const [nm, days] of Object.entries(merged().roster)) { if (S.shifts[k] && (samePeople(nm, me) || (S.cloudName && samePeople(nm, S.cloudName)))) continue; if (days[k]) add(nm, days[k], false); }
  const order = S.types.map(t => t.id);
  return out.sort((a, b) => (ST[a.st][1] - ST[b.st][1]) || (order.indexOf(a.t.id) - order.indexOf(b.t.id)) || (b.me - a.me) || a.name.localeCompare(b.name, 'ro'));
}
export function dutyHTML(k) {
  if (!Object.keys(S.roster || {}).length) return `<section class="ph-duty"><h3>${ic('users')} Colegi în serviciu</h3><p class="muted small">Încarcă planificarea sau intră în echipă ca să vezi colegii programați.</p></section>`;
  const ps = dutyPeople(k); const f = ui.dutyF || 'all';
  const counts = {}; for (const p of ps) counts[p.st] = (counts[p.st] || 0) + 1;
  const work = ps.filter(p => p.t.work).length;
  const filters = [['all', 'Toți', ps.length], ['on', 'În serviciu', counts.on || 0], ['soon', 'Urmează', counts.soon || 0], ['done', 'Au terminat', counts.done || 0], ['off', 'Liberi și concediu', (counts.off || 0) + (counts.leave || 0)]].filter(([id, , n]) => id === 'all' || n);
  const sw = Object.entries(S.swapMarks || {}).filter(([, d]) => d[k]);
  return `<section class="ph-duty" data-f="${f}">
    <div class="ph-duty-h"><h3>${ic('users')} Colegi în serviciu</h3><span>${work} ${work === 1 ? 'programat' : 'programați'}</span></div>
    <div class="ph-flt" role="tablist">${filters.map(([id, l, n]) => `<button class="${f === id ? 'on' : ''}" data-act="ph-flt" data-f="${id}" role="tab">${l}<em>${n}</em></button>`).join('')}</div>
    <div class="ph-plist">${ps.length ? ps.map((p, i) => { const g = p.me ? (S.profile.grad || '') : gradeOf(p.name); const sp = p.me ? shiftOf(k) : null;
      const time = p.t.start ? `${sp?.start || p.t.start} – ${sp?.end || p.t.end}` : p.t.work ? p.t.name : '';
      const swd = (S.swapMarks?.[p.me ? S.cloudName : p.name] || {})[k];
      return `<button class="ph-p s-${p.st} ${p.st === 'leave' ? 's-off' : ''} ${p.me ? 'me' : ''}" data-act="ph-person" data-n="${esc(p.me ? '' : p.name)}" data-k="${k}" style="--i:${i};--c:${p.t.color}">
        ${p.me ? face(S.profile.foto || faceOf(S.cloudName || ''), p.name) : face(faceOf(p.name), p.name)}
        <span class="ph-pt"><b>${esc(p.me ? `${p.name} (tu)` : p.name)}</b><small>${[g && esc(cap(g)), p.me && placeOf() ? esc(placeOf()) : ''].filter(Boolean).join(' · ') || esc(p.t.name)}</small>
          <span class="ph-pc"><i class="tc" style="--c:${p.t.color}">${esc(p.t.code)}</i>${esc(time)}${swd ? ` <em class="sw">⇄ ${esc(swd)}</em>` : ''}</span></span>
        <span class="ph-ps"><i></i>${ST[p.st][0]}</span></button>`; }).join('') : '<p class="muted small">Nimeni din planificare în ziua asta.</p>'}</div>
    ${sw.length ? `<p class="muted small">${ic('swap')} Schimburi aprobate în ziua asta: ${sw.map(([n, d]) => `${esc(n)} ⇄ ${esc(String(d[k]))}`).join(', ')}</p>` : ''}
  </section>`;
}
actions['ph-flt'] = el => { ui.dutyF = el.dataset.f; const sec = el.closest('.ph-duty'); sec.dataset.f = ui.dutyF; $$('.ph-flt button', sec).forEach(b => b.classList.toggle('on', b === el)); haptic(4); };
actions['ph-person'] = el => {
  const k = el.dataset.k; const name = el.dataset.n;
  if (!name) { nav.go('profil'); return; }
  const row = merged().roster[name] || Object.entries(merged().roster).find(([n]) => samePeopleLoose(n, name))?.[1] || {};
  const days = Array.from({ length: 7 }, (_, i) => addDays(k, i));
  const g = gradeOf(name);
  openSheet(() => `<div class="sheet-head"><div><h3>${esc(name)}</h3><p class="muted small">${g ? esc(cap(g)) : 'Coleg din planificare'}</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><div class="ph-prof">${face(faceOf(name), name, 'big')}</div>
      <div class="ph-week">${days.map((d, i) => { const t = typeById(row[d]); const mine = typeById(S.shifts[d]); const same = t && mine && t.id === mine.id && t.work;
        return `<div class="ph-wd ${same ? 'same' : ''}" style="--i:${i};--c:${t ? t.color : 'var(--border2)'}"><small>${d === todayKey() ? 'Azi' : cap(DOW[parseKey(d).getDay()].slice(0, 2))}</small><b>${parseKey(d).getDate()}</b><em>${t ? esc(t.code) : '·'}</em></div>`; }).join('')}</div>
      <p class="muted small">Verde: aceeași tură cu tine. Programul vine din planificarea încărcată sau a echipei.</p></div>`);
};

/* ═════════════ DETALIILE ZILEI (bottom sheet) ═════════════ */
export function openDay(k) {
  const s = shiftOf(k); const kd = kindOf(k); const ps = dutyPeople(k); const mine = s?.t;
  const mates = mine && mine.work ? ps.filter(p => !p.me && p.t.id === mine.id) : [];
  const total = ps.filter(p => p.t.work).length;
  const notes = S.notes?.[k] || []; const hn = holidayName(k);
  const sw = Object.entries(S.swapMarks || {}).filter(([, d]) => d[k]);
  const local = (S.swaps || []).filter(x => x.date === k);
  haptic(6);
  openSheet(() => `<div class="sheet-head"><div><h3>${esc(cap(longDate(k)))}</h3><p class="muted small">${relDay(k)}${hn ? ` · ${esc(hn)}` : ''}</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body ph-ds">
      <div class="ph-ds-card" style="--d:${kd ? KINDS[kd].c : '#64748B'};--i:0"><span class="lv-ic">${ic(kd ? KINDS[kd].i : 'cal')}</span><div><b>${s ? esc(s.t.name) : 'Nicio tură'}</b><small>${s?.start ? `${s.start} – ${s.end} · ${fmtH(dayHours(k).worked)} h` : s ? 'Fără program orar' : 'Ziua nu e în planificare'}</small></div>${kd ? `<span class="ph-kb k-${kd}" style="--d:${KINDS[kd].c}"><i></i>${KINDS[kd].l}</span>` : ''}</div>
      <div class="ph-ds-row" style="--i:1"><span>Total persoane planificate</span><b>${total}</b></div>
      <div class="ph-ds-sec" style="--i:2"><small>Colegii de pe tura ta${mates.length ? ` · ${mates.length}` : ''}</small>
        ${mates.length ? `<div class="ph-ds-mates">${mates.map(p => `<span>${face(faceOf(p.name), p.name)}<b>${esc(p.name.split(/\s+/)[0])}</b></span>`).join('')}</div>` : `<p class="muted small">${mine?.work ? 'Nimeni altcineva pe aceeași tură.' : 'Nu lucrezi în ziua asta.'}</p>`}</div>
      <div class="ph-ds-sec" style="--i:3"><small>Schimburi</small>
        ${sw.length || local.length ? [...sw.map(([n, d]) => `<p>${ic('check')} Aprobat: ${esc(n)} ⇄ ${esc(String(d[k]))}</p>`), ...local.map(x => `<p>${ic(x.status === 'aprobat' ? 'check' : 'clock')} ${esc(x.with)} · ${esc(x.status)}</p>`)].join('') : '<p class="muted small">Niciun schimb în ziua asta.</p>'}</div>
      <div class="ph-ds-sec" style="--i:4"><small>Observații</small>${notes.length ? notes.map(n => `<p>${esc(n.text)}</p>`).join('') : '<p class="muted small">Nicio observație.</p>'}</div>
      <div class="btn-row" style="--i:5"><button class="btn ghost" data-act="ph-swapday" data-k="${k}">${ic('swap')} Cere schimb</button><button class="btn primary" data-act="ph-openday" data-k="${k}">Deschide ziua ${ic('right')}</button></div>
    </div>`, null, { cls: 'ph-sheet' });
}
actions['ph-day'] = el => openDay(el.dataset.k);
actions['ph-openday'] = el => { closeSheet(true); nav.go(`tura/${el.dataset.k}`); };
actions['ph-swapday'] = el => { ui.sxDay = el.dataset.k; closeSheet(true); nav.go('schimb'); };

/* ═════════════ STATISTICI DE PLANIFICARE ═════════════ */
export function planStats() {
  const now = new Date(); const months = Array.from({ length: 6 }, (_, i) => shiftMonth(now.getFullYear(), now.getMonth(), i - 5));
  const data = months.map(({ y, m }) => { const p = pontaj(y, m); let nights = 0;
    for (let d = 1; d <= daysIn(y, m); d++) { const k = key(y, m, d); if (kindOf(k) === 'night') nights++; }
    return { y, m, p, nights }; });
  if (!data.some(x => x.p.shifts)) return '';
  const max = Math.max(...data.map(x => x.p.worked), 1);
  const sel = ui.psSel ?? data.length - 1; const x = data[Math.min(sel, data.length - 1)];
  return `<section class="card ph-ps-card"><div class="card-head"><h2>Evoluția programului</h2><span class="muted small">ultimele 6 luni</span></div>
    <div class="ph-pbars">${data.map((d, i) => `<button class="${i === sel ? 'on' : ''}" data-act="ph-ps" data-i="${i}" style="--h:${d.p.worked / max};--i:${i}" aria-label="${MONTHS[d.m]} ${d.y}: ${fmtH(d.p.worked)} ore"><em>${d.p.worked ? fmtH(d.p.worked) : ''}</em><i></i><small>${MONTHS[d.m].slice(0, 3)}</small></button>`).join('')}</div>
    <div class="ph-pgrid">${[['briefcase', x.p.shifts, 'ture efectuate'], ['clock', fmtH(x.p.worked) + ' h', 'ore lucrate'], ['moon', x.nights, 'ture de noapte'], ['palm', x.p.freeDays + x.p.recDays, 'zile libere'], ['zap', fmtH(x.p.extra) + ' h', 'ore suplimentare']]
      .map(([i, v, l], j) => `<div style="--i:${j}"><span>${ic(i)}</span><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <p class="muted small">${cap(MONTHS[x.m])} ${x.y}. Atinge o lună ca s-o vezi.</p></section>`;
}
actions['ph-ps'] = el => { ui.psSel = +el.dataset.i; haptic(4); nav.refresh(0, true); };

/* ── a calm confirmation (swap sent, accepted) ── */
export function confirmPop(text) {
  if (reduced()) return;
  const el = document.createElement('div'); el.className = 'ph-pop'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="m15 27 7 7 15-16"/></svg><b>${esc(text)}</b></div>`;
  document.body.appendChild(el); setTimeout(() => el.classList.add('out'), 1100); setTimeout(() => el.remove(), 1500);
}

/* ── notifications that come from the planning itself ── */
export function addNotif(id, kind, title, body, go = '') {
  if (S.notifs.some(n => n.id === id)) return;
  S.notifs.unshift({ id, kind, title, body, go, read: false, c: Date.now() }); if (S.notifs.length > 80) S.notifs.length = 80; save();
}
/** Called with my shifts before and after a planning update: new shifts and changed days, from today on. */
export function noteScheduleChange(before, stamp) {
  const tk = todayKey(); const added = [], changed = [];
  for (const k of new Set([...Object.keys(before), ...Object.keys(S.shifts)])) {
    if (k < tk || before[k] === S.shifts[k]) continue;
    if (!before[k]) added.push(k); else changed.push(k);
  }
  const list = ks => ks.sort().slice(0, 4).map(dm).join(', ') + (ks.length > 4 ? ` și încă ${ks.length - 4}` : '');
  if (changed.length) addNotif(`chg-${stamp}`, 'plan', 'Modificare de program', `${changed.length} ${changed.length === 1 ? 'zi schimbată' : 'zile schimbate'}: ${list(changed)}.`, 'cal');
  if (added.length) addNotif(`new-${stamp}`, 'plan', added.length === 1 ? 'Tură nouă' : 'Ture noi', `${added.length} ${added.length === 1 ? 'zi nouă' : 'zile noi'} în planificare: ${list(added)}.`, 'cal');
}
