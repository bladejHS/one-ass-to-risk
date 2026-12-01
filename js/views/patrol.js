// Patrula (2026-12-02): alarm button (with an optional reason) that rings for the colleagues on duty, even with the
// phone locked (web push), red screen + siren in the app, Accept / Refuz, "Cealaltă echipă este pe drum!",
// sleep mode, and the patrol's location on a map. A help, not a replacement for the radio or 112.
import { S, save } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, busy, openSheet, closeSheet, loadScript } from '../core.js';
import { ic } from '../icons.js';
import { pageHead } from './shared.js';
import * as cloud from '../cloud.js';

const KINDS = ['Am nevoie de sprijin', 'Agresiune', 'Urmărire', 'Accident', 'Persoană înarmată', 'Altul'];
let st = { prof: null, alarms: [], loading: false, push: null };
const since = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'acum' : m < 60 ? `acum ${m} min` : `acum ${Math.floor(m / 60)} h`; };
const mapsLink = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
const wazeLink = (lat, lng) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;

async function load() {
  if (st.loading) return; st.loading = true;
  try { await cloud.client(); if (cloud.user()) { st.prof = await cloud.startTeam(); st.alarms = await cloud.activeAlarms(); st.push = await cloud.pushEnabled(); } }
  catch (e) { toast(e.message || String(e), 'err'); }
  st.loading = false; st.ready = true; st.at = Date.now(); if (ui.route === 'patrula') nav.refresh(0, true);
}

