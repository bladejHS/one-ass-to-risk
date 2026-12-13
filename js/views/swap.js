// Schimb de tură (2026-12-02, the user: "în meniul rapid schimb de tură, mai spectaculos și mai ușor de utilizat,
// să trimită cerere către celălalt coleg și să-i apară notificare"). Three taps: the day → the colleague → Trimite.
// Colleagues and their shifts come from the team planning; forțare is checked with the same rules as the calendar.
import { S, save } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, busy, openSheet, closeSheet } from '../core.js';
import { ic } from '../icons.js';
import { addDays, todayKey, parseKey, longDate, DOW_SHORT } from '../dates.js';
import { swapOptions, shiftOf } from '../model.js';
import { typeById } from '../store.js';
import * as cloud from '../cloud.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const face = (m, size = 46) => m?.avatar_url ? `<img class="ol-av" src="${esc(m.avatar_url)}" alt="" style="width:${size}px;height:${size}px">` : `<span class="ol-av ini" style="width:${size}px;height:${size}px;font-size:${size * .36}px">${esc(ini(m?.display_name || m?.name))}</span>`;
const chipT = t => t ? `<span class="sx-chip" style="--c:${esc(t.color || '#94A3B8')}"><b>${esc(t.code)}</b><small>${t.start ? `${esc(t.start)}–${esc(t.end)}` : esc(t.name)}</small></span>` : '<span class="sx-chip off"><b>Liber</b><small>fără tură</small></span>';
const asShift = t => t ? { code: t.code, name: t.name, start: t.start || '', end: t.end || '', color: t.color, work: !!t.work } : null;
let data = null, loading = false;

async function load() {
  if (loading) return; loading = true;
  try { await cloud.client(); if (cloud.user()) { const t = await cloud.team(); const reqs = await cloud.requests(); data = { ...t, reqs }; } else data = { members: [], reqs: [] }; }
  catch (e) { data = { error: e.message }; }
  loading = false; if (ui.route === 'schimb') nav.refresh(0, true);
}

export function viewSwap() {
  const tk = todayKey(); ui.sxDay ||= addDays(tk, 1); const day = ui.sxDay;
  if (!data && cloud.configured()) load();
  const online = !!(data && cloud.user() && data.prof?.team_id);
  const meId = cloud.user()?.id;
  // the day strip: the next 28 days, each with my shift
  const strip = Array.from({ length: 28 }, (_, i) => { const k = addDays(tk, i); const t = typeById(S.shifts[k]); const d = parseKey(k);
    return `<button class="sx-day ${k === day ? 'on' : ''} ${t?.work ? 'work' : ''}" data-act="sx-day" data-k="${k}" style="--c:${t ? t.color : '#64748B'}"><span>${i === 0 ? 'Azi' : i === 1 ? 'Mâine' : DOW_SHORT[d.getDay()]}</span><b>${d.getDate()}</b><em>${t ? esc(t.code) : '—'}</em></button>`; }).join('');
  const mine = typeById(S.shifts[day]); const sp = shiftOf(day);
  // colleagues: from the team planning, with the forțare check
  const opts = swapOptions(day); const byName = Object.fromEntries((opts.list || []).map(o => [o.name, o]));
  const members = online ? data.members.filter(m => !m.me) : [];
  const rows = online ? members.map(m => {
    const nm = m.roster_name; const theirsId = nm && S.roster?.[nm]?.[day]; const theirs = theirsId ? typeById(theirsId) : (m.shifts?.[day] ? { ...m.shifts[day], id: null } : null);
    const o = nm ? byName[nm] : null; const same = (theirs?.code || null) === (mine?.code || null);
    const badge = same ? '<span class="sx-b mute">Aceeași tură</span>' : !o ? '<span class="sx-b info">Verifică pauzele</span>' : o.issues.length ? `<span class="sx-b bad">${ic('alert')} Forțare · ${Math.round(Math.min(...o.issues.map(x => x.hours)))} h pauză</span>` : `<span class="sx-b ok">${ic('check')} Fără forțare</span>`;
    return { m, theirs, same, ok: o && !o.issues.length, html: `<button class="sx-mate ${same ? 'dim' : ''}" data-act="sx-pick" data-id="${m.id}" ${same ? 'disabled' : ''}>${face(m)}<span class="sx-mt"><b>${esc(m.display_name)}</b>${badge}</span>${chipT(theirs)}</button>` };
  }).sort((a, b) => (a.same - b.same) || (b.ok - a.ok)) : [];
  const inc = online ? data.reqs.filter(r => r.to_user === meId && r.status === 'pending') : [];
  if (online && S.swapIn !== inc.length) { S.swapIn = inc.length; save(); }   // shown on the calendar ("Ai N cereri în așteptare")
  const out = online ? data.reqs.filter(r => r.from_user === meId && r.status === 'pending') : [];
  const who = id => data?.members?.find(m => m.id === id) || { display_name: 'Coleg' };
  const reqCard = (r, kind) => { const o = who(kind === 'in' ? r.from_user : r.to_user);
    return `<div class="sx-req ${kind}">${face(o, 40)}<div class="sx-rt"><b>${esc(o.display_name)}</b><small>${esc(cap(longDate(r.day)))}</small>
      <span class="sx-rs">${kind === 'in' ? 'Îți dă' : 'Dai'} ${chipT(r.give)} ${ic('swap')} ${kind === 'in' ? 'primește' : 'iei'} ${chipT(r.take)}</span>${r.note ? `<em>„${esc(r.note)}”</em>` : ''}</div>
      ${kind === 'in' ? `<div class="sx-yn"><button class="btn primary" data-act="ol-yes" data-id="${r.id}">${ic('check')} Accept</button><button class="btn ghost" data-act="ol-no" data-id="${r.id}">Refuz</button></div>` : `<button class="btn ghost" data-act="ol-cancel" data-id="${r.id}">Anulează</button>`}</div>`; };
  return `<section class="sx-hero"><div class="sx-h-ic">${ic('swap')}</div><div><h1>Schimb de tură</h1><p>Alege ziua, alege colegul, trimite. Colegul primește notificare.</p></div></section>
    ${inc.length ? `<section class="card sx-in"><div class="card-head"><h2>Cereri primite</h2><span class="badge-n">${inc.length}</span></div>${inc.map(r => reqCard(r, 'in')).join('')}</section>` : ''}
    <section class="card"><div class="card-head"><h2><span class="sx-n">1</span> Ziua</h2></div>
      <div class="sx-strip">${strip}</div>
      <div class="sx-mine" style="--c:${mine ? mine.color : '#64748B'}"><span>Tu, ${esc(longDate(day))}</span>${chipT(mine ? { ...mine, start: sp?.start || mine.start, end: sp?.end || mine.end } : null)}</div></section>
    <section class="card"><div class="card-head"><h2><span class="sx-n">2</span> Cu cine schimbi</h2></div>
      ${!cloud.configured() ? '<p class="muted">Partea online nu e pornită.</p>' : !data ? `<div class="ph-skel" aria-label="Se încarcă">${'<div><i></i><span><b></b><b></b></span></div>'.repeat(3)}</div>` : !online ? `<p class="muted">Ca să trimiți cereri, intră în echipă cu codul.</p><button class="btn primary wide" data-act="team-code">${ic('users')} Am codul echipei</button>` : rows.length ? rows.map(r => r.html).join('') : '<p class="muted">Încă nu e niciun coleg în echipă. Trimite-le codul din Colegi online.</p>'}
      ${online ? '<p class="muted small">Verde: fără forțare pentru niciunul. Roșu: cineva ar avea sub 12 h pauză.</p>' : ''}</section>
    ${out.length ? `<section class="card"><div class="card-head"><h2>Cererile tale</h2></div>${out.map(r => reqCard(r, 'out')).join('')}</section>` : ''}`;
}

