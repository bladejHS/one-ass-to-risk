// Shared UI helpers: DOM, formatting, sheets, toasts, motion, haptics, downloads.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtH = h => (Math.round((+h || 0) * 10) / 10).toString().replace('.', ',');
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const nav = { go: () => {}, back: () => {}, refresh: () => {} };

/* ── numbers that count up (never delays the real value for screen readers) ── */
export function countUp(el) {
  const to = parseFloat(el.dataset.count); const fmt = el.dataset.fmt || 'int';
  const out = v => (fmt === 'lei' ? `${Math.round(v).toLocaleString('ro-RO')}` : fmt === 'h' ? fmtH(v) : String(Math.round(v)));
  el.setAttribute('aria-label', out(to));
  if (reduced() || !to) { el.textContent = out(to); return; }
  const t0 = performance.now(), D = 900;
  const step = t => { const p = Math.min(1, (t - t0) / D); el.textContent = out(to * (1 - Math.pow(1 - p, 4))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
export const animateIn = root => $$('[data-count]', root).forEach(countUp);

/* ── haptics (Android; iOS Safari has no vibrate) ── */
export function haptic(ms = 8) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* */ } }

/* ── toast ── */
export function toast(msg, kind = 'ok') {
  let t = $('#toast'); if (!t) return;
  t.className = `toast ${kind}`; t.innerHTML = `<span class="t-dot"></span><span>${esc(msg)}</span>`;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ── bottom sheets ── */
let sheetRender = null, onClose = null, sheetLocked = false;
export function openSheet(renderFn, mount, opts = {}) {
  closeSheet(true, true);
  sheetRender = renderFn; onClose = opts.onClose || null; sheetLocked = !!opts.required;
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop" data-act="close"></div><div class="sheet ${opts.cls || ''}" role="dialog" aria-modal="true"><div class="grab"></div><div class="sheet-inner">${renderFn()}</div></div>`;
  document.documentElement.classList.add('locked');
  requestAnimationFrame(() => root.classList.add('open'));
  const sheet = $('.sheet', root);
  mount && mount(sheet);
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', e => { if ($('.sheet-inner', sheet).scrollTop <= 0 && e.target.closest('.grab, .sheet-head')) { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; } }, { passive: true });
  sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translate(-50%, ${dy}px)`; }, { passive: true });
  sheet.addEventListener('touchend', () => { if (y0 == null) return; sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
  sheet.addEventListener('click', e => { if (e.target.closest('[data-act="close"]')) closeSheet(); });
  $('#sheet-root .backdrop').addEventListener('click', () => closeSheet());
  return sheet;
}
export function repaint() {
  const inner = $('#sheet-root .sheet-inner'); if (!inner || !sheetRender) return;
  const st = inner.scrollTop; inner.innerHTML = sheetRender(); inner.scrollTop = st;
}
/** A required sheet (opts.required) closes only through its own button: closeSheet(false, true). */
export function closeSheet(instant, force) {
  const root = $('#sheet-root'); if (!root || !root.innerHTML) return;
  if (sheetLocked && !force) return; sheetLocked = false;
  sheetRender = null; const cb = onClose; onClose = null;
  document.documentElement.classList.remove('locked');
  if (instant) { root.innerHTML = ''; root.classList.remove('open'); return; }
  root.classList.remove('open');
  setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 380);
  cb && cb();
}
export function confirmSheet(title, text, okLabel, onOk, danger = true) {
  openSheet(() => `<div class="sheet-head"><div><h3>${esc(title)}</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">✕</button></div>
    <div class="sheet-body"><p class="muted">${esc(text)}</p><div class="btn-row"><button class="btn ghost" data-act="close">Renunță</button><button class="btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(okLabel)}</button></div></div>`,
  sheet => sheet.addEventListener('click', e => { if (e.target.closest('[data-act="ok"]')) { closeSheet(true); onOk(); } }));
}

/* ── buttons: loading → success / error ── */
export async function busy(btn, work) {
  if (!btn || btn.classList.contains('is-busy')) return;
  const html = btn.innerHTML; btn.classList.add('is-busy'); btn.disabled = true;
  btn.innerHTML = `<span class="spin"></span>${btn.dataset.busy ? `<span>${esc(btn.dataset.busy)}</span>` : ''}`;
  try {
    await work();
    btn.classList.remove('is-busy'); btn.classList.add('is-ok'); btn.innerHTML = '<span class="okmark">✓</span>';
    haptic(12);
  } catch (err) {
    btn.classList.remove('is-busy'); btn.classList.add('is-err'); btn.innerHTML = '<span>Eroare</span>';
    toast(err.message || 'Ceva nu a mers', 'err');
  }
  setTimeout(() => { btn.classList.remove('is-ok', 'is-err'); btn.disabled = false; btn.innerHTML = html; }, 1100);
}

/* ── ripple on press ── */
export function ripple(e) {
  const b = e.target.closest('.btn, .tile-btn, .tab, .q-item, .row, .cell, .seg button, .icon-btn, .chip-btn');
  if (!b || reduced()) return;
  const r = b.getBoundingClientRect(); const d = Math.max(r.width, r.height) * 1.6;
  const s = document.createElement('span'); s.className = 'ripple';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(s); setTimeout(() => s.remove(), 600);
}

/* ── downloads ── */
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
export function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(window[globalName]); s.onerror = () => rej(new Error('Nu am putut încărca un modul (ai internet?)')); document.head.appendChild(s); });
}

/* ── shared UI state + action registry (data-act="name" → actions.name(el, event)) ── */
export const ui = { route: 'home', param: '', cal: null, calView: 'month', noteQ: '', noteDay: '', imp: null, paint: null, listOnlyWork: false, repTab: 'luna', teamTab: 'colegi', salOpen: {} };
export const actions = {};
