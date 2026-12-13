// "Ce e nou" (2026-12-07, the user: "când deschide cineva aplicația după update să îi apară mai întâi pe tot ecranul
// update-ul, iar după să nu îi mai apară niciodată"). Shown once per RELEASE, over the whole screen, before the app;
// whoever installs the app fresh never sees the old notes. A new update = a new RELEASE id and a new ITEMS list.
import { S, save } from '../store.js';
import { esc } from '../core.js';
import { ic } from '../icons.js';

export const RELEASE = '2026-12-13';
const ITEMS = [
  ['home', 'Acasă nou', 'Planificarea săptămânii, următoarea tură, statusul tău, salariul și butonul de alarmă, totul pe primul ecran.'],
  ['clock', 'Tura ta, live', 'Sus în Planificare vezi cât mai ai din tură sau până începe, la secundă.'],
  ['users', 'Colegi în serviciu', 'Pentru fiecare zi: cine e în serviciu, cine urmează și cine a terminat, cu filtre. Atingi un coleg și îi vezi săptămâna.'],
  ['cal', 'Detaliile zilei', 'Atingi de două ori o zi și se deschide un panou: tura, colegii, câți sunt planificați, schimburi și observații.'],
  ['bell', 'Notificări noi', 'Tură nouă, program modificat, tură care începe în curând, schimb aprobat sau respins.'],
  ['chart', 'Evoluția programului', 'În Rapoarte: ultimele 6 luni, cu ture, ore, nopți, zile libere și ore suplimentare.'],
];

/** For a fresh install: the notes are about things this person never had, so they are marked as seen. */
export function markWhatsNewSeen() { if (S.whatsNewSeen !== RELEASE) { S.whatsNewSeen = RELEASE; save(); } }

/** Resolves when closed (right away when this release was already seen). */
export function showWhatsNew() {
  if (S.whatsNewSeen === RELEASE) return Promise.resolve();
  return new Promise(resolve => {
    const el = document.createElement('div'); el.className = 'wn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Ce e nou');
    el.innerHTML = `<div class="wn-glow" aria-hidden="true"></div><div class="wn-in">
      <div class="wn-top"><span class="wn-tag">Actualizare nouă</span><h1>Ce e nou în <b>WorkShift</b></h1><p>Uite ce poți face de acum, într-un minut.</p></div>
      <div class="wn-list">${ITEMS.map(([i, t, d], n) => `<div class="wn-item" style="--i:${n}"><span class="wn-ic">${ic(i)}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></div>`).join('')}</div>
      <button class="btn primary wide wn-go">${ic('check')} Am înțeles, intră în aplicație</button></div>`;
    document.body.appendChild(el); document.documentElement.classList.add('locked');
    requestAnimationFrame(() => el.classList.add('in'));
    // marked as seen as soon as it is shown: closing the app here still counts, it never comes back
    markWhatsNewSeen();
    el.querySelector('.wn-go').addEventListener('click', () => {
      el.classList.remove('in'); document.documentElement.classList.remove('locked');
      setTimeout(() => { el.remove(); resolve(); }, 320);
    });
  });
}
