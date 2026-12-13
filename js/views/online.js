// "Colegii online": sign in, team, members with photos and today's shift, swap requests in and out.
import { S } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, busy, openSheet, closeSheet, confirmSheet } from '../core.js';
import { ic } from '../icons.js';
import { addDays, todayKey, parseKey, longDate } from '../dates.js';
import { pageHead } from './shared.js';
import * as cloud from '../cloud.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const face = (m, size = 44) => m.avatar_url ? `<img class="ol-av" src="${esc(m.avatar_url)}" alt="" style="width:${size}px;height:${size}px">` : `<span class="ol-av ini" style="width:${size}px;height:${size}px;font-size:${size * .36}px">${esc(ini(m.display_name))}</span>`;
const chipOf = s => s ? `<span class="ol-chip" style="--c:${esc(s.color || '#94A3B8')}">${esc(s.code)}</span>` : '<span class="ol-chip off">—</span>';
let cache = null, loading = false;

async function load() {
  if (loading) return; loading = true;
  try { const t = await cloud.team(); const reqs = await cloud.requests(); cache = { ...t, reqs }; }
  catch (e) { cache = { error: e.message || String(e) }; }
  loading = false; if (ui.route === 'colegi') nav.refresh(0, true);
}

export function viewOnline() {
  const head = pageHead('Colegii online', 'Cereri de schimb de tură, între colegii din echipă');
  if (!cloud.configured()) return `${head}<section class="card"><p class="muted">Partea online nu e încă pornită. Când e gata serverul, aici te conectezi cu adresa de e-mail.</p></section>`;
  if (!ui.olBoot) { ui.olBoot = true; cloud.client().then(() => { load(); nav.refresh(0, true); }); return `${head}<div class="ol-wait">${ic('loop')} Se conectează…</div>`; }
  const u = cloud.user();
  if (!u) return `${head}${loginCard()}`;
  if (!cache) { load(); return `${head}<div class="ol-wait">${ic('loop')} Se încarcă echipa…</div>`; }
  if (cache.error) return `${head}<section class="card"><p class="muted">Nu m-am putut conecta: ${esc(cache.error)}</p><button class="btn ghost wide" data-act="ol-reload">${ic('loop')} Încearcă din nou</button></section>`;
  if (!cache.prof?.team_id) return `${head}${teamCard()}`;
  const tk = todayKey(); const meId = u.id;
  const byId = Object.fromEntries(cache.members.map(m => [m.id, m]));
  const inc = cache.reqs.filter(r => r.to_user === meId && r.status === 'pending');
  const out = cache.reqs.filter(r => r.from_user === meId && r.status === 'pending');
  const done = cache.reqs.filter(r => r.status !== 'pending').slice(0, 8);
  const reqRow = (r, kind) => { const o = byId[kind === 'in' ? r.from_user : r.to_user] || { display_name: 'Coleg' };
    return `<div class="ol-req ${kind}"><div class="olr-top">${face(o, 38)}<div><b>${esc(o.display_name)}</b><small>${esc(cap(longDate(r.day)))}</small></div></div>
      <div class="olr-swap"><span>${kind === 'in' ? 'Îți dă' : 'Dai'} ${chipOf(kind === 'in' ? r.give : r.give)}</span>${ic('swap')}<span>${kind === 'in' ? 'Primește' : 'Iei'} ${chipOf(r.take)}</span></div>
      ${r.note ? `<p class="olr-note">„${esc(r.note)}”</p>` : ''}
      ${kind === 'in' ? `<div class="btn-row"><button class="btn primary" data-act="ol-yes" data-id="${r.id}">${ic('check')} Acceptă</button><button class="btn ghost" data-act="ol-no" data-id="${r.id}">Refuză</button></div>` : `<button class="btn ghost wide" data-act="ol-cancel" data-id="${r.id}">Anulează cererea</button>`}</div>`; };
  const members = cache.members.map(m => `<div class="ol-mem ${m.me ? 'me' : ''}">${face(m)}<div class="olm-t"><b>${esc(m.display_name)}${m.me ? ' <em>(tu)</em>' : ''}</b><small>${esc(m.grade || 'Membru al echipei')}</small></div>
      <div class="olm-days">${[0, 1, 2].map(i => { const k = addDays(tk, i); return `<span><i>${i ? ['Azi', 'Mâine', 'Poimâine'][i] : 'Azi'}</i>${chipOf(m.shifts[k])}</span>`; }).join('')}</div>
      ${m.me ? '' : `<button class="icon-btn" data-act="ol-new" data-id="${m.id}" aria-label="Cere schimb cu ${esc(m.display_name)}">${ic('swap')}</button>`}${!m.me && cache.prof.team?.created_by === u.id ? `<button class="icon-btn subtle" data-act="ol-kick" data-id="${m.id}" data-n="${esc(m.display_name)}" aria-label="Scoate din echipă">${ic('trash')}</button>` : ''}</div>`).join('');
  return `${head}
    <section class="ol-team"><button class="ol-tname" data-act="ol-rename" data-v="${esc(cache.prof.team?.name || '')}"><small>Echipa ${ic('pencil')}</small><b>${esc(cache.prof.team?.name || '')}</b></button><button class="ol-code" data-act="ol-code" data-code="${esc(cache.prof.team?.code || '')}">${ic('users')} Cod: <b>${esc(cache.prof.team?.code || '')}</b></button></section>
    ${cache.prof.team?.created_by === u.id ? `<button class="btn ghost wide ol-disp" data-act="disp-upload">${ic('sheet')} Încarcă planificarea dispecerilor (pentru toată echipa)</button>` : ''}
    <button class="btn primary wide ol-share" data-act="ol-code" data-code="${esc(cache.prof.team?.code || '')}">${ic('up')} Trimite codul colegilor</button>
    ${inc.length ? `<section class="card"><div class="card-head"><h2>Cereri primite</h2><span class="badge-n">${inc.length}</span></div>${inc.map(r => reqRow(r, 'in')).join('')}</section>` : ''}
    ${out.length ? `<section class="card"><div class="card-head"><h2>Cererile tale</h2></div>${out.map(r => reqRow(r, 'out')).join('')}</section>` : ''}
    <section class="card"><div class="card-head"><h2>Colegii (${cache.members.length})</h2><button class="link" data-act="ol-reload">${ic('loop')} Actualizează</button></div>${members}
      <p class="muted small">Atinge ${ic('swap')} lângă un coleg ca să-i ceri un schimb. Turele apar așa cum le are fiecare în aplicație.</p></section>
    ${done.length ? `<section class="card"><div class="card-head"><h2>Istoric</h2></div>${done.map(r => { const o = byId[r.from_user === meId ? r.to_user : r.from_user] || { display_name: 'Coleg' }; return `<div class="il-row"><span>${esc(o.display_name)} · ${esc(r.day)}</span><b class="st-${r.status}">${{ accepted: 'Acceptat', declined: 'Refuzat', cancelled: 'Anulat' }[r.status]}</b></div>`; }).join('')}</section>` : ''}
    <div class="btn-row"><button class="btn ghost" data-act="ol-sync">${ic('up')} Trimite turele mele</button><button class="btn ghost" data-act="ol-out">${ic('logout')} Ieși</button></div>
    <button class="btn ghost wide" data-act="team-new">${ic('plus')} Fac o echipă nouă (o părăsesc pe asta)</button>
    <button class="btn danger-ghost wide" data-act="ol-leave">Părăsește echipa</button>`;
}

