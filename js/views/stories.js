// Story-uri (2026-12-07, the user: "să poți pune story-uri, iar în main tab să apară sus story-ul ca pe Instagram,
// dar să nu poată fi salvat sau să îi faci screenshot"). Photo or text, 24 h, only the team sees them.
// Saving is blocked: no image URL ever reaches the page (bytes → canvas), no long-press menu, no drag, and the story
// closes when the app loses focus or PrintScreen is pressed. A web app cannot stop the phone's own screenshot
// buttons, so every story is drawn with the viewer's name and the time across it: a screenshot shows who took it.
import { S } from '../store.js';
import { $, esc, toast, actions, ui, nav, haptic, openSheet, closeSheet, repaint } from '../core.js';
import { ic } from '../icons.js';
import * as cloud from '../cloud.js';

const DUR = 6000;
const COLORS = ['#1452C9', '#0F766E', '#7C3AED', '#B91C1C', '#C2410C', '#111827'];
let st = { ready: false, loading: false, list: [], seen: new Set(), members: {}, key: '' };
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const ago = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'acum' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`; };
const myId = () => cloud.user()?.id;

async function load(force) {
  if (st.loading || (!force && st.ready && Date.now() - st.at < 60e3)) return;
  st.loading = true;
  try {
    await cloud.client();
    if (cloud.user()) {
      const [{ list, seen }, t] = await Promise.all([cloud.liveStories(), cloud.team()]);
      st.list = list; st.seen = new Set(seen); st.members = Object.fromEntries((t.members || []).map(m => [m.id, m])); st.team = !!t.prof?.team_id;
    }
  } catch { /* the row just stays as it was */ }
  st.loading = false; st.ready = true; st.at = Date.now();
  const key = st.list.map(x => x.id).join() + '|' + [...st.seen].join();
  if (key !== st.key) { st.key = key; if (ui.route === 'home') nav.refresh(0, true); }
}

/** Stories grouped per person: me first, then colleagues with something new, then the ones already seen. */
function groups() {
  const by = new Map();
  for (const s of st.list) { if (new Date(s.expires_at) < new Date()) continue; if (!by.has(s.from_user)) by.set(s.from_user, []); by.get(s.from_user).push(s); }
  const out = [...by.entries()].map(([uid, items]) => ({ uid, items, unseen: items.some(x => !st.seen.has(x.id)) && uid !== myId(), last: items[items.length - 1].created_at }));
  return out.filter(g => g.uid !== myId()).sort((a, b) => (b.unseen - a.unseen) || (a.last < b.last ? 1 : -1));
}
const face = (m, size) => m?.avatar_url ? `<img src="${esc(m.avatar_url)}" alt="" draggable="false" style="width:${size}px;height:${size}px">` : `<span class="st-ini" style="width:${size}px;height:${size}px;font-size:${size * .34}px">${esc(ini(m?.display_name))}</span>`;
const short = n => (n || 'Coleg').split(/\s+/)[0];

/** The row at the top of Acasă. Empty (nothing drawn) when the online part is off or I'm not in a team. */
export function storyRow() {
  if (!cloud.configured()) return '';
  try { if (!localStorage.getItem('ws:auth')) return ''; } catch { return ''; }
  load();
  if (st.ready && !st.team) return '';
  const mineItems = st.list.filter(s => s.from_user === myId());
  const me = st.members[myId()] || { display_name: [S.profile?.prenume, S.profile?.nume].filter(Boolean).join(' '), avatar_url: null };
  const meBtn = `<button class="st-b ${mineItems.length ? 'ring seen' : ''}" data-act="${mineItems.length ? 'st-open' : 'st-add'}" data-u="${esc(myId() || '')}"><span class="st-ring">${face(me, 58)}</span>${mineItems.length ? '' : `<i class="st-plus">${ic('plus')}</i>`}<small>Story-ul tău</small></button>
    ${mineItems.length ? `<button class="st-b add" data-act="st-add"><span class="st-ring">${ic('plus')}</span><small>Adaugă</small></button>` : ''}`;
  const others = groups().map(g => `<button class="st-b ring ${g.unseen ? '' : 'seen'}" data-act="st-open" data-u="${esc(g.uid)}"><span class="st-ring">${face(st.members[g.uid], 58)}</span><small>${esc(short(st.members[g.uid]?.display_name))}</small></button>`).join('');
  return `<div class="st-row" role="list" aria-label="Story-uri">${meBtn}${others}</div>`;
}

/* ───────── new story ───────── */
let draft = null;
async function shrink(file) {
  // re-drawn on a canvas: max 1080×1920, JPEG — this also drops EXIF (GPS position, phone model)
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const k = Math.min(1, 1080 / bmp.width, 1920 / bmp.height);
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
  let q = .84, blob;
  do { blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); q -= .12; } while (blob && blob.size > 950e3 && q > .3);
  return { blob, preview: cv.toDataURL('image/jpeg', .6) };
}
function composer() {
  const d = draft;
  return `<div class="sheet-head"><div><h3>Story nou</h3><p class="muted small">Îl vede doar echipa ta, 24 de ore.</p></div><button class="icon-btn" data-act="close" aria-label="Închide">✕</button></div>
    <div class="sheet-body">
      <div class="st-prev" style="--bg:${d.bg}">${d.preview ? `<img src="${d.preview}" alt="" draggable="false">` : ''}<p>${esc(d.caption || (d.preview ? '' : 'Scrie un text…'))}</p></div>
      <div class="st-tools">
        <label class="btn ghost">${ic('camera')} ${d.preview ? 'Altă poză' : 'Poză'}<input type="file" accept="image/*" id="st-file" hidden></label>
        ${d.preview ? '<button class="btn ghost" data-act="st-nophoto">Doar text</button>' : `<div class="st-colors">${COLORS.map(c => `<button class="${c === d.bg ? 'on' : ''}" data-act="st-bg" data-c="${c}" style="background:${c}" aria-label="Culoare"></button>`).join('')}</div>`}
      </div>
      <textarea id="st-cap" class="field" rows="2" maxlength="300" placeholder="${d.preview ? 'Text pe poză (opțional)' : 'Ce vrei să spui echipei?'}">${esc(d.caption || '')}</textarea>
      <button class="btn primary wide" data-act="st-post" ${d.blob || (d.caption || '').trim() ? '' : 'disabled'}>${ic('check')} Publică</button>
    </div>`;
}
actions['st-add'] = () => {
  draft = { blob: null, preview: null, caption: '', bg: COLORS[0] };
  openSheet(composer, sheet => {
    sheet.addEventListener('change', async e => {
      if (e.target.id !== 'st-file' || !e.target.files?.[0]) return;
      try { const r = await shrink(e.target.files[0]); draft.blob = r.blob; draft.preview = r.preview; repaint(); }
      catch { toast('Poza nu a putut fi citită', 'err'); }
    });
    sheet.addEventListener('input', e => {
      if (e.target.id !== 'st-cap') return; draft.caption = e.target.value;
      const p = $('.st-prev p', sheet); if (p) p.textContent = draft.caption || (draft.preview ? '' : 'Scrie un text…');
      const b = $('[data-act="st-post"]', sheet); if (b) b.disabled = !(draft.blob || draft.caption.trim());
    });
  });
};
actions['st-bg'] = el => { draft.bg = el.dataset.c; repaint(); };
actions['st-nophoto'] = () => { draft.blob = null; draft.preview = null; repaint(); };
actions['st-post'] = async el => {
  if (el.disabled) return; el.disabled = true; el.classList.add('is-busy');
  try { const row = await cloud.postStory(draft); st.list.push(row); st.seen.add(row.id); closeSheet(); toast('Story publicat pentru echipă', 'ok'); haptic(10); st.key = ''; if (ui.route === 'home') nav.refresh(0, true); }
  catch (e) { toast(e.message || 'Nu s-a putut publica. Verifică internetul.', 'err'); el.disabled = false; el.classList.remove('is-busy'); }
};

/* ───────── viewer ───────── */
let V = null;
const imgCache = new Map();
function closeViewer() {
  if (!V) return; cancelAnimationFrame(V.raf); clearTimeout(V.t);
  const cv = $('#st-cv'); if (cv) { cv.width = 1; cv.height = 1; }
  V.el.remove(); document.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', closeViewer);
  document.documentElement.classList.remove('locked'); imgCache.clear(); V = null;
  st.key = ''; if (ui.route === 'home') nav.refresh(0, true);
}
function onKey(e) {
  if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey && /^[345sS]$/.test(e.key))) {
    const cv = $('#st-cv'); if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
    try { navigator.clipboard?.writeText(''); } catch { /* */ }
    closeViewer(); toast('Story-urile nu se pot salva', 'err');
  }
  if (e.key === 'Escape') closeViewer();
  if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) closeViewer(); });

function openUser(uid) {
  const items = st.list.filter(s => s.from_user === uid && new Date(s.expires_at) > new Date());
  if (!items.length) return false;
  const first = Math.max(0, items.findIndex(x => !st.seen.has(x.id)));
  V.uid = uid; V.items = items; V.i = uid === myId() ? 0 : first;
  show(); return true;
}
function wrapText(ctx, text, maxW) {
  const words = text.split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
async function draw(s) {
  const cv = $('#st-cv'); if (!cv) return; const dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  ctx.fillStyle = s.path ? '#000' : s.bg; ctx.fillRect(0, 0, W, H);
  if (s.path) {
    let bmp = imgCache.get(s.id);
    if (!bmp) { $('.st-load', V.el)?.classList.add('on'); try { bmp = await createImageBitmap(await cloud.storyImage(s.path)); imgCache.set(s.id, bmp); } catch { $('.st-load', V.el)?.classList.remove('on'); ctx.fillStyle = '#9CA3AF'; ctx.font = '600 16px Manrope, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Story-ul nu mai e disponibil', W / 2, H / 2); return; } $('.st-load', V.el)?.classList.remove('on'); }
    if (!V || V.items[V.i]?.id !== s.id) return;
    const k = Math.min(W / bmp.width, H / bmp.height); const w = bmp.width * k, h = bmp.height * k;
    ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
  }
  if (s.caption) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const big = !s.path; ctx.font = `800 ${big ? 30 : 20}px Manrope, sans-serif`;
    const lines = wrapText(ctx, s.caption, W - 56); const lh = big ? 40 : 28; const y0 = big ? H / 2 - (lines.length - 1) * lh / 2 : H - 120 - (lines.length - 1) * lh;
    if (!big) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, y0 - lh, W, lines.length * lh + lh); }
    ctx.fillStyle = '#fff'; lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * lh));
  }
  // the viewer's name and the time across the story: a screenshot always says who made it
  const who = [S.profile?.prenume, S.profile?.nume].filter(Boolean).join(' ') || st.members[myId()]?.display_name || 'WorkShift';
  const mark = `${who} · ${new Date().toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-Math.PI / 6); ctx.font = '700 15px Manrope, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.textAlign = 'center';
  for (let y = -H; y < H; y += 90) for (let x = -W; x < W; x += 260) ctx.fillText(mark, x + (y / 90 % 2 ? 130 : 0), y);
  ctx.restore();
}
function show() {
  const s = V.items[V.i]; const m = st.members[s.from_user] || {}; const mine = s.from_user === myId();
  $('.st-bars', V.el).innerHTML = V.items.map((x, i) => `<i><b style="width:${i < V.i ? 100 : 0}%"></b></i>`).join('');
  $('.st-who', V.el).innerHTML = `${face(m, 34)}<span><b>${esc(mine ? 'Tu' : m.display_name || 'Coleg')}</b><small>${ago(s.created_at)}</small></span>`;
  $('.st-foot', V.el).innerHTML = mine ? `<button class="st-views" data-act="st-viewers" data-id="${s.id}">${ic('eye')} Cine a văzut</button><button class="st-del" data-act="st-del" data-id="${s.id}">${ic('trash')} Șterge</button>` : '';
  if (!mine && !st.seen.has(s.id)) { st.seen.add(s.id); cloud.storySeen(s.id).catch(() => {}); }
  draw(s); V.start = performance.now(); V.paused = 0; tick();
}
function tick() {
  cancelAnimationFrame(V.raf);
  const bar = $$bar(); const run = () => {
    if (!V) return; if (V.hold) { V.raf = requestAnimationFrame(run); return; }
    const p = (performance.now() - V.start - V.paused) / DUR; if (bar) bar.style.width = Math.min(100, p * 100) + '%';
    if (p >= 1) { step(1); return; } V.raf = requestAnimationFrame(run);
  }; V.raf = requestAnimationFrame(run);
}
const $$bar = () => V && V.el.querySelectorAll('.st-bars b')[V.i];
function step(d) {
  if (!V) return; const ni = V.i + d;
  if (ni >= 0 && ni < V.items.length) { V.i = ni; show(); return; }
  if (d < 0) { V.start = performance.now(); V.paused = 0; return; }
  // next colleague with something new, Instagram style
  const next = groups().find(g => g.uid !== V.uid && g.unseen);
  if (next) { openUser(next.uid); return; }
  closeViewer();
}
actions['st-open'] = el => {
  if (V) return; load(true);
  const root = document.createElement('div'); root.className = 'st-viewer'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Story');
  root.innerHTML = `<div class="st-bars"></div><div class="st-top"><div class="st-who"></div><button class="st-close" aria-label="Închide">✕</button></div>
    <canvas id="st-cv"></canvas><div class="st-load">${ic('loop')}</div><div class="st-tap l"></div><div class="st-tap r"></div><div class="st-foot"></div><div class="st-shield"></div>`;
  document.body.appendChild(root); document.documentElement.classList.add('locked');
  V = { el: root, i: 0, items: [], hold: false };
  root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('dragstart', e => e.preventDefault());
  $('.st-close', root).addEventListener('click', closeViewer);
  let downAt = 0, y0 = 0;
  root.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; downAt = performance.now(); y0 = e.clientY; V.hold = true; V.holdAt = performance.now(); });
  root.addEventListener('pointerup', e => {
    if (!V || e.target.closest('button')) return; V.hold = false; V.paused += performance.now() - (V.holdAt || performance.now());
    if (e.clientY - y0 > 90) { closeViewer(); return; }
    if (performance.now() - downAt < 250) step(e.clientX < innerWidth * .35 ? -1 : 1);
  });
  document.addEventListener('keydown', onKey, true); window.addEventListener('blur', closeViewer);
  if (!openUser(el.dataset.u)) closeViewer();
};
actions['st-viewers'] = async el => {
  if (!V) return; V.hold = true; V.holdAt = performance.now();
  const list = await cloud.storyViewers(el.dataset.id).catch(() => []);
  const foot = $('.st-foot', V.el); if (!foot) return;
  foot.insertAdjacentHTML('afterbegin', `<div class="st-vlist">${list.length ? list.map(v => `<span>${face(st.members[v.user_id], 26)}${esc(st.members[v.user_id]?.display_name || 'Coleg')}<small>${ago(v.seen_at)}</small></span>`).join('') : '<em>Încă nu l-a văzut nimeni</em>'}<button data-act="st-resume">Continuă</button></div>`);
};
actions['st-resume'] = () => { if (!V) return; $('.st-vlist', V.el)?.remove(); V.hold = false; V.paused += performance.now() - V.holdAt; };
actions['st-del'] = async el => {
  if (!V) return; V.hold = true; V.holdAt = performance.now();
  if (!window.confirm('Ștergi story-ul? Nu îl mai vede nimeni.')) { V.hold = false; V.paused += performance.now() - V.holdAt; return; }
  try { await cloud.deleteStory(el.dataset.id); st.list = st.list.filter(x => x.id !== el.dataset.id); V.items = V.items.filter(x => x.id !== el.dataset.id); toast('Story șters', 'ok'); if (!V.items.length) closeViewer(); else { V.i = Math.min(V.i, V.items.length - 1); V.hold = false; show(); } }
  catch (e) { toast(e.message || String(e), 'err'); }
};

/** Realtime: a colleague posted or deleted a story. */
export function onStory(ev) {
  const r = ev.row; if (!r?.id) return;
  const i = st.list.findIndex(x => x.id === r.id);
  if (r.deleted_at) { if (i >= 0) st.list.splice(i, 1); } else if (i < 0) st.list.push(r);
  st.key = ''; if (ui.route === 'home' && !V) nav.refresh(0, true);
}
