// "Verifică numele" (2026-12-02, the user: "asigură-te că adaugă toți colegii, iar pe ce nu e sigur să apară o
// notificare și să editeze utilizatorul"). After an import, every name the app isn't sure about is listed here: what
// was read, my guess, and a field to correct it. A correction is remembered for the next plannings.
import { S, save, newId, audit } from '../store.js';
import { esc, toast, actions, nav, ui } from '../core.js';
import { ic } from '../icons.js';
import { pageHead } from './shared.js';
import { rememberAlias, samePeopleLoose } from '../people.js';
import { issues, settle, dayOk } from '../validate.js';
import { typeById } from '../store.js';
import { longDate } from '../dates.js';

function conflictsHTML() {
  const iss = issues(); if (!iss.length) return '';
  const chip = id => { const t = typeById(id); return t ? `<b style="--c:${esc(t.color)}">${esc(t.code)}</b><small>${esc(t.name)}</small>` : '<b>—</b>'; };
  return `${S.readChecks ? `<section class="card nv-ok">${ic('check')} Am verificat fiecare zi cu totalurile din tabel${S.readChecks.fixed ? ` și am corectat singur ${S.readChecks.fixed} ${S.readChecks.fixed === 1 ? 'căsuță' : 'căsuțe'}` : ''}.</section>` : ''}<h2 class="nv-h">${ic('alert')} Ture de verificat</h2>${iss.map((c, i) => c.kind === 'day' ? `<section class="card nv conf" style="--i:${i}"><div class="nv-read"><small>${esc(longDate(c.date))}</small><b>Totalurile zilei nu se potrivesc</b></div><p class="muted small">Ce am citit pe ziua asta nu dă aceleași totaluri ca rândurile SCHIMB 1/2/3 și LIBER din poză. Uită-te pe coloana zilei în calendar și corectează dacă e nevoie.</p><div class="btn-row"><button class="btn ghost" data-go="tura/${c.date}">Deschide ziua</button><button class="btn primary" data-act="nv-dayok" data-d="${c.date}">E în regulă</button></div></section>` : `<section class="card nv conf" style="--i:${i}">
    <div class="nv-read"><small>${esc(longDate(c.date))}</small><b>${esc(c.name)}</b><span class="nv-tag">${c.kind === 'conflict' ? 'apare pe două ture' : 'fără pauză'}</span></div>
    <p class="muted small">${c.kind === 'conflict' ? 'În poză apare de două ori, cu ture diferite. Care e tura corectă?' : `${esc(c.note)}: probabil citit greșit. Confirmă sau alege altă tură.`}</p>
    <div class="nv-opts">${(c.kind === 'conflict' ? c.options : [...c.options, ...S.types.filter(t => !c.options.includes(t.id)).map(t => t.id)]).map(id => `<button data-act="nv-fix" data-n="${esc(c.name)}" data-d="${c.date}" data-v="${id}" style="--c:${esc(typeById(id)?.color || '#64748B')}">${chip(id)}</button>`).join('')}<button data-act="nv-fix" data-n="${esc(c.name)}" data-d="${c.date}" data-v="" style="--c:#64748B"><b>—</b><small>Nu lucrează</small></button></div></section>`).join('')}`;
}
actions['nv-dayok'] = el => { dayOk(el.dataset.d); save(); toast('Verificat'); nav.refresh(0, true); };
actions['nv-fix'] = el => { settle(el.dataset.n, el.dataset.d, el.dataset.v || null); save(); toast('Rezolvat'); nav.refresh(0, true); };

export function viewNames() {
  const list = S.nameReview || [];
  const conf = conflictsHTML();
  if (!list.length) return `${pageHead('Verifică planificarea')}${conf || `<section class="card"><p class="muted">Planificarea e verificată: niciun nume nesigur și nicio tură în conflict. ${ic('check')}</p><button class="btn primary wide" data-go="cal">Înapoi la calendar</button></section>`}`;
  const team = [...new Set((S.team || []).map(t => t.name))].sort((a, b) => a.localeCompare(b, 'ro'));
  if (!list.length) return `${pageHead('Verifică numele')}<section class="card"><p class="muted">Toate numele din planificare sunt clare. ${ic('check')}</p><button class="btn primary wide" data-go="cal">Înapoi la calendar</button></section>`;
  return `${pageHead('Verifică planificarea', `${list.length} nume de confirmat`)}${conf}<h2 class="nv-h">${ic('users')} Nume de confirmat</h2>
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
  S.nameReview = []; audit(`Nume confirmate: ${n}`); save(); toast(`Gata: ${n} ${n === 1 ? 'nume confirmat' : 'nume confirmate'}`, 'ok'); if (issues().length) nav.refresh(0, true); else nav.go('cal');
};
void ui;
