// Chat echipă (2026-12-07, the user: "vreau să adaugi un chat cu toată echipa"). One conversation for the whole
// team, live (Supabase realtime) and with a notification on the colleagues' phones. Only the list is redrawn when a
// message comes in, so the text being typed is never lost.
import { S, save } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, loadScript } from '../core.js';
import { ic } from '../icons.js';
import * as cloud from '../cloud.js';

let st = { ready: false, loading: false, prof: null, list: [], members: {} };
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const face = m => m?.avatar_url ? `<img class="ol-av" src="${esc(m.avatar_url)}" alt="" style="width:32px;height:32px">` : `<span class="ol-av ini" style="width:32px;height:32px;font-size:12px">${esc(ini(m?.display_name))}</span>`;
const hhmm = t => new Date(t).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
const dayLabel = t => {
  const d = new Date(t); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Azi';
  if (d.toDateString() === y.toDateString()) return 'Ieri';
  return d.toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
};
// links in a message become tappable (Waze / Maps / anything https)
const linkify = s => esc(s).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);

async function load() {
  if (st.loading) return; st.loading = true;
  try {
    await cloud.client();
    if (cloud.user()) {
      const [{ prof, list }, t] = await Promise.all([cloud.chatMessages(), cloud.team()]);
      st.prof = prof; st.list = list; st.members = Object.fromEntries((t.members || []).map(m => [m.id, m]));
    }
  } catch (e) { st.error = e.message || String(e); }
  st.loading = false; st.ready = true; markSeen();
  if (ui.route === 'chat') nav.refresh(0, true);
}
function markSeen() {
  const last = st.list[st.list.length - 1];
  if (last && (!S.chatSeen || last.created_at > S.chatSeen)) S.chatSeen = last.created_at;
  if (S.chatUnread) S.chatUnread = 0;
  save();
}

function listHTML() {
  if (!st.list.length) return `<div class="ch-empty">${ic('chat')}<b>Niciun mesaj încă</b><span>Scrie primul mesaj pentru toată echipa.</span></div>`;
  const meId = cloud.user()?.id; let lastDay = '', lastFrom = '', lastAt = 0;
  return st.list.map(m => {
    const day = new Date(m.created_at).toDateString(); const sep = day !== lastDay ? `<div class="ch-day"><span>${esc(dayLabel(m.created_at))}</span></div>` : '';
    const at = new Date(m.created_at).getTime(); const cont = !sep && lastFrom === m.from_user && at - lastAt < 5 * 6e4;
    lastDay = day; lastFrom = m.from_user; lastAt = at;
    const mine = m.from_user === meId; const who = st.members[m.from_user];
    if (m.kind === 'alarm') { lastFrom = ''; if (m.deleted_at) return sep; return `${sep}${alarmCard(m, who, mine)}`; }
    const text = m.deleted_at ? '<i class="ch-del">Mesaj șters</i>' : linkify(m.body);
    return `${sep}<div class="ch-msg ${mine ? 'me' : ''} ${cont ? 'cont' : ''}">
      ${mine ? '' : `<span class="ch-face">${cont ? '' : face(who)}</span>`}
      <div class="ch-b">${!mine && !cont ? `<b class="ch-name">${esc(who?.display_name || 'Fost coleg')}</b>` : ''}<p>${text}</p>
        <small>${hhmm(m.created_at)}${mine && !m.deleted_at ? ` · <button class="ch-x" data-act="chat-del" data-id="${m.id}">Șterge</button>` : ''}</small></div></div>`;
  }).join('');
}
/* Support requests (2026-12-07, the user: "să apară când cineva a solicitat sprijin prin alarmă și locația de unde
   a solicitat"). The server posts every alarm here (trigger alarm_to_chat), with its position, who is on the way
   and whether it was closed. */