function loginCard() {
  const sent = ui.olSent;
  if (!ui.olMail) return `<section class="card ol-login"><div class="ol-hero">${ic('users')}</div>
    <h2>Intră în partea online</h2><p class="muted">Contul se leagă de telefonul ăsta. Nu ai nevoie de e-mail sau parolă: numele și poza le iau din profilul tău.</p>
    <button class="btn primary wide" data-act="ol-phone">${ic('check')} Intră</button>
    <p class="muted small">Pe server ajung doar: numele, gradul, poza de profil, turele din următoarele săptămâni și cererile de schimb. Notițele, salariul și restul rămân pe telefon. Dacă ștergi aplicația de pe telefon, intri din nou și folosești codul echipei.</p></section>`;
  return `<section class="card ol-login"><div class="ol-hero">${ic('users')}</div>
    <h2>Conectează-te cu e-mailul</h2><p class="muted">Primești un cod de 6 cifre pe e-mail. Nu ai nevoie de parolă.</p>
    <label class="fld"><span>Adresa de e-mail</span><input class="field" id="ol-email" type="email" inputmode="email" autocomplete="email" value="${esc(ui.olEmail || '')}" placeholder="nume@exemplu.ro"></label>
    ${sent ? `<label class="fld"><span>Codul primit pe e-mail</span><input class="field" id="ol-token" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456"></label>
      <button class="btn primary wide" data-act="ol-verify">${ic('check')} Intră</button><button class="link" data-act="ol-send">Trimite alt cod</button>`
    : `<button class="btn primary wide" data-act="ol-send">${ic('mail')} Trimite codul</button>`}
    <p class="muted small">Pe server ajung doar: numele, gradul, poza de profil, turele din următoarele săptămâni și cererile de schimb. Notițele, salariul și restul rămân pe telefon.</p></section>`;
}
function teamCard() {
  return `<section class="card"><h2>Intră într-o echipă</h2><p class="muted">Cere codul echipei de la colegul care a creat-o.</p>
    <label class="fld"><span>Codul echipei</span><input class="field" id="ol-join" maxlength="8" placeholder="ex. 3F9A2C1B" style="text-transform:uppercase"></label>
    <button class="btn primary wide" data-act="ol-join">${ic('users')} Intră în echipă</button></section>
    <section class="card"><h2>Sau creează una</h2><label class="fld"><span>Numele echipei</span><input class="field" id="ol-tname" maxlength="60" placeholder="ex. Secția 3 · Ordine publică"></label>
    <button class="btn ghost wide" data-act="ol-create">${ic('plus')} Creează echipa</button></section>
    <button class="btn ghost wide" data-act="ol-out">${ic('logout')} Ieși din cont</button>`;
}

