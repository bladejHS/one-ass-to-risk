// WorkShift — shell, router, boot (splash → PIN → onboarding → app).
import { S, save, locked } from './store.js';
import { todayKey } from './dates.js';
import { $, $$, esc, haptic, actions, ui, nav, animateIn, ripple, reduced, closeSheet } from './core.js';
import { ic, mark, wordmark, flag } from './icons.js';
import { dur, refreshNotifs, unread } from './views/shared.js';
import { viewHome, viewCal, viewShift, viewPontaj, viewReports } from './views/main.js';
import { viewSalary } from './views/salary.js';
import { viewTeam, viewLeaves, viewRecov, viewProfile, viewSettings, viewNotifs, viewNotes, onboarding, register, lockScreen, applyTheme, setTheme } from './views/more.js';
import { viewImp } from './views/import.js';
import { viewMerits } from './views/merits.js';
import { viewOnline, bootCloud } from './views/online.js';
import { showWhatsNew, markWhatsNewSeen } from './views/whatsnew.js';
import { viewPatrol, askTeamCode, showAlarm, askPhone } from './views/patrol.js';
import { viewSwap } from './views/swap.js';
import { viewChat } from './views/chat.js';

// 2026-12-13 (the user's home picture): five tabs, the app's shield in the middle opens Patrula; Pontaj moved to Acasă
const TABS = [['home', 'home', 'Acasă'], ['cal', 'cal', 'Planificare'], ['patrula', 'shield', 'Patrula'], ['salariu', 'wallet', 'Salariu'], ['profil', 'user', 'Profil']];
const ROUTES = {
  home: { tab: 'home', render: viewHome, bare: true },
  cal: { tab: 'cal', render: viewCal, title: 'Calendar' },
  pontaj: { back: 'home', render: viewPontaj, title: 'Pontaj' },
  salariu: { tab: 'salariu', render: viewSalary, title: 'Salariu' },
  profil: { tab: 'profil', render: viewProfile, title: 'Profil' },
  tura: { back: 'cal', render: p => viewShift(p || todayKey()), title: 'Detalii tură' },
  echipa: { back: 'home', render: viewTeam, title: 'Echipa' },
  concedii: { back: 'home', render: viewLeaves, title: 'Concedii' },
  recuperari: { back: 'home', render: viewRecov, title: 'Recuperări' },
  rapoarte: { back: 'home', render: viewReports, title: 'Rapoarte' },
  setari: { back: 'profil', render: viewSettings, title: 'Setări' },
  notificari: { back: 'home', render: viewNotifs, title: 'Notificări' },
  notite: { back: 'profil', render: viewNotes, title: 'Notițe' },
  import: { back: 'home', render: viewImp, title: 'Încarcă' },
  merite: { back: 'home', render: viewMerits, title: 'Activități de merit' },
  colegi: { back: 'home', render: viewOnline, title: 'Colegii online' },
  patrula: { tab: 'patrula', render: viewPatrol, title: 'Patrula' },
  schimb: { back: 'home', render: viewSwap, title: 'Schimb de tură' },
  chat: { back: 'home', render: viewChat, title: 'Chat echipă' },
  nume: { tab: 'cal', render: viewCal, title: 'Calendar' },
};
const scrollMem = {};
let depth = 0, lastRoute = null, hiddenAt = 0;

