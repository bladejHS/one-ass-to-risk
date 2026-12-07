// Patrula (2026-12-02): alarm button (with an optional reason) that rings for the colleagues on duty, even with the
// phone locked (web push), red screen + siren in the app, Accept / Refuz, "Cealaltă echipă este pe drum!",
// sleep mode, and the patrol's location on a map. A help, not a replacement for the radio or 112.
import { S, save } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, busy, openSheet, closeSheet, loadScript } from '../core.js';
import { ic } from '../icons.js';
import { pageHead } from './shared.js';
import * as cloud from '../cloud.js';
import { spanOf } from '../model.js';
import { addDays, todayKey } from '../dates.js';

/** End of the shift I'm in now (also a night shift that started yesterday); null when I'm not on duty. */
function shiftEnd() { const now = Date.now(); for (const k of [todayKey(), addDays(todayKey(), -1)]) { const sp = spanOf(k); if (sp && sp.t.work && sp.s.getTime() - 30 * 6e4 <= now && sp.e.getTime() > now) return sp.e.getTime(); } return null; }
const hhmm = ms => new Date(ms).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });

const KINDS = ['Am nevoie de sprijin', 'Agresiune', 'Urmărire', 'Accident', 'Persoană înarmată', 'Altul'];
let st = { prof: null, alarms: [], loading: false, push: null };
const since = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'acum' : m < 60 ? `acum ${m} min` : `acum ${Math.floor(m / 60)} h`; };
const mapsLink = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
const wazeLink = (lat, lng) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;

async function load() {
  if (st.loading) return; st.loading = true;
  try { await cloud.client(); if (cloud.user()) { st.prof = await cloud.startTeam(); st.alarms = await cloud.activeAlarms(); st.push = await cloud.pushEnabled(); st.locs = await cloud.teamLocations().catch(() => []); } }
  catch (e) { toast(e.message || String(e), 'err'); }
  st.loading = false; st.ready = true; st.at = Date.now(); if (ui.route === 'patrula') nav.refresh(0, true);
}