const run = (el, fn, ok) => busy(el, fn).then(() => { if (ok) toast(ok); }).catch(e => toast(e.message || String(e), 'err'));
actions['ol-phone'] = el => run(el, () => cloud.signInPhone(), 'Conectat').then(() => { cache = null; nav.refresh(0, true); });
actions['ol-send'] = el => { const em = $('#ol-email')?.value.trim(); if (!/^\S+@\S+\.\S+$/.test(em || '')) { toast('Scrie o adresă de e-mail validă', 'err'); return; } ui.olEmail = em;
  run(el, () => cloud.sendCode(em), 'Ți-am trimis codul pe e-mail').then(() => { ui.olSent = true; nav.refresh(0, true); }); };
actions['ol-verify'] = el => { const tk = $('#ol-token')?.value.trim(); if (!tk) { toast('Scrie codul din e-mail', 'err'); return; } run(el, () => cloud.verifyCode(ui.olEmail, tk), 'Conectat').then(() => { cache = null; nav.refresh(0, true); }); };
actions['ol-join'] = el => { const c = $('#ol-join')?.value.trim(); if (!c) return; run(el, () => cloud.joinTeam(c), 'Ai intrat în echipă').then(() => { cache = null; nav.refresh(0, true); }); };
actions['ol-create'] = el => { const n = $('#ol-tname')?.value.trim(); if (!n || n.length < 2) { toast('Scrie numele echipei', 'err'); return; } run(el, () => cloud.createTeam(n), 'Echipă creată. Dă codul colegilor.').then(() => { cache = null; nav.refresh(0, true); }); };
actions['ol-out'] = el => run(el, () => cloud.signOut(), 'Ai ieșit din cont').then(() => { cache = null; ui.olSent = false; nav.refresh(0, true); });
actions['ol-leave'] = el => run(el, () => cloud.leaveTeam(), 'Ai părăsit echipa').then(() => { cache = null; nav.refresh(0, true); });
actions['ol-rename'] = el => openSheet(() => `<div class="sheet-head"><div><h3>Numele echipei</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="sheet-body"><input class="field" id="ol-newname" maxlength="60" value="${esc(el.dataset.v || '')}"><button class="btn primary wide" data-act="ol-rename-go">${ic('check')} Salvează</button></div>`);
actions['ol-rename-go'] = el => { const n = $('#ol-newname')?.value.trim(); if (!n || n.length < 2) { toast('Scrie un nume de cel puțin 2 litere', 'err'); return; } run(el, () => cloud.renameTeam(n), 'Numele echipei e schimbat').then(() => { closeSheet(); cache = null; nav.refresh(0, true); }); };
actions['ol-kick'] = el => confirmSheet('Scoți colegul din echipă?', `${el.dataset.n} nu mai vede planificarea, colegii, alarmele și locațiile echipei. Poate reveni doar cu codul.`, 'Scoate', () => run(el, () => cloud.removeMember(el.dataset.id), 'Coleg scos din echipă').then(() => { cache = null; nav.refresh(0, true); }));
actions['ol-reload'] = () => { cache = null; nav.refresh(0, true); };
actions['ol-sync'] = el => run(el, () => cloud.syncUp(), 'Turele și poza tale sunt actualizate').then(() => { cache = null; nav.refresh(0, true); });
actions['ol-code'] = el => { const c = el.dataset.code; const txt = `Intră în echipa mea, codul este: ${c}.\nhttps://bladejhs.github.io/one-ass-to-risk/`; if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else navigator.clipboard?.writeText(txt).then(() => toast('Mesaj copiat: lipește-l pe WhatsApp')); };
const swapReload = () => import('./swap.js').then(m => m.invalidateSwap());
actions['ol-yes'] = el => run(el, () => cloud.decide(el.dataset.id, true), 'Schimb acceptat. Ți-am actualizat calendarul.').then(() => { cache = null; swapReload(); nav.refresh(0, true); });
actions['ol-no'] = el => run(el, () => cloud.decide(el.dataset.id, false), 'Cerere refuzată').then(() => { cache = null; swapReload(); nav.refresh(0, true); });
actions['ol-cancel'] = el => run(el, () => cloud.cancel(el.dataset.id), 'Cerere anulată').then(() => { cache = null; swapReload(); nav.refresh(0, true); });

