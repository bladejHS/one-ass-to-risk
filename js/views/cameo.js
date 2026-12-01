// Calendar cameos (2026-12-02, the user: at a CM day a sub-inspector slides in from the left and asks "Băietu, ce
// boală te încearcă?"; at a forțare an inspector says "Nu mai fac planificarea..."). The characters' names are typed
// by the user in Setări and stay on the phone: the published app carries no real person's name.
import { S } from '../store.js';
import { esc } from '../core.js';

export const CAMEOS = {
  cm: { line: 'Băietu, ce boală te încearcă?', who: 'Șeful de tură', key: 'cameoCM', tone: '#EF4444' },
  force: { line: 'Nu mai fac planificarea...', who: 'Cel care face planificarea', key: 'cameoForce', tone: '#E8B94F' },
};
export const cameoName = kind => (S.settings[CAMEOS[kind].key] || '').trim() || CAMEOS[kind].who;

/** A drawn officer: cap with a badge, face, uniform with shoulder boards. */
const figure = tone => `<svg viewBox="0 0 120 170" class="cm-fig" aria-hidden="true">
  <path d="M18 170c2-38 18-58 42-60s40 22 42 60z" fill="#1b2b4a"/><path d="M48 112l12 22 12-22" fill="#cfe0f5"/><path d="M57 118h6l-1 30h-4z" fill="#0b1b33"/>
  <rect x="22" y="118" width="20" height="7" rx="2" fill="${tone}"/><rect x="78" y="118" width="20" height="7" rx="2" fill="${tone}"/>
  <circle cx="60" cy="74" r="27" fill="#d6a789"/><circle cx="50" cy="72" r="3" fill="#1d1d1d"/><circle cx="70" cy="72" r="3" fill="#1d1d1d"/>
  <path d="M50 88q10 6 20 0" stroke="#7a4a3a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M44 64q6-4 12-1M64 63q6-3 12 1" stroke="#4a3a2c" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M28 52q32-26 64 0l-4 8H32z" fill="#0b1b33"/><rect x="30" y="56" width="60" height="7" rx="2" fill="#0b1b33"/><path d="M34 62h52l4 6H30z" fill="#111"/>
  <circle cx="60" cy="47" r="6" fill="#E8B94F"/></svg>`;

let timer = 0;
export function showCameo(kind) {
  if (S.settings.cameos === false) return;
  const c = CAMEOS[kind]; if (!c) return;
  document.querySelector('.cameo')?.remove(); clearTimeout(timer);
  const el = document.createElement('div');
  el.className = 'cameo'; el.style.setProperty('--tone', c.tone); el.setAttribute('role', 'status');
  el.innerHTML = `${figure(c.tone)}<div class="cm-talk"><span class="cm-who">${esc(cameoName(kind))}</span><p>${esc(c.line)}</p></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const out = () => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 450); };
  el.addEventListener('click', out); addEventListener('hashchange', out, { once: true }); timer = setTimeout(out, 3800);
}