export function viewPatrol() {
  const head = '';
  if (!cloud.configured()) return `<section class="card"><p class="muted">Partea online nu e pornită.</p></section>`;
  if (!st.ready) { load(); return `<div class="ol-wait">${ic('loop')} Se încarcă…</div>`; }
  if (Date.now() - (st.at || 0) > 8000 && !st.loading) load();
  if (!cloud.user() || !st.prof?.team_id) return `<section class="pt-hero"><div class="pt-h-ic">${ic('shield')}</div><div><h1>Patrula</h1><p>Alarmă către colegii din tură și locația patrulei. Merge între colegii din aceeași echipă.</p></div></section>
    <button class="btn primary wide pt-join" data-act="team-code">${ic('users')} Am codul echipei</button><button class="btn ghost wide" data-go="colegi">Creează o echipă</button>`;
  const kind = ui.alKind || KINDS[0];
  const mine = st.alarms.filter(a => a.mine), others = st.alarms.filter(a => !a.mine);
  const onWay = mine.some(a => a.responses.some(r => r.accept));
  const end = shiftEnd(); const cur = (() => { for (const k of [todayKey(), addDays(todayKey(), -1)]) { const sp = spanOf(k); if (sp && sp.t.work && sp.e.getTime() > Date.now() && sp.s.getTime() - 30 * 6e4 <= Date.now()) return sp.t; } return null; })();
  const sharingN = (st.locs || []).length;
  const tile = (act, icon, title, sub, on, tone) => `<button class="pt-tile ${on ? 'on' : ''}" data-act="${act}" style="--k:${tone}"><span class="pt-ti">${ic(icon)}</span><b>${title}</b><small>${sub}</small>${on != null ? `<i class="pt-sw ${on ? 'on' : ''}"></i>` : ''}</button>`;
  return `<section class="pt-hero"><div class="pt-h-ic">${ic('shield')}</div><div><h1>Patrula</h1><p>${esc(st.prof.team?.name || '')}</p>
      <div class="pt-status"><span class="${cur ? 'live' : ''}">${cur ? `● În tură: ${esc(cur.name)} până la ${hhmm(end)}` : 'Nu ești în tură acum'}</span>${S.settings.sleeping ? '<span class="sleep">☾ Somn</span>' : ''}</div></div></section>
    <button class="hx-swap hx-chat pt-chat" data-go="chat">${ic('chat')} Chat echipă${S.chatUnread ? `<span class="hx-chat-n">${S.chatUnread}</span>` : ''}</button>
    ${onWay ? `<div class="pt-onway">${ic('check')} Cealaltă echipă este pe drum!</div>` : ''}
    ${others.length ? `<section class="card pt-active"><div class="card-head"><h2>${ic('alert')} Alarme active</h2></div>${others.map(alarmRow).join('')}</section>` : ''}
    <section class="pt-alarm">
      <button class="pt-btn" id="al-btn" aria-label="Ține apăsat 1 secundă pentru alarmă"><i class="pt-wave"></i><i class="pt-wave w2"></i><i class="pt-ring"></i><b>ALARMĂ</b><small>ține apăsat 1 s</small></button>
      <div class="pt-kinds">${KINDS.map(k => `<button class="${k === kind ? 'on' : ''}" data-act="al-kind" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <input class="field" id="al-note" maxlength="200" placeholder="Detalii (opțional): ex. str. Florilor 12, scara B" value="${esc(ui.alNote || '')}">
      <p class="muted small center">Pleacă cu locația ta la colegii din tură care nu dorm. Sună la ei până răspund.</p>
    </section>
    <div class="pt-tiles">
      ${tile('loc-map', 'eye', 'Harta patrulei', sharingN ? `${sharingN} ${sharingN === 1 ? 'coleg' : 'colegi'} pe hartă, în timp real` : 'Nimeni nu e pe hartă acum', null, '#4D94FF')}
      ${tile('tile-loc', 'trend', 'Locația mea', cloud.sharing() ? `Vizibilă până la ${hhmm(new Date(S.locUntil).getTime())}` : end ? `Până la finalul turei (${hhmm(end)})` : 'Pornești pentru 1 oră', cloud.sharing(), '#20B879')}
      ${tile('tile-push', 'bell', 'Alarme pe ecran închis', st.push ? 'Pornit pe telefonul ăsta' : 'Atinge ca să pornești', !!st.push, '#E8B94F')}
      ${tile('tile-sleep', 'moon', 'Somn', S.settings.sleeping ? 'Nu primești alarme' : 'Oprește alarmele cât dormi', !!S.settings.sleeping, '#A78BFA')}
    </div>
    ${mine.length ? `<section class="card"><div class="card-head"><h2>Alarmele tale</h2></div>${mine.map(a => `<div class="pt-row"><div><b>${esc(a.kind)}</b><small>${since(a.created_at)}${a.note ? ` · ${esc(a.note)}` : ''}</small>
        <small>${a.responses.filter(r => r.accept).length ? `<span class="ok">${a.responses.filter(r => r.accept).length} pe drum</span>` : 'Se așteaptă răspuns…'}${a.responses.filter(r => !r.accept).length ? ` · ${a.responses.filter(r => !r.accept).length} nu pot` : ''}</small></div>
        <button class="btn ghost" data-act="al-done" data-id="${a.id}">Închide</button></div>`).join('')}</section>` : ''}
    <p class="muted small pt-note">Alarma e un ajutor între colegi. Nu înlocuiește stația, dispeceratul sau 112. Cu telefonul închis, iPhone-ul folosește sunetul lui de notificare, iar alarma revine la fiecare 15 secunde până răspunzi.</p>`;
}
actions['tile-loc'] = () => { const end = shiftEnd() || Date.now() + 3600e3; (cloud.sharing() ? cloud.stopLocation() : cloud.shareLocation(end)).then(() => { toast(cloud.sharing() ? `Locația ta e vizibilă echipei până la ${hhmm(end)}` : 'Nu mai partajezi locația'); st.at = 0; nav.refresh(0, true); }).catch(e => toast(e.message, 'err')); };
actions['tile-sleep'] = () => cloud.setSleeping(!S.settings.sleeping).then(() => { toast(S.settings.sleeping ? 'Somn: nu primești alarme' : 'Primești din nou alarme'); nav.refresh(0, true); });
actions['tile-push'] = () => { if (st.push) { toast('Le oprești din Setări → Notificări → WorkShift'); return; } cloud.enablePush().then(() => { st.push = true; toast('Alarmele vin și cu telefonul închis', 'ok'); nav.refresh(0, true); }).catch(e => toast(e.message, 'err')); };
function alarmRow(a) {
  const mineResp = a.responses.find(r => r.user_id === cloud.user()?.id);
  return `<div class="pt-row hot"><div><b>${esc(a.kind)}</b><small>${since(a.created_at)}${a.note ? ` · ${esc(a.note)}` : ''}</small>${a.lat != null ? `<span class="pt-nav"><a class="link" href="${wazeLink(a.lat, a.lng)}" target="_blank" rel="noopener">${ic('right')} Waze</a><a class="link" href="${mapsLink(a.lat, a.lng)}" target="_blank" rel="noopener">${ic('right')} Google Maps</a></span>` : ''}</div>
    ${mineResp ? `<span class="${mineResp.accept ? 'ok' : 'muted'}">${mineResp.accept ? 'Ești pe drum' : 'Ai refuzat'}</span>` : `<div class="pt-yn"><button class="btn primary" data-act="al-yes" data-id="${a.id}">Accept</button><button class="btn ghost" data-act="al-no" data-id="${a.id}">Refuz</button></div>`}</div>`;
}

/* hold-to-send */
let holdT = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('#al-btn'); if (!b) return;
  b.classList.add('holding'); haptic(10);
  holdT = setTimeout(() => { b.classList.remove('holding'); b.classList.add('sent'); fire(b); }, 1000);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(ev, e => { if (!e.target.closest?.('#al-btn')) return; clearTimeout(holdT); e.target.closest('#al-btn').classList.remove('holding'); });
async function fire(b) {
  const kind = ui.alKind || KINDS[0]; const note = $('#al-note')?.value.trim() || '';
  haptic(40); try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ }
  try {
    const r = await cloud.sendAlarm(kind, note);
    toast(r.push?.sent ? `Alarmă trimisă la ${r.push.sent} ${r.push.sent === 1 ? 'telefon' : 'telefoane'}${r.pos ? ', cu locația ta' : ''}` : 'Alarmă trimisă colegilor din aplicație', 'ok');
    ui.alNote = ''; st.ready = false; nav.refresh(0, true);
  } catch (e) { toast(e.message || 'Alarma nu a plecat. Folosește stația!', 'err'); }
  b?.classList.remove('sent');
}
actions['al-kind'] = el => { ui.alKind = el.dataset.v; ui.alNote = $('#al-note')?.value || ''; nav.refresh(0, true); };
actions['al-yes'] = el => busy(el, () => cloud.respondAlarm(el.dataset.id, true)).then(() => { toast('Ai confirmat că pornești'); closeAlarm(); st.ready = false; nav.refresh(0, true); });
actions['al-no'] = el => busy(el, () => cloud.respondAlarm(el.dataset.id, false)).then(() => { closeAlarm(); st.ready = false; nav.refresh(0, true); });
actions['al-done'] = el => busy(el, () => cloud.resolveAlarm(el.dataset.id)).then(() => { st.ready = false; nav.refresh(0, true); });
actions.sleep = el => cloud.setSleeping(el.checked).then(() => { toast(el.checked ? 'Somn: nu primești alarme' : 'Primești din nou alarme'); nav.refresh(0, true); });
actions['push-on'] = el => { if (!el.checked) { toast('Le oprești din Setări → Notificări → WorkShift'); el.checked = true; return; } el.checked = false; cloud.enablePush().then(() => { st.push = true; toast('Alarmele vin și cu telefonul închis', 'ok'); nav.refresh(0, true); }).catch(e => toast(e.message, 'err')); };
actions['loc-share'] = el => { const end = shiftEnd() || Date.now() + 3600e3; (el.checked ? cloud.shareLocation(end) : cloud.stopLocation()).then(() => { toast(el.checked ? `Locația ta e vizibilă echipei până la ${hhmm(end)}` : 'Nu mai partajezi locația'); nav.refresh(0, true); }).catch(e => { el.checked = false; toast(e.message, 'err'); }); };

/* the map */
async function leaflet() {
  if (window.L) return window.L;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l);
  await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'L'); return window.L;
}
actions['loc-map'] = async el => {
  let locs = [], alarms = [];
  await busy(el, async () => { [locs, alarms] = await Promise.all([cloud.teamLocations(), cloud.activeAlarms()]); await leaflet(); });
  openSheet(() => `<div class="sheet-head"><div><h3>Locația patrulei</h3><p class="muted small">${locs.length ? `${locs.length} ${locs.length === 1 ? 'coleg își partajează' : 'colegi își partajează'} locația` : 'Nimeni nu își partajează acum locația'}</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><div id="pt-map"></div>${locs.map(l => `<div class="il-row"><span>${esc(l.who.display_name || 'Coleg')}${l.me ? ' (tu)' : ''}</span><b class="muted small">${since(l.updated_at)}</b></div>`).join('')}</div>`);
  setTimeout(() => {
    const L = window.L; const box = $('#pt-map'); if (!L || !box) return;
    const pts = [...locs.map(l => [l.lat, l.lng]), ...alarms.filter(a => a.lat != null).map(a => [a.lat, a.lng])];
    const map = L.map(box, { zoomControl: true }).setView(pts[0] || [44.4268, 26.1025], pts.length ? 15 : 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    const pin = who => L.divIcon({ className: 'pt-pin', html: who.avatar_url ? `<img src="${esc(who.avatar_url)}">` : `<span>${esc((who.display_name || '?')[0])}</span>`, iconSize: [40, 40] });
    const marks = new Map(); const people = new Map(locs.map(l => [l.user_id, l.who]));
    for (const l of locs) marks.set(l.user_id, L.marker([l.lat, l.lng], { icon: pin(l.who) }).addTo(map).bindPopup(esc(l.who.display_name || 'Coleg')));
    // live: every new position moves the pin (realtime), a stopped share removes it
    const off = cloud.onCloud(async ev => {
      if (ev.type !== 'loc') return;
      if (!document.body.contains(box)) { off(); return; }
      const r = ev.row; const id = r?.user_id || ev.old?.user_id;
      if (!r?.lat || new Date(r.expires_at) < new Date()) { marks.get(id)?.remove(); marks.delete(id); return; }
      if (marks.has(id)) { marks.get(id).setLatLng([r.lat, r.lng]); return; }
      if (!people.has(id)) { try { const t = await cloud.team(); for (const m of t.members) people.set(m.id, m); } catch { /* */ } }
      const w = people.get(id) || {}; marks.set(id, L.marker([r.lat, r.lng], { icon: pin(w) }).addTo(map).bindPopup(esc(w.display_name || 'Coleg')));
    });
    for (const a of alarms.filter(x => x.lat != null)) L.circleMarker([a.lat, a.lng], { radius: 14, color: '#EF4444', fillColor: '#EF4444', fillOpacity: .5 }).addTo(map).bindPopup(`ALARMĂ: ${esc(a.kind)}`);
    if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30] });
    setTimeout(() => map.invalidateSize(), 250);
  }, 120);
};

/* the red screen, when an alarm arrives with the app open (or the notification is tapped) */
let siren = null, AC = null;
// iPhone plays sound only after a touch: the audio is unlocked on the first touch in the app, so a later alarm rings
const unlock = () => { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); const b = AC.createBuffer(1, 1, 22050); const s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0); } catch { /* */ } };
document.addEventListener('pointerdown', unlock, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && AC && AC.state !== 'running') AC.resume().catch(() => {}); });
function startSiren() {
  try {
    unlock(); const A = AC; const g = A.createGain(); g.gain.value = .9; g.connect(A.destination);
    const o1 = A.createOscillator(), o2 = A.createOscillator(); o1.type = 'square'; o2.type = 'sawtooth'; o2.detune.value = 12;
    const f = A.createGain(); f.gain.value = .5; o1.connect(f); o2.connect(f); f.connect(g); o1.start(); o2.start();
    let up = true; const sweep = () => { const t = A.currentTime; for (const o of [o1, o2]) { o.frequency.cancelScheduledValues(t); o.frequency.setValueAtTime(up ? 650 : 1400, t); o.frequency.linearRampToValueAtTime(up ? 1400 : 650, t + .45); } up = !up; };
    sweep(); const iv = setInterval(sweep, 450);
    const vib = setInterval(() => { try { navigator.vibrate?.([400, 150, 400]); } catch { /* */ } }, 1200);
    siren = { stop: () => { clearInterval(iv); clearInterval(vib); try { o1.stop(); o2.stop(); g.disconnect(); } catch { /* */ } } };
  } catch { /* no sound possible here; the red screen and vibration stay */ }
  // a second chance: if the sound was still blocked, it starts at the first touch on the red screen
  if (AC && AC.state !== 'running') document.querySelector('.alarm-screen')?.addEventListener('pointerdown', () => AC.resume(), { once: true });
}
/** Something changed on the server: the Patrula screen reloads. */
export function invalidate() { st.at = 0; if (ui.route === 'patrula') load(); }
export function closeAlarm() { siren?.stop(); siren = null; document.querySelector('.alarm-screen')?.remove(); }
export async function showAlarm(a, fromTap = false) {
  if (!a) return;
  // Somn: no red screen and no siren (the alarm stays listed in Patrula); only a tapped notification opens it
  if (S.settings.sleeping && !fromTap) { st.at = 0; return; }
  closeAlarm();
  let who = 'Un coleg', phone = ''; try { const t = await cloud.team(); const m = t.members.find(x => x.id === a.from_user); who = m?.display_name || who; phone = m?.phone || ''; } catch { /* */ }
  const tel = phone.replace(/[^\d+]/g, ''); const wa = tel.replace(/^\+?40/, '40').replace(/^0/, '40');
  const el = document.createElement('div'); el.className = 'alarm-screen'; el.setAttribute('role', 'alertdialog');
  el.innerHTML = `<div class="as-pulse"></div><div class="as-body">${ic('alert')}<h2>ALARMĂ</h2><p class="as-kind">${esc(a.kind)}</p><p class="as-who">${esc(who)} · ${since(a.created_at)}</p>${a.note ? `<p class="as-note">${esc(a.note)}</p>` : ''}
    ${a.lat != null ? `<div class="as-call"><a class="btn as-tel as-waze" href="${wazeLink(a.lat, a.lng)}" target="_blank" rel="noopener">${ic('right')} Waze</a><a class="btn as-tel" href="${mapsLink(a.lat, a.lng)}" target="_blank" rel="noopener">${ic('right')} Google Maps</a></div>` : '<p class="as-note">Locația nu a putut fi trimisă.</p>'}
    <div class="as-yn"><button class="btn as-yes" data-act="al-yes" data-id="${a.id}">${ic('check')} Accept</button><button class="btn as-no" data-act="al-no" data-id="${a.id}">Refuz</button></div>
    ${tel ? `<div class="as-call"><a class="btn as-tel" href="tel:${esc(tel)}">${ic('bell')} Sună-l</a><a class="btn as-tel" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a></div>` : '<p class="as-note small">Colegul nu are telefonul trecut în profil, ca să-l poți suna din aplicație.</p>'}
    <button class="as-mute" data-act="al-mute">Oprește sunetul</button></div>`;
  document.body.appendChild(el); startSiren();
}
actions['al-mute'] = () => { siren?.stop(); siren = null; };

/* the code at the start (asked once) */
export function askTeamCode(force = false) {
  if (!cloud.configured()) return;
  try { if (!force && (localStorage.getItem('ws:team') || localStorage.getItem('ws:teamAsked'))) return; } catch { return; }
  openSheet(() => `<div class="sheet-head"><div><h3>Codul echipei</h3><p class="muted small">Îl primești de la un coleg. Îl scrii o singură dată.</p></div><button class="icon-btn" data-act="team-later" aria-label="Mai târziu">${ic('x')}</button></div>
    <div class="sheet-body"><input class="field code-in" id="tc-in" maxlength="8" autocapitalize="characters" placeholder="ex. 3F9A2C1B">
      <label class="fld"><span>Numele tău, cum apare în planificare</span><input class="field" id="tc-name" maxlength="60" placeholder="ex. Beteringhe" value="${esc([S.profile.nume, S.profile.prenume].filter(Boolean).join(' '))}"></label>
      <button class="btn primary wide" data-act="team-join">${ic('users')} Intră în echipă</button>
      <button class="btn ghost wide" data-act="team-new">${ic('plus')} Fac eu o echipă nouă</button>
      <button class="btn ghost wide" data-act="team-later">Nu am cod acum</button>
      <p class="muted small">Cu codul vezi planificarea echipei, colegii, cererile de schimb, alarmele și locația patrulei.</p></div>`);
}
actions['team-code'] = () => askTeamCode(true);
actions['team-new'] = () => openSheet(() => `<div class="sheet-head"><div><h3>Echipă nouă</h3><p class="muted small">Primești un cod pe care îl trimiți colegilor.</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="sheet-body"><label class="fld"><span>Numele echipei</span><input class="field" id="tn-in" maxlength="60" placeholder="ex. Secția 3 · Ordine publică"></label>
  <button class="btn primary wide" data-act="team-create">${ic('check')} Creează echipa</button></div>`);
actions['team-create'] = el => { const n = $('#tn-in')?.value.trim(); if (!n || n.length < 2) { toast('Scrie numele echipei', 'err'); return; }
  busy(el, async () => { await cloud.client(); if (!cloud.user()) await cloud.signInPhone(); const p = await cloud.myProfile(); if (p?.team_id) await cloud.leaveTeam(); await cloud.createTeam(n); })
    .then(() => { closeSheet(); toast('Echipă creată. Trimite codul colegilor din Colegi online.', 'ok'); st.ready = false; nav.go('colegi'); }).catch(e => toast(e.message || String(e), 'err')); };
actions['team-later'] = () => { try { localStorage.setItem('ws:teamAsked', '1'); } catch { /* */ } closeSheet(); };
actions['team-join'] = el => {
  const code = $('#tc-in')?.value.trim(); if (!code) { toast('Scrie codul', 'err'); return; }
  const typed = $('#tc-name')?.value.trim(); if (typed) { S.cloudTypedName = typed; save(); }
  busy(el, async () => { await cloud.client(); if (!cloud.user()) await cloud.signInPhone(); await cloud.joinTeam(code); })
    .then(async () => { closeSheet(); toast('Ai intrat în echipă', 'ok'); st.ready = false; await pickName(); nav.refresh(0, true); })
    .catch(e => toast(e.message || String(e), 'err'));
};
/** Who am I in the team planning (once). */
export async function pickName() {
  await cloud.pullTeamRoster();
  const prof = await cloud.myProfile(); if (prof?.roster_name) { toast(`Te-am găsit în planificare: ${prof.roster_name}. Turele tale sunt în calendar.`, 'ok'); return; }
  const names = await cloud.rosterNames(); if (!names.length) { toast('Planificarea nu e încă încărcată în echipă. Când o încarcă cineva, apare singură la tine.'); return; }
  const mine = [S.profile.nume, S.profile.prenume].filter(Boolean).join(' ').toLowerCase();
  let q = S.cloudTypedName || S.profile.nume || '';
  const list = () => cloud.rankNames(names, q);
  openSheet(() => `<div class="sheet-head"><div><h3>Cine ești în planificare?</h3><p class="muted small">Scrie-ți numele: îl caut eu. Turele tale se iau de pe rândul ăla.</p></div></div>
    <div class="sheet-body"><input class="field" id="pn-q" placeholder="ex. Bet" value="${esc(q)}">
      <div class="pick-names" id="pn-list">${list().map((n, i) => `<button class="${i === 0 && q ? 'on' : ''}" data-act="pick-name" data-v="${esc(n)}">${esc(n)}</button>`).join('') || '<p class="muted small">Niciun nume nu se potrivește. Încearcă doar numele de familie.</p>'}</div></div>`);
  document.addEventListener('input', function onQ(e) { if (e.target.id !== 'pn-q') return; if (!document.body.contains(e.target)) { document.removeEventListener('input', onQ); return; } q = e.target.value;
    const box = document.getElementById('pn-list'); if (box) box.innerHTML = (q ? cloud.rankNames(names, q) : names).map((n, i) => `<button class="${i === 0 && q ? 'on' : ''}" data-act="pick-name" data-v="${esc(n)}">${esc(n)}</button>`).join('') || '<p class="muted small">Niciun nume nu se potrivește.</p>'; });
}
actions['pick-name'] = el => busy(el, () => cloud.setRosterName(el.dataset.v)).then(() => { closeSheet(); toast('Planificarea echipei e în calendarul tău', 'ok'); nav.refresh(0, true); });
void save;

/* the phone number is required once, at the start (colleagues call you from the alarm screen) */
export function askPhone() {
  return new Promise(res => {
    const ph = (S.profile.telefon || '').replace(/[^\d+]/g, '');
    if (/^(\+?40|0)7\d{8}$/.test(ph) || /^\+\d{9,14}$/.test(ph)) return res();
    openSheet(() => `<div class="sheet-head"><div><h3>Numărul tău de telefon</h3><p class="muted small">E nevoie de el o singură dată: colegii te pot suna direct din alarmă.</p></div></div>
      <div class="sheet-body"><input class="field code-in" id="ph-in" type="tel" inputmode="tel" autocomplete="tel" placeholder="07xx xxx xxx" value="${esc(S.profile.telefon || '')}">
        <button class="btn primary wide" data-act="ph-save">${ic('check')} Salvează</button>
        <p class="muted small">Îl văd doar colegii din echipa ta. Îl schimbi oricând din Profil.</p></div>`, null, { required: true });
    actions['ph-save'] = el => {
      const v = ($('#ph-in')?.value || '').trim(); const d = v.replace(/[^\d+]/g, '');
      if (!(/^(\+?40|0)7\d{8}$/.test(d) || /^\+\d{9,14}$/.test(d))) { toast('Scrie un număr valid, ex. 0722 123 456', 'err'); return; }
      S.profile.telefon = v; save(); closeSheet(false, true); toast('Număr salvat', 'ok');
      import('../cloud.js').then(c => { if (c.user()) c.syncUp().catch(() => {}); });
      res();
    };
  });
}