const wazeLink = (lat, lng) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
const mapsLink = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
function alarmCard(m, who, mine) {
  const a = m.meta || {}; const has = typeof a.lat === 'number' && typeof a.lng === 'number';
  const going = Array.isArray(a.going) ? a.going : []; const closed = !!a.resolved_at;
  const names = going.map(id => esc((st.members[id]?.display_name || 'Coleg').split(/\s+/)[0])).join(', ');
  return `<div class="ch-alarm ${closed ? 'closed' : ''}">
    <div class="ch-al-top"><span class="ch-al-ic">${ic('bell')}</span><div><b>${closed ? 'Solicitare de sprijin închisă' : 'SOLICITARE DE SPRIJIN'}</b>
      <small>${esc(mine ? 'Tu' : who?.display_name || 'Un coleg')} · ${hhmm(m.created_at)}</small></div></div>
    <p class="ch-al-kind">${esc(a.kind || 'Am nevoie de sprijin')}${a.note ? `<span>${esc(a.note)}</span>` : ''}</p>
    ${has ? `<div class="ch-map" data-lat="${a.lat}" data-lng="${a.lng}" data-acc="${typeof a.acc === 'number' ? a.acc : ''}"></div>
      <div class="ch-al-loc">${ic('pin')} ${a.lat.toFixed(5)}, ${a.lng.toFixed(5)}${typeof a.acc === 'number' ? ` · ±${Math.round(a.acc)} m` : ''}</div>
      <div class="ch-al-nav"><a href="${wazeLink(a.lat, a.lng)}" target="_blank" rel="noopener noreferrer">Waze</a><a href="${mapsLink(a.lat, a.lng)}" target="_blank" rel="noopener noreferrer">Google Maps</a></div>`
      : '<div class="ch-al-loc">Locația nu a fost disponibilă când s-a trimis alarma.</div>'}
    <div class="ch-al-foot">${going.length ? `<span class="ok">Pe drum: ${names}</span>` : closed ? '<span>Nimeni n-a confirmat</span>' : '<span>Se așteaptă răspuns…</span>'}
      ${!closed && !mine ? '<button class="ch-al-go" data-go="patrula">Răspunde în Patrula</button>' : ''}</div>
  </div>`;
}
async function mountMaps() {
  const boxes = [...document.querySelectorAll('#ch-list .ch-map:not(.on)')]; if (!boxes.length) return;
  try {
    if (!window.L) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l);
      await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'L');
    }
  } catch { boxes.forEach(b => b.remove()); return; }
  const L = window.L;
  for (const box of boxes) {
    if (!document.body.contains(box)) continue; box.classList.add('on');
    const lat = +box.dataset.lat, lng = +box.dataset.lng, acc = +box.dataset.acc;
    const map = L.map(box, { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false, attributionControl: false }).setView([lat, lng], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    if (acc > 0) L.circle([lat, lng], { radius: acc, color: '#EF4444', weight: 1, fillOpacity: .12 }).addTo(map);
    L.circleMarker([lat, lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#EF4444', fillOpacity: 1 }).addTo(map);
  }
}

function paintList(stick = true) {
  const el = $('#ch-list'); if (!el) return;
  const near = window.innerHeight + scrollY >= document.body.scrollHeight - 160;
  el.innerHTML = listHTML(); mountMaps();
  if (stick || near) requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight }));
}

export function viewChat() {
  if (!cloud.configured()) return '<section class="card"><p class="muted">Partea online nu e pornită.</p></section>';
  if (!st.ready) { load(); return `<div class="ol-wait">${ic('loop')} Se încarcă…</div>`; }
  if (!cloud.user() || !st.prof?.team_id) return `<section class="card"><p class="muted">Chatul e între colegii din aceeași echipă. Intră întâi în echipă cu codul.</p>
    <button class="btn primary wide" data-act="team-code">${ic('users')} Am codul echipei</button></section>`;
  const n = Object.keys(st.members).length;
  setTimeout(() => { window.scrollTo({ top: document.body.scrollHeight }); markSeen(); mountMaps(); }, 30);
  return `<div class="ch-bg" aria-hidden="true"></div>${watermark()}<section class="ch-head"><span class="ch-h-ic">${ic('chat')}</span><div><b>${esc(st.prof.team?.name || 'Echipa')}</b><small>${n} ${n === 1 ? 'membru' : 'membri'} · vede toată echipa</small></div></section>
    <div id="ch-list" class="ch-list">${listHTML()}</div>
    <div class="ch-bar">
      <textarea id="ch-in" rows="1" maxlength="2000" placeholder="Mesaj pentru echipă…" aria-label="Mesaj">${esc(ui.chatDraft || '')}</textarea>
      <button class="ch-send" type="button" data-act="chat-send" aria-label="Trimite">${ic('right')}</button>
    </div>`;
}

/* Protection (2026-12-07, the user asked for the stories' protection on the chat too): the text can't be selected,
   copied or long-pressed, the conversation blurs as soon as the app loses focus (app switcher, PrintScreen), and the
   reader's name + time sit faintly across it. A web app can't block the phone's own screenshot buttons; the name
   on the picture says who took it. */
