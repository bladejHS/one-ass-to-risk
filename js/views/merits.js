// Activități de merit: what you achieved on a shift — for your own record and the yearly evaluation.
import { S, save, newId, audit } from '../store.js';
import { MONTHS, todayKey, longDate, shiftMonth } from '../dates.js';
import { esc, toast, haptic, actions, ui, nav, openSheet, closeSheet, busy } from '../core.js';
import { ic } from '../icons.js';
import { pageHead, monthNav, empty, dShort } from './shared.js';

export const MERIT_CATS = [
  ['infractiune', 'Infracțiune constatată', '#EF4444'], ['autor', 'Autor identificat / reținut', '#6366F1'], ['contraventie', 'Sancțiune contravențională', '#F59E0B'],
  ['interventie', 'Intervenție la eveniment', '#1264E8'], ['ajutor', 'Persoană ajutată / salvată', '#20B879'], ['bunuri', 'Bunuri recuperate', '#22B8CF'],
  ['prevenire', 'Activitate de prevenire', '#8B5CF6'], ['altele', 'Altă realizare', '#94A3B8'],
];
const cat = id => MERIT_CATS.find(c => c[0] === id) || MERIT_CATS[MERIT_CATS.length - 1];
const list = k => (S.merits ||= {})[k] || [];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function meritCard(m, k, withDate = false) {
  const [, label, color] = cat(m.cat);
  return `<div class="merit" style="--c:${color}"><span class="mr-dot">${ic('trophy')}</span><div class="mr-m"><b>${esc(label)}${m.count > 1 ? ` <em>×${m.count}</em>` : ''}</b>${m.text ? `<span>${esc(m.text)}</span>` : ''}${withDate ? `<small>${esc(cap(longDate(k)))}</small>` : ''}</div>
    <button class="tk-del" data-act="merit-del" data-k="${k}" data-id="${m.id}" aria-label="Șterge">${ic('x')}</button></div>`;
}
/** Section for the shift page. */
export function meritsSection(k) {
  const ms = list(k);
  return `<section class="card"><div class="card-head"><h2>Activități de merit</h2>${ms.length ? `<span class="tag">${ms.reduce((a, m) => a + (m.count || 1), 0)}</span>` : ''}</div>
    ${ms.map(m => meritCard(m, k)).join('') || '<p class="muted small">Ce ai realizat în tura asta? Notează aici — te ajută la evaluarea anuală.</p>'}
    <button class="btn ghost wide" data-act="merit-add" data-k="${k}">${ic('trophy')} Adaugă activitate de merit</button></section>`;
}