/** New request: pick the day; both shifts come from the shared rosters. */
actions['ol-new'] = el => {
  const m = cache.members.find(x => x.id === el.dataset.id); const mine = cache.members.find(x => x.me); if (!m || !mine) return;
  let day = ui.sel && ui.sel >= todayKey() ? ui.sel : addDays(todayKey(), 1);
  openSheet(() => {
    const a = mine.shifts[day], b = m.shifts[day];
    return `<div class="sheet-head"><div><h3>Cerere către ${esc(m.display_name)}</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><label class="fld"><span>Ziua</span><input class="field" type="date" id="ol-day" value="${day}" min="${todayKey()}"></label>
      <div class="olr-swap big"><span>Dai ${chipOf(a)}</span>${ic('swap')}<span>Iei ${chipOf(b)}</span></div>
      ${!a && !b ? '<p class="muted small">Niciunul nu aveți tură în ziua asta.</p>' : ''}
      <label class="fld"><span>Mesaj (opțional)</span><input class="field" id="ol-note" maxlength="200" placeholder="ex. Am o nuntă sâmbătă"></label>
      <button class="btn primary wide" data-act="ol-send-req" data-to="${m.id}">${ic('swap')} Trimite cererea</button></div>`;
  });
  document.addEventListener('change', function onDay(e) { if (e.target.id !== 'ol-day') return; day = e.target.value; document.removeEventListener('change', onDay); actions['ol-new'](el); });
};
actions['ol-send-req'] = el => {
  const day = $('#ol-day').value; const m = cache.members.find(x => x.id === el.dataset.to); const mine = cache.members.find(x => x.me);
  run(el, () => cloud.sendRequest({ to: m.id, day, give: mine.shifts[day] || null, take: m.shifts[day] || null, note: $('#ol-note').value.trim() }), `Cerere trimisă către ${m.display_name}`)
    .then(() => { closeSheet(); cache = null; nav.refresh(0, true); haptic(); });
};