function parseHash() { const h = location.hash.replace(/^#\/?/, ''); const [r, ...rest] = h.split('/'); return { r: ROUTES[r] ? r : 'home', p: rest.join('/') }; }
nav.go = path => { const cur = parseHash(); scrollMem[cur.r + cur.p] = scrollY; location.hash = `#/${path}`; };
nav.back = () => { if (depth > 0) history.back(); else nav.go(ROUTES[ui.route]?.back || 'home'); };

function shell() {
  document.body.insertAdjacentHTML('afterbegin', `<div class="bg-fx" aria-hidden="true"></div>
    <header class="top" id="top"></header>
    <main id="view" tabindex="-1"></main>
    <nav class="tabs" id="tabs" aria-label="Navigare principală"><i class="tab-ind"></i>${TABS.map(([r, i, l]) => r === 'patrula' ? `<button class="tab tab-c" data-go="${r}" data-tab="${r}" aria-label="${l}"><span class="tc-ring">${mark('m-tab')}</span></button>` : `<button class="tab" data-go="${r}" data-tab="${r}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>
    <div id="sheet-root"></div><div id="toast" class="toast" role="status" aria-live="polite"></div><div id="banner" class="banner" role="status"></div>`);
}
function topbar(route) {
  const R = ROUTES[route]; const n = unread();
  const theme = `<button class="icon-btn" data-act="theme-toggle" aria-label="Schimbă tema">${ic(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>`;
  if (R.bare) return '';
  // 2026-12-05 design: the calendar has its own bar — back to Acasă, the title in the middle, the view filter
  if (route === 'cal' || route === 'nume') return `<button class="icon-btn round" data-go="home" aria-label="Acasă">${ic('left')}</button><b class="top-title">Calendar Ture</b><span class="top-r"><button class="icon-btn round" data-act="cal-filter" aria-label="Afișare">${ic('filter')}</button></span>`;
  if (R.back) return `<button class="icon-btn" data-act="back" aria-label="Înapoi">${ic('left')}</button><b class="top-title">${esc(R.title)}</b><span class="top-r">${theme}</span>`;
  return `<span class="brand">${mark('m-sm')}${wordmark('wm-sm')}</span><span class="top-r">${flag('f-patch')}${theme}<button class="icon-btn bell" data-go="notificari" aria-label="Notificări">${ic('bell')}${n ? `<span class="badge">${n}</span>` : ''}</button></span>`;
}
function fillCounts(view) {
  $$('[data-count]', view).forEach(el => { const v = +el.dataset.count; el.textContent = el.dataset.fmt === 'lei' ? Math.round(v).toLocaleString('ro-RO') : el.dataset.fmt === 'h' ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v)); });
}
function render(dir = 0, keepScroll = false) {
  const { r, p } = parseHash(); const R = ROUTES[r];
  ui.route = r; ui.param = p; ui.tab = R.tab || ROUTES[R.back]?.tab || 'home';
  const view = $('#view'); const top = $('#top');
  top.innerHTML = topbar(r); top.classList.toggle('hidden', !!R.bare); top.classList.toggle('sub', !!R.back || r === 'cal' || r === 'nume');
  document.body.classList.toggle('sub-page', !!R.back);
  const y = scrollY;
  view.innerHTML = R.render(p);
  view.classList.remove('enter-r', 'enter-l', 'enter-up');
  if (dir && !reduced()) { void view.offsetWidth; view.classList.add(dir > 0 ? 'enter-r' : 'enter-l'); }
  $$('.tab').forEach((b, i) => { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); if (on) { b.setAttribute('aria-current', 'page'); $('#tabs').style.setProperty('--x', i); } else b.removeAttribute('aria-current'); });
  if (keepScroll) { window.scrollTo({ top: y }); fillCounts(view); }
  else { window.scrollTo({ top: scrollMem[r + p] ?? 0 }); delete scrollMem[r + p]; animateIn(view); }
  tick();
}
nav.refresh = (dir = 0, keepScroll = false) => render(dir, keepScroll);

window.addEventListener('hashchange', () => {
  const { r } = parseHash(); const R = ROUTES[r]; const order = TABS.map(t => t[0]);
  let dir = 1;
  if (lastRoute) {
    const a = ROUTES[lastRoute];
    if (a.tab && R.tab) dir = order.indexOf(R.tab) >= order.indexOf(a.tab) ? 1 : -1;
    else if (a.back && !R.back) { dir = -1; depth = Math.max(0, depth - 1); }
    else if (R.back && !a.back) { dir = 1; depth++; }
  }
  lastRoute = r; closeSheet(true); render(dir);
});

function tick() { $$('[data-left]').forEach(el => { el.textContent = dur(+el.dataset.left - Date.now()); }); }
setInterval(() => { if (!document.hidden) tick(); }, 30000);

/* ── global events ── */
function bind() {
  document.addEventListener('pointerdown', ripple);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); const g = e.target.closest('[data-go]');
    if (g && !(a && g.contains(a))) { e.preventDefault(); haptic(4); nav.go(g.dataset.go); return; }
    if (!a || (a.closest('#sheet-root') && a.dataset.act === 'close')) return;
    const fn = actions[a.dataset.act];
    if (fn) { if (!(a.tagName === 'INPUT' && a.type === 'checkbox')) e.preventDefault(); fn(a, e); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  let sx = null, sy = null;
  $('#view').addEventListener('touchstart', e => { if (ui.route !== 'cal') return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $('#view').addEventListener('touchend', e => {
    if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && e.target.closest('#cal')) actions.calmonth({ dataset: { d: dx < 0 ? 1 : -1 } });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (S.settings.pin && hiddenAt && Date.now() - hiddenAt > 5 * 60e3) { import('./store.js').then(m => { m.lockNow(); location.reload(); }); return; }
    if (ui.route === 'home' && !$('#sheet-root').innerHTML) render(0, true);
  });
}
actions.back = () => nav.back();
actions['theme-toggle'] = el => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', el);

/* ── slide-in banner for the most important unread notification ── */
function banner() {
  refreshNotifs();
  const n = S.notifs.find(x => !x.read && ['shift', 'force', 'soon', 'plan', 'swapok', 'swapno'].includes(x.kind));
  if (!n || sessionStorage.getItem('ws:bn-' + n.id)) return;
  sessionStorage.setItem('ws:bn-' + n.id, '1');
  const b = $('#banner');
  b.innerHTML = `<span class="bn-ic ${n.kind}">${ic({ force: 'alert', soon: 'clock', plan: 'cal', swapok: 'check', swapno: 'x' }[n.kind] || 'bell')}</span><span class="bn-m"><b>${esc(n.title)}</b><span>${esc(n.body)}</span></span>`;
  b.onclick = () => { n.read = true; save(); b.classList.remove('show'); if (n.go) nav.go(n.go); };
  setTimeout(() => b.classList.add('show'), 700); setTimeout(() => b.classList.remove('show'), 7000);
  if (S.settings.notif && 'Notification' in window && Notification.permission === 'granted') { try { new Notification(n.title, { body: n.body, icon: 'icons/icon-192.png', tag: n.id }); } catch { /* */ } }
}

/* ── splash ── */
function splash() {
  const el = $('#splash'); if (!el) return Promise.resolve();
  if (reduced() || sessionStorage.getItem('ws:splash')) { el.remove(); return Promise.resolve(); }
  sessionStorage.setItem('ws:splash', '1');
  $('.sp-mark', el).innerHTML = mark('m-splash');
  // 2026-12-01: night chase on black (js/chase.js); the brand comes in once the patrol has stopped the car
  const cv = $('.sp-scene', el);
  return new Promise(res => {
    const done = () => { if (el.classList.contains('out')) return; cv._stop?.(); el.classList.add('out'); res(); setTimeout(() => el.remove(), 700); };
    el.addEventListener('click', done);
    // 2026-12-02: the openings take turns, a different one at every launch
    const LIST = ['chase', 'fridge', 'radiation', 'call', 'dispatch', 'pension', 'spin', 'doctor', 'bribe', 'swat', 'watch'];
    let n = 0; try { n = (+localStorage.getItem('ws:scene') || 0) % LIST.length; localStorage.setItem('ws:scene', String(n + 1)); } catch { /* */ }
    // the logo never covers the scene: it comes on black once the scene is over
    const name = LIST[n]; const onTitle = () => {};
    (name === 'chase' ? import('./chase.js').then(({ playChase }) => playChase(cv, { onTitle })) : import('./scenes.js').then(({ playScene }) => playScene(cv, name, { onTitle })))
      .then(() => { el.classList.add('ending', 'play'); setTimeout(done, 2000); })
      .catch(() => { el.classList.add('play'); setTimeout(done, 1850); });
  });
}

/* ── boot ── */
(async function boot() {
  applyTheme();
  const sp = splash();
  if (locked) { await sp; await lockScreen(); applyTheme(); }
  shell(); bind();
  if (!location.hash) history.replaceState(null, '', '#/home');
  lastRoute = parseHash().r;
  render(0);
  await sp;
  if (!S.settings.onboarded) { await onboarding(); await register(); markWhatsNewSeen(); render(1); }
  else await showWhatsNew();
  banner(); bootCloud();
  askPhone().then(() => askTeamCode());
  // opened from an alarm notification
  { const m = location.hash.match(/alarm=([0-9a-f-]{36})/); if (m) import('./cloud.js').then(async c => { await c.client(); const a = (await c.activeAlarms()).find(x => x.id === m[1]); if (a) showAlarm(a, true); }); }
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'swap') nav.go('schimb'); if (e.data?.type === 'chat') nav.go('chat'); if (e.data?.type === 'alarm') import('./cloud.js').then(async c => { await c.client(); const a = (await c.activeAlarms()).find(x => x.id === e.data.id); if (a) showAlarm(a, true); }); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