actions['sx-day'] = el => { ui.sxDay = el.dataset.k; haptic(4); nav.refresh(0, true); requestAnimationFrame(() => document.querySelector('.sx-day.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })); };
actions['sx-pick'] = el => {
  const m = data.members.find(x => x.id === el.dataset.id); const day = ui.sxDay; if (!m) return;
  const mine = typeById(S.shifts[day]); const nm = m.roster_name; const theirsId = nm && S.roster?.[nm]?.[day];
  const theirs = theirsId ? typeById(theirsId) : (m.shifts?.[day] || null);
  const me = data.members.find(x => x.me) || { display_name: 'Tu' };
  const o = (swapOptions(day).list || []).find(x => x.name === nm);
  openSheet(() => `<div class="sheet-head"><div><h3>Trimite cererea</h3><p class="muted small">${esc(cap(longDate(day)))}</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body">
      <div class="sx-vs"><div>${face(me, 64)}<b>Tu</b>${chipT(mine)}<small>dai</small></div><span class="sx-arrow">${ic('swap')}</span><div>${face(m, 64)}<b>${esc(m.display_name.split(' ')[0])}</b>${chipT(theirs)}<small>îți dă</small></div></div>
      ${o?.issues?.length ? `<div class="sx-warn">${ic('alert')} Forțare: ${o.issues.map(i => `${esc(i.who)} ar avea ${Math.round(i.hours)} h pauză`).join(', ')}.</div>` : o ? `<div class="sx-ok">${ic('check')} Fără forțare pentru niciunul.</div>` : ''}
      <label class="fld"><span>Mesaj (opțional)</span><input class="field" id="sx-note" maxlength="200" placeholder="ex. Am o nuntă sâmbătă, îți rămân dator"></label>
      <button class="btn primary wide sx-send" data-act="sx-send" data-id="${m.id}">${ic('swap')} Trimite cererea către ${esc(m.display_name.split(' ')[0])}</button></div>`);
};
actions['sx-send'] = el => {
  const m = data.members.find(x => x.id === el.dataset.id); const day = ui.sxDay;
  const nm = m.roster_name; const theirsId = nm && S.roster?.[nm]?.[day];
  const give = asShift(typeById(S.shifts[day])); const take = theirsId ? asShift(typeById(theirsId)) : (m.shifts?.[day] || null);
  busy(el, () => cloud.sendRequest({ to: m.id, day, give, take, note: $('#sx-note')?.value.trim() || '' }))
    .then(() => { closeSheet(); haptic(30); import('./hub.js').then(h => h.confirmPop('Cerere trimisă')); toast(`Cerere trimisă. ${m.display_name.split(' ')[0]} primește notificare.`, 'ok'); data = null; nav.refresh(0, true); })
    .catch(e => toast(e.message || String(e), 'err'));
};
/** Live: new requests / answers reload this screen. */
export function invalidateSwap() { data = null; if (ui.route === 'schimb') load(); }