function watermark() {
  const who = [S.profile?.prenume, S.profile?.nume].filter(Boolean).join(' ') || st.members[cloud.user()?.id]?.display_name || 'WorkShift';
  const when = new Date().toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const t = `${who} · ${when}`.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='170'><text x='150' y='95' text-anchor='middle' transform='rotate(-28 150 85)' font-family='Manrope,sans-serif' font-size='14' font-weight='700' fill='rgba(255,255,255,0.075)'>${t}</text></svg>`;
  return `<div class="ch-wm" aria-hidden="true" style="background-image:url(&quot;data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}&quot;)"></div>`;
}
const onChatScreen = () => ui.route === 'chat';
function shield(on) { document.body.classList.toggle('ch-shield', on && onChatScreen()); }
window.addEventListener('blur', () => shield(true));
window.addEventListener('focus', () => shield(false));
document.addEventListener('visibilitychange', () => shield(document.hidden));
['copy', 'cut', 'contextmenu', 'dragstart'].forEach(type => document.addEventListener(type, e => {
  if (onChatScreen() && e.target.closest?.('#ch-list')) { e.preventDefault(); if (type === 'copy' || type === 'cut') toast('Mesajele din chat nu se pot copia', 'err'); }
}, true));
document.addEventListener('keydown', e => {
  if (!onChatScreen()) return;
  if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey && /^[345sS]$/.test(e.key))) {
    shield(true); try { navigator.clipboard?.writeText(''); } catch { /* */ }
    toast('Chatul nu se poate salva', 'err'); setTimeout(() => shield(!document.hasFocus()), 1500);
  }
}, true);

async function send() {
  const inp = $('#ch-in'); const text = (inp?.value || '').trim(); if (!text) return;
  const btn = $('.ch-send'); btn?.classList.add('is-busy');
  try {
    const row = await cloud.sendMessage(text);
    ui.chatDraft = ''; if (inp) { inp.value = ''; inp.style.height = ''; inp.focus(); }
    if (!st.list.some(m => m.id === row.id)) st.list.push(row);
    haptic(8); markSeen(); paintList(true);
  } catch (e) { toast(e.message || 'Mesajul nu a plecat. Verifică internetul.', 'err'); }
  btn?.classList.remove('is-busy');
}
actions['chat-send'] = () => send();
actions['chat-del'] = async el => {
  if (!window.confirm('Ștergi mesajul pentru toată echipa?')) return;
  try { await cloud.deleteMessage(el.dataset.id); const m = st.list.find(x => x.id === el.dataset.id); if (m) { m.deleted_at = new Date().toISOString(); m.body = '·'; } paintList(false); }
  catch (e) { toast(e.message || String(e), 'err'); }
};
document.addEventListener('input', e => {
  if (e.target.id !== 'ch-in') return;
  ui.chatDraft = e.target.value;
  e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px';
});
document.addEventListener('keydown', e => {
  // Enter sends on a keyboard; Shift+Enter makes a new line (phones keep Enter as a new line)
  if (e.target.id === 'ch-in' && e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); }
});

/** A message came in (realtime): update the list if the chat is open, otherwise count it and say who wrote. */
export function onChat(ev) {
  const r = ev.row; if (!r?.id) return;
  const i = st.list.findIndex(m => m.id === r.id);
  if (i >= 0) st.list[i] = r; else if (ev.isNew) st.list.push(r);
  if (ui.route === 'chat' && !document.hidden) { markSeen(); paintList(false); return; }
  if (ev.isNew && !ev.mine) {
    S.chatUnread = (S.chatUnread || 0) + 1; save();
    const who = st.members[r.from_user]?.display_name || 'Un coleg';
    if (r.kind === 'alarm') toast(`🚨 ${who} solicită sprijin: ${r.meta?.kind || ''}`, 'err');
    else toast(`💬 ${who}: ${r.body.length > 60 ? r.body.slice(0, 59) + '…' : r.body}`, 'ok');
    if (ui.route === 'home') nav.refresh(0, true);
  }
}
export const invalidateChat = () => { st.ready = false; };
/** Fetch the conversation again (after the live connection opens, or when the phone wakes up on the chat). */
export async function resyncChat() {
  if (!st.ready || ui.route !== 'chat') { if (ui.route !== 'chat') cloud.chatUnread().catch(() => {}); return; }
  try { const { list } = await cloud.chatMessages(); st.list = list; markSeen(); paintList(false); } catch { /* next time */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.route === 'chat') resyncChat(); });
void nav;