export function viewPatrol() {
  const head = pageHead('Patrula', 'Alarmă către colegii din tură și locația patrulei');
  if (!cloud.configured()) return `${head}<section class="card"><p class="muted">Partea online nu e pornită.</p></section>`;
  if (!st.ready) { load(); return `${head}<div class="ol-wait">${ic('loop')} Se încarcă…</div>`; }
  if (Date.now() - (st.at || 0) > 8000 && !st.loading) load();
  if (!cloud.user() || !st.prof?.team_id) return `${head}<section class="card"><h2>Intră în echipă</h2><p class="muted">Alarma și locația merg doar între colegii din aceeași echipă.</p><button class="btn primary wide" data-act="team-code">${ic('users')} Am codul echipei</button><button class="btn ghost wide" data-go="colegi">Creează o echipă</button></section>`;
  const kind = ui.alKind || KINDS[0];
  const mine = st.alarms.filter(a => a.mine), others = st.alarms.filter(a => !a.mine);
  const onWay = mine.some(a => a.responses.some(r => r.accept));
  return `${head}
    ${onWay ? `<div class="pt-onway">${ic('check')} Cealaltă echipă este pe drum!</div>` : ''}
    <section class="pt-alarm">
      <p class="pt-k">Ce se întâmplă? <small>(opțional)</small></p>
      <div class="pt-kinds">${KINDS.map(k => `<button class="${k === kind ? 'on' : ''}" data-act="al-kind" data-v="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      <input class="field" id="al-note" maxlength="200" placeholder="Detalii (opțional): ex. str. Florilor 12, scara B" value="${esc(ui.alNote || '')}">
      <button class="pt-btn" id="al-btn" aria-label="Ține apăsat 1 secundă pentru alarmă"><i class="pt-ring"></i><b>ALARMĂ</b><small>ține apăsat 1 s</small></button>
      <p class="muted small center">Trimite alarma cu locația ta colegilor din echipă care sunt în tură și nu dorm.</p>
    </section>
    ${others.length ? `<section class="card"><div class="card-head"><h2>Alarme active</h2></div>${others.map(alarmRow).join('')}</section>` : ''}
    ${mine.length ? `<section class="card"><div class="card-head"><h2>Alarmele tale</h2></div>${mine.map(a => `<div class="pt-row"><div><b>${esc(a.kind)}</b><small>${since(a.created_at)}${a.note ? ` · ${esc(a.note)}` : ''}</small>
        <small>${a.responses.filter(r => r.accept).length ? `<span class="ok">${a.responses.filter(r => r.accept).length} pe drum</span>` : 'Se așteaptă răspuns…'}${a.responses.filter(r => !r.accept).length ? ` · ${a.responses.filter(r => !r.accept).length} nu pot` : ''}</small></div>
        <button class="btn ghost" data-act="al-done" data-id="${a.id}">Închide</button></div>`).join('')}</section>` : ''}
    <section class="card"><div class="card-head"><h2>Locația patrulei</h2></div>
      <button class="btn primary wide" data-act="loc-map">${ic('eye')} Vezi unde e patrula</button>
      <label class="switch-row"><span><b>Îmi partajez locația</b><small>${cloud.sharing() ? `Activ până la ${new Date(S.locUntil).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}. Doar cât aplicația e deschisă.` : 'Colegii din echipă îți văd poziția, doar ultima, timp de 1 oră.'}</small></span><input type="checkbox" data-act="loc-share" ${cloud.sharing() ? 'checked' : ''}><i></i></label></section>
    <section class="card"><div class="card-head"><h2>Primire alarme</h2></div>
      <label class="switch-row"><span><b>Alarme cu telefonul închis</b><small>${st.push ? 'Pornit pe telefonul ăsta.' : 'Notificare cu sunet chiar dacă aplicația e închisă. Pe iPhone merge doar cu aplicația pusă pe ecranul principal.'}</small></span><input type="checkbox" data-act="push-on" ${st.push ? 'checked' : ''}><i></i></label>
      <label class="switch-row"><span><b>Somn</b><small>${S.settings.sleeping ? 'Dormi: nu primești alarme până oprești.' : 'Pornește când dormi și nu vrei să primești alarme.'}</small></span><input type="checkbox" data-act="sleep" ${S.settings.sleeping ? 'checked' : ''}><i></i></label>
      <p class="muted small">Alarma e un ajutor între colegi. Nu înlocuiește stația, dispeceratul sau 112. Pe iPhone, sunetul notificării ține cont de modul silențios și de Concentrare.</p></section>`;
}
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
actions['loc-share'] = el => { (el.checked ? cloud.shareLocation(1) : cloud.stopLocation()).then(() => { toast(el.checked ? 'Locația ta e vizibilă echipei 1 oră' : 'Nu mai partajezi locația'); nav.refresh(0, true); }).catch(e => { el.checked = false; toast(e.message, 'err'); }); };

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
    for (const l of locs) L.marker([l.lat, l.lng], { icon: L.divIcon({ className: 'pt-pin', html: l.who.avatar_url ? `<img src="${esc(l.who.avatar_url)}">` : `<span>${esc((l.who.display_name || '?')[0])}</span>`, iconSize: [40, 40] }) }).addTo(map).bindPopup(esc(l.who.display_name || 'Coleg'));
    for (const a of alarms.filter(x => x.lat != null)) L.circleMarker([a.lat, a.lng], { radius: 14, color: '#EF4444', fillColor: '#EF4444', fillOpacity: .5 }).addTo(map).bindPopup(`ALARMĂ: ${esc(a.kind)}`);
    if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30] });
    setTimeout(() => map.invalidateSize(), 250);
  }, 120);
};

/* the red screen, when an alarm arrives with the app open (or the notification is tapped) */
let siren = null;
function startSiren() {
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)(); const o = A.createOscillator(), g = A.createGain();
    o.type = 'sawtooth'; o.connect(g); g.connect(A.destination); g.gain.value = .25; o.start();
    let up = true; const iv = setInterval(() => { o.frequency.linearRampToValueAtTime(up ? 1300 : 650, A.currentTime + .5); up = !up; }, 500);
    siren = { stop: () => { clearInterval(iv); try { o.stop(); A.close(); } catch { /* */ } } };
  } catch { /* sound blocked until the screen is touched */ }
  try { navigator.vibrate?.([500, 200, 500, 200, 500]); } catch { /* */ }
}
/** Something changed on the server: the Patrula screen reloads. */
export function invalidate() { st.at = 0; if (ui.route === 'patrula') load(); }
export function closeAlarm() { siren?.stop(); siren = null; document.querySelector('.alarm-screen')?.remove(); }
export async function showAlarm(a) {
  if (!a) return; closeAlarm();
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
      <button class="btn primary wide" data-act="team-join">${ic('users')} Intră în echipă</button>
      <button class="btn ghost wide" data-act="team-later">Nu am cod acum</button>
      <p class="muted small">Cu codul vezi planificarea echipei, colegii, cererile de schimb, alarmele și locația patrulei.</p></div>`);
}
actions['team-code'] = () => askTeamCode(true);
actions['team-later'] = () => { try { localStorage.setItem('ws:teamAsked', '1'); } catch { /* */ } closeSheet(); };
actions['team-join'] = el => {
  const code = $('#tc-in')?.value.trim(); if (!code) { toast('Scrie codul', 'err'); return; }
  busy(el, async () => { await cloud.client(); if (!cloud.user()) await cloud.signInPhone(); await cloud.joinTeam(code); })
    .then(async () => { closeSheet(); toast('Ai intrat în echipă', 'ok'); st.ready = false; await pickName(); nav.refresh(0, true); })
    .catch(e => toast(e.message || String(e), 'err'));
};
/** Who am I in the team planning (once). */
export async function pickName() {
  const prof = await cloud.myProfile(); if (prof?.roster_name) { await cloud.pullTeamRoster(); return; }
  const names = await cloud.rosterNames(); if (!names.length) return;
  const mine = [S.profile.nume, S.profile.prenume].filter(Boolean).join(' ').toLowerCase();
  openSheet(() => `<div class="sheet-head"><div><h3>Cine ești în planificare?</h3><p class="muted small">Turele tale se iau de pe rândul ăsta.</p></div></div>
    <div class="sheet-body"><div class="pick-names">${names.map(n => `<button class="${mine && n.toLowerCase().includes((S.profile.nume || '').toLowerCase()) && S.profile.nume ? 'on' : ''}" data-act="pick-name" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>`);
}
actions['pick-name'] = el => busy(el, () => cloud.setRosterName(el.dataset.v)).then(() => { closeSheet(); toast('Planificarea echipei e în calendarul tău', 'ok'); nav.refresh(0, true); });
void save;
