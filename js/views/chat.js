// Chat echipă (2026-12-07, the user: "vreau să adaugi un chat cu toată echipa"). One conversation for the whole
// team, live (Supabase realtime) and with a notification on the colleagues' phones. Only the list is redrawn when a
// message comes in, so the text being typed is never lost.
import { S, save } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic } from '../core.js';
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
    const text = m.deleted_at ? '<i class="ch-del">Mesaj șters</i>' : linkify(m.body);
    return `${sep}<div class="ch-msg ${mine ? 'me' : ''} ${cont ? 'cont' : ''}">
      ${mine ? '' : `<span class="ch-face">${cont ? '' : face(who)}</span>`}
      <div class="ch-b">${!mine && !cont ? `<b class="ch-name">${esc(who?.display_name || 'Fost coleg')}</b>` : ''}<p>${text}</p>
        <small>${hhmm(m.created_at)}${mine && !m.deleted_at ? ` · <button class="ch-x" data-act="chat-del" data-id="${m.id}">Șterge</button>` : ''}</small></div></div>`;
  }).join('');
}
function paintList(stick = true) {
  const el = $('#ch-list'); if (!el) return;
  const near = window.innerHeight + scrollY >= document.body.scrollHeight - 160;
  el.innerHTML = listHTML();
  if (stick || near) requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight }));
}

export function viewChat() {
  if (!cloud.configured()) return '<section class="card"><p class="muted">Partea online nu e pornită.</p></section>';
  if (!st.ready) { load(); return `<div class="ol-wait">${ic('loop')} Se încarcă…</div>`; }
  if (!cloud.user() || !st.prof?.team_id) return `<section class="card"><p class="muted">Chatul e între colegii din aceeași echipă. Intră întâi în echipă cu codul.</p>
    <button class="btn primary wide" data-act="team-code">${ic('users')} Am codul echipei</button></section>`;
  const n = Object.keys(st.members).length;
  setTimeout(() => { window.scrollTo({ top: document.body.scrollHeight }); markSeen(); }, 30);
  return `<section class="ch-head"><span class="ch-h-ic">${ic('chat')}</span><div><b>${esc(st.prof.team?.name || 'Echipa')}</b><small>${n} ${n === 1 ? 'membru' : 'membri'} · vede toată echipa</small></div></section>
    <div id="ch-list" class="ch-list">${listHTML()}</div>
    <div class="ch-bar">
      <textarea id="ch-in" rows="1" maxlength="2000" placeholder="Mesaj pentru echipă…" aria-label="Mesaj">${esc(ui.chatDraft || '')}</textarea>
      <button class="ch-send" type="button" data-act="chat-send" aria-label="Trimite">${ic('right')}</button>
    </div>`;
}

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
    toast(`💬 ${who}: ${r.body.length > 60 ? r.body.slice(0, 59) + '…' : r.body}`, 'ok');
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