/** Live: a request comes in or gets an answer → a toast and the list refreshes. */
export function bootCloud() {
  if (!cloud.configured()) return;
  const known = () => { try { return !!localStorage.getItem('ws:auth'); } catch { return false; } };
  // the listener is always there (also for someone who signs in during this visit); the client starts only for
  // people who signed in before
  if (known()) cloud.client().catch(() => {});
  Promise.resolve().then(() => cloud.onCloud(ev => {
    if (ev.type === 'alarm') import('./patrol.js').then(m => m.showAlarm(ev.row));
    if (ev.type === 'offer') showOffer(ev.row);
    if (ev.type === 'chat') import('./chat.js').then(m => m.onChat(ev));
    if (ev.type === 'story') import('./stories.js').then(m => m.onStory(ev));
    if (ev.type === 'dispatch' && (ui.route === 'cal' || ui.route === 'home' || ui.route.startsWith('tura'))) nav.refresh(0, true);
    if (ev.type === 'chat-sync') import('./chat.js').then(m => m.resyncChat());
    if (ev.type === 'chat-count' && ui.route === 'home') nav.refresh(0, true);
    if (ev.type === 'alarm-response' || ev.type === 'alarm' || ev.type === 'alarm-update' || ev.type === 'team' || ev.type === 'roster') import('./patrol.js').then(m => m.invalidate());
    if (ev.type === 'team' && ui.route === 'cal') nav.refresh(0, true);
    if (ev.type === 'alarm-response' && ev.row?.accept) cloud.activeAlarms().then(list => { if (list.some(a => a.mine && a.id === ev.row.alarm_id)) { toast('Cealaltă echipă este pe drum!', 'ok'); try { navigator.vibrate?.([100, 60, 100]); } catch { /* */ } if (ui.route === 'patrula') nav.refresh(0, true); } });
    if (ev.type === 'roster' && (ui.route === 'cal' || ui.route === 'home')) nav.refresh(0, true);
    if (['incoming', 'answered', 'applied', 'team', 'roster'].includes(ev.type)) import('./swap.js').then(m => m.invalidateSwap());
    if (ev.type === 'incoming' && ev.row?.status === 'pending') { S.swapIn = (S.swapIn || 0) + 1; toast('Ai o cerere nouă de schimb de tură. Atinge Schimb de tură.', 'ok'); try { navigator.vibrate?.([120, 60, 120]); } catch { /* */ } }
    if (ev.type === 'answered' && (ev.row?.status === 'accepted' || ev.row?.status === 'declined')) import('./hub.js').then(h => { const ok = ev.row.status === 'accepted'; h.addNotif(`swr-${ev.row.id}-${ev.row.status}`, ok ? 'swapok' : 'swapno', ok ? 'Schimb aprobat' : 'Schimb respins', `${ok ? 'Colegul a acceptat' : 'Colegul a refuzat'} schimbul din ${ev.row.day}.`, ok ? 'cal' : 'schimb'); if (ok) h.confirmPop('Schimb aprobat'); });
    if (ev.type === 'answered') toast(ev.row.status === 'accepted' ? 'Colegul a acceptat schimbul. Calendarul e actualizat.' : ev.row.status === 'declined' ? 'Colegul a refuzat schimbul' : 'Cerere actualizată');
    if (ev.type === 'applied' && ui.route === 'cal') nav.refresh(0, true);
    cache = null; if (ui.route === 'colegi') nav.refresh(0, true);
  })).catch(() => {});
}
void S; void parseKey;

/* "‹Nume› vrea să îți trimită planificarea pe luna ‹lună›, serviciu ușor!" — over the whole screen */
const MONTHS_RO = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export function showOffer(o) {
  if (!o || (S.offersSeen || []).includes(o.id) || document.querySelector('.offer-screen')) return;
  const [y, m] = o.month.split('-').map(Number);
  const el = document.createElement('div'); el.className = 'offer-screen'; el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="of-body"><div class="of-ic">${ic('cal')}</div>
    <p class="of-msg"><b>${esc(o.from_name || 'Un coleg')}</b> vrea să îți trimită ${o.to_user ? '<u>doar ție</u> ' : ''}planificarea pe luna <b>${MONTHS_RO[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}</b>, serviciu ușor!</p>
    <button class="btn primary wide of-yes" data-of="yes">${ic('check')} Primește planificarea</button>
    <button class="btn ghost wide of-no" data-of="no">Nu acum</button></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  const close = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 350); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-of]'); if (!b) return;
    if (b.dataset.of === 'no') { cloud.declineOffer(o); close(); return; }
    b.disabled = true; b.textContent = 'Se încarcă…';
    cloud.acceptOffer(o).then(() => { close(); toast('Planificarea e în calendarul tău. Serviciu ușor!', 'ok'); nav.go('cal'); nav.refresh(0, true); }).catch(err => { b.disabled = false; toast(err.message || 'Nu am putut încărca', 'err'); });
  });
}

/* ── whom to send the planning to (2026-12-07, the user: "să o pot trimite către un coleg pe care îl selectez din
   colegii online sau către toți colegii") ── */
