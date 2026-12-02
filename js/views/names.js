// "Verifică numele" (2026-12-02, the user: "asigură-te că adaugă toți colegii, iar pe ce nu e sigur să apară o
// notificare și să editeze utilizatorul"). After an import, every name the app isn't sure about is listed here: what
// was read, my guess, and a field to correct it. A correction is remembered for the next plannings.
import { S, save, newId, audit } from '../store.js';
import { esc, toast, actions, nav, ui } from '../core.js';
import { ic } from '../icons.js';
import { pageHead } from './shared.js';
import { rememberAlias, samePeopleLoose } from '../people.js';

export function viewNames() {
  const list = S.nameReview || [];
  const team = [...new Set((S.team || []).map(t => t.name))].sort((a, b) => a.localeCompare(b, 'ro'));
  if (!list.length) return `${pageHead('Verifică numele')}<section class="card"><p class="muted">Toate numele din planificare sunt clare. ${ic('check')}</p><button class="btn primary wide" data-go="cal">Înapoi la calendar</button></section>`;
  return `${pageHead('Verifică numele', `${list.length} ${list.length === 1 ? 'nume' : 'nume'} din planificare de confirmat`)}
    <p class="muted small nv-help">Așa le-am citit din planificare. Dacă e cineva din lista ta, alege-l. Dacă numele e greșit, corectează-l. Țin minte corecturile pentru data viitoare.</p>
    <datalist id="nv-team">${team.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    ${list.map((r, i) => `<section class="card nv ${r.how}" style="--i:${i}">
      <div class="nv-read"><small>Citit din planificare</small><b>${esc(r.raw)}</b>${r.how === 'guess' ? '<span class="nv-tag">probabil</span>' : '<span class="nv-tag new">nou</span>'}</div>
      <label class="fld"><span>Cine este</span><input class="field" list="nv-team" data-nv="${i}" value="${esc(r.suggest || r.raw)}"></label>
      ${team.length ? `<div class="nv-picks">${team.filter(n => samePeopleLoose(n, r.raw) || n === r.suggest).slice(0, 3).map(n => `<button data-act="nv-pick" data-i="${i}" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
    </section>`).join('')}
    <button class="btn primary wide nv-save" data-act="nv-save">${ic('check')} Salvează numele</button>`;
}
actions['nv-pick'] = el => { const inp = document.querySelector(`[data-nv="${el.dataset.i}"]`); if (inp) inp.value = el.dataset.v; };
actions['nv-save'] = () => {
  const list = S.nameReview || []; let n = 0;
  document.querySelectorAll('[data-nv]').forEach(inp => {
    const r = list[+inp.dataset.nv]; const to = inp.value.trim(); if (!r || !to) return;
    if (to !== r.raw) rememberAlias(r.raw, to); else { S.nameAlias ||= {}; }
    if (!S.team.some(t => samePeopleLoose(t.name, to))) S.team.push({ id: newId(), name: to, role: 'Coleg de tură' });
    // the patrol partners already written with the read name
    for (const d of Object.values(S.days)) if (d.partners?.includes(r.raw)) d.partners = [...new Set(d.partners.map(p => (p === r.raw ? to : p)))];
    n++;
  });
  S.nameReview = []; audit(`Nume confirmate: ${n}`); save(); toast(`Gata: ${n} ${n === 1 ? 'nume confirmat' : 'nume confirmate'}`, 'ok'); nav.go('cal');
};
void ui;
