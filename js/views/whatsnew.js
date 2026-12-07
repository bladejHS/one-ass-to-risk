// "Ce e nou" (2026-12-07, the user: "când deschide cineva aplicația după update să îi apară mai întâi pe tot ecranul
// update-ul, iar după să nu îi mai apară niciodată"). Shown once per RELEASE, over the whole screen, before the app;
// whoever installs the app fresh never sees the old notes. A new update = a new RELEASE id and a new ITEMS list.
import { S, save } from '../store.js';
import { esc } from '../core.js';
import { ic } from '../icons.js';

export const RELEASE = '2026-12-07';
const ITEMS = [
  ['chat', 'Chat cu toată echipa', 'Butonul verde „Chat echipă” de pe Acasă și din Patrula. Mesajele apar pe loc și vin ca notificare pe telefon.'],
  ['alert', 'Alarmele apar în chat', 'Când un coleg cere sprijin, în chat apare un card roșu cu harta de unde a cerut, Waze, Google Maps și cine e pe drum.'],
  ['camera', 'Story-uri', 'Sus pe Acasă, ca pe Instagram: poză sau text pentru echipă, 24 de ore. Nu se pot salva, iar pe ele apare numele celui care le privește.'],
  ['up', 'Trimiți planificarea cui vrei', 'Alegi un coleg din echipă sau pe toți colegii. Doar cine e ales primește mesajul.'],
  ['sheet', 'Dispecerul în calendar', 'În fiecare zi vezi cine e dispecer și la ce oră. Planificarea dispecerilor o încarcă cel care a creat echipa.'],
  ['user', 'Poza colegului, mare', 'Atingi poza unui coleg și se deschide mare.'],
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