const MONTHS_LONG = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
export async function pickPlanningTarget(month) {
  let members = [];
  try { await cloud.client(); members = (await cloud.team()).members.filter(m => !m.me); }
  catch (e) { toast(e.message || 'Nu m-am putut conecta', 'err'); return; }
  if (!members.length) { toast('Încă nu ai colegi în echipă. Trimite-le codul echipei.', 'err'); return; }
  const [y, m] = month.split('-').map(Number);
  const pick = { to: null };
  const render = () => `<div class="sheet-head"><div><h3>Trimite planificarea</h3><p class="muted small">Luna ${MONTHS_LONG[m - 1]} ${y}, cu numele așa cum le ai tu salvate.</p></div><button class="icon-btn" data-act="close" aria-label="Închide">✕</button></div>
    <div class="sheet-body pp-list">
      <button class="pp-row ${pick.to === null ? 'on' : ''}" data-pp=""><span class="pp-all">${ic('users')}</span><div><b>Toți colegii</b><small>${members.length} ${members.length === 1 ? 'coleg' : 'colegi'} din echipă</small></div><i class="pp-dot"></i></button>
      ${members.map(mb => `<button class="pp-row ${pick.to === mb.id ? 'on' : ''}" data-pp="${esc(mb.id)}">${face(mb, 40)}<div><b>${esc(mb.display_name)}</b><small>${esc(mb.grade || 'Coleg din echipă')}${mb.sleeping ? ' · pe Somn' : ''}</small></div><i class="pp-dot"></i></button>`).join('')}
      <button class="btn primary wide pp-go" data-pp-go>${ic('up')} ${pick.to === null ? 'Trimite tuturor' : `Trimite lui ${esc((members.find(x => x.id === pick.to)?.display_name || 'coleg').split(/\s+/)[0])}`}</button>
    </div>`;
  openSheet(render, sheet => sheet.addEventListener('click', e => {
    const row = e.target.closest('[data-pp]');
    if (row) { pick.to = row.dataset.pp || null; const inner = sheet.querySelector('.sheet-inner'); if (inner) inner.innerHTML = render(); return; }
    const go = e.target.closest('[data-pp-go]'); if (!go || go.disabled) return;
    go.disabled = true;
    cloud.sendPlanning(month, pick.to).then(() => {
      closeSheet();
      const nm = pick.to ? members.find(x => x.id === pick.to)?.display_name : '';
      toast(nm ? `Planificarea a plecat la ${nm}` : 'Planificarea a plecat la toată echipa', 'ok'); haptic(10);
    }).catch(err => { go.disabled = false; toast(err.message || 'Nu am putut trimite', 'err'); });
  }));
}

/* ── a colleague's photo, big (2026-12-07, the user: "când dai click pe poza unui coleg să o deschidă în mărime
   mare"). One listener for every place a colleague's face appears. ── */
const FACE_SEL = '.ol-av, .cw-p img, .ch-face img, .pp-row img, .olr-top img, .pt-row img, .disp-p img';
document.addEventListener('click', e => {
  const img = e.target.closest?.(FACE_SEL); if (!img || img.tagName !== 'IMG' || !img.getAttribute('src')) return;
  if (e.target.closest('.sheet') && !e.target.closest('.pp-row')) return;
  e.preventDefault(); e.stopPropagation();
  const name = img.closest('[data-name]')?.dataset.name || img.closest('.cw-p')?.querySelector('b')?.textContent || img.closest('.ol-mem, .ch-msg, .pp-row, .disp-p')?.querySelector('b')?.textContent || '';
  const box = document.createElement('div'); box.className = 'photo-big'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Poza colegului');
  box.innerHTML = `<button class="pb-x" aria-label="Închide">✕</button><figure><img src="${esc(img.getAttribute('src'))}" alt="" draggable="false">${name ? `<figcaption>${esc(name)}</figcaption>` : ''}</figure>`;
  document.body.appendChild(box); requestAnimationFrame(() => box.classList.add('in'));
  const close = () => { box.classList.remove('in'); setTimeout(() => box.remove(), 250); document.removeEventListener('keydown', esc_); };
  const esc_ = ev => { if (ev.key === 'Escape') close(); };
  box.addEventListener('click', close); document.addEventListener('keydown', esc_);
}, true);