export function viewMerits() {
  ui.mm ||= (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth(), all: false }; })();
  const { y, m, all } = ui.mm;
  const prefix = all ? String(y) : `${y}-${String(m + 1).padStart(2, '0')}`;
  const days = Object.keys(S.merits || {}).filter(k => k.startsWith(prefix) && S.merits[k].length).sort().reverse();
  const counts = Object.fromEntries(MERIT_CATS.map(c => [c[0], 0])); let total = 0;
  for (const k of days) for (const x of S.merits[k]) { counts[x.cat] = (counts[x.cat] || 0) + (x.count || 1); total += x.count || 1; }
  return `${pageHead('Activități de merit', 'Ce ai realizat în ture')}
    <div class="seg"><button class="${!all ? 'on' : ''}" data-act="mm-mode" data-v="0">Lună</button><button class="${all ? 'on' : ''}" data-act="mm-mode" data-v="1">An</button><i class="seg-ind" style="--n:2;--x:${all ? 1 : 0}"></i></div>
    ${all ? `<div class="month-nav"><button class="icon-btn" data-act="mm-year" data-d="-1" aria-label="Anul anterior">${ic('left')}</button><div class="mn-title"><b>${y}</b><small>Anual</small></div><button class="icon-btn" data-act="mm-year" data-d="1" aria-label="Anul următor">${ic('right')}</button></div>` : monthNav(y, m, 'mm-month')}
    <section class="money-card merit-hero"><div class="mc-anim"></div><span class="mc-l">Activități de merit · ${all ? y : `${MONTHS[m]} ${y}`}</span><b class="mc-v"><span data-count="${total}">0</span></b>
      <div class="merit-bars">${MERIT_CATS.filter(c => counts[c[0]]).map(([id, l, col]) => `<div><span>${esc(l)}</span><i style="--w:${total ? counts[id] / total * 100 : 0}%;--c:${col}"></i><b>${counts[id]}</b></div>`).join('') || '<p class="muted small" style="color:#fff;opacity:.7">Nimic încă în perioada asta.</p>'}</div></section>
    ${days.length ? days.map(k => `<section class="nday"><button class="nday-head" data-go="tura/${k}"><b>${esc(cap(longDate(k)))}</b>${ic('right')}</button>${S.merits[k].map(x => meritCard(x, k)).join('')}</section>`).join('')
      : empty('trophy', 'Nicio activitate notată', 'Deschide o zi din calendar și apasă „Adaugă activitate de merit”, sau adaugă direct de aici.')}
    <button class="btn primary wide" data-act="merit-add" data-k="${todayKey()}">${ic('plus')} Adaugă activitate</button>
    <p class="muted small center">Nu scrie nume, CNP-uri, numere de dosar sau alte date ale cetățenilor — doar ce ai realizat tu.</p>`;
}
actions['mm-mode'] = el => { ui.mm.all = el.dataset.v === '1'; nav.refresh(0); };
actions['mm-month'] = el => { const n = shiftMonth(ui.mm.y, ui.mm.m, +el.dataset.d); ui.mm.y = n.y; ui.mm.m = n.m; nav.refresh(+el.dataset.d); };
actions['mm-year'] = el => { ui.mm.y += +el.dataset.d; nav.refresh(+el.dataset.d); };
actions['merit-del'] = el => { const k = el.dataset.k; S.merits[k] = list(k).filter(x => x.id !== el.dataset.id); if (!S.merits[k].length) delete S.merits[k]; save(); toast('Activitate ștearsă'); nav.refresh(0, true); };
actions['merit-add'] = el => {
  const st = { k: el.dataset.k || todayKey(), cat: 'infractiune', count: 1, text: '', err: '' };
  const render = () => `<div class="sheet-head"><div><h3>Activitate de merit</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body">
      <label class="field-l"><span>Ziua / tura</span><input type="date" class="field" data-mf="k" value="${st.k}"></label>
      <div class="sec-label">Ce ai realizat</div>
      <div class="merit-pick">${MERIT_CATS.map(([id, l, c]) => `<button class="${st.cat === id ? 'on' : ''}" data-mc="${id}" style="--c:${c}">${ic('trophy')}<span>${esc(l)}</span></button>`).join('')}</div>
      <div class="f2 merit-f"><label class="field-l"><span>Detalii (opțional)</span><input class="field" data-mf="text" value="${esc(st.text)}" maxlength="160" placeholder="ex: furt din auto, flagrant"></label><label class="field-l"><span>Câte</span><input class="field" type="number" min="1" max="99" inputmode="numeric" data-mf="count" value="${st.count}"></label></div>
      <p class="muted small">Fără nume, CNP-uri sau numere de dosar.</p>
      <div class="form-err ${st.err ? 'show' : ''}" role="alert">${esc(st.err)}</div>
      <button class="btn primary wide" data-act="merit-save" data-busy="Salvez">${ic('check')} Salvează</button></div>`;
  openSheet(render, sheet => {
    sheet.addEventListener('input', e => { const f = e.target.dataset.mf; if (f) st[f] = f === 'count' ? +e.target.value : e.target.value; });
    sheet.addEventListener('click', e => {
      const c = e.target.closest('[data-mc]'); if (c) { st.cat = c.dataset.mc; sheet.querySelectorAll('[data-mc]').forEach(b => b.classList.toggle('on', b === c)); haptic(4); return; }
      const sv = e.target.closest('[data-act="merit-save"]'); if (!sv) return;
      if (!st.k) { st.err = 'Alege ziua.'; sheet.querySelector('.form-err').textContent = st.err; sheet.querySelector('.form-err').classList.add('show'); return; }
      if (/\b\d{13}\b/.test(st.text)) { const fe = sheet.querySelector('.form-err'); fe.textContent = 'Am găsit ceva ce seamănă cu un CNP — scoate-l.'; fe.classList.add('show'); return; }
      busy(sv, async () => { (S.merits ||= {})[st.k] ||= []; S.merits[st.k].push({ id: newId(), cat: st.cat, text: st.text.trim(), count: Math.max(1, Math.min(99, st.count || 1)), c: Date.now() }); audit(`Activitate de merit ${st.k}: ${cat(st.cat)[1]}`); save(); })
        .then(() => setTimeout(() => { closeSheet(); toast('Activitate de merit salvată'); nav.refresh(0, true); }, 400));
    });
  });
};
