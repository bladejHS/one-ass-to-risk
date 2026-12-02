// Echipă & schimburi, Concedii, Recuperări, Profil, Setări, Notificări, Notițe, Onboarding, Înregistrare, PIN.
import { S, save, typeById, newId, audit, PALETTE, nextColor, setPin, removePin, unlock, replaceState, wipeAll } from '../store.js';
import { MONTHS, key, parseKey, daysIn, addDays, todayKey, longDate } from '../dates.js';
import { dayInfo, shiftOf, recoveryBalance, normHoursPerDay } from '../model.js';
import { $, $$, esc, fmtH, toast, haptic, actions, ui, nav, openSheet, closeSheet, repaint, confirmSheet, busy, download, reduced } from '../core.js';
import { ic, mark, flag } from '../icons.js';
import { buildICS } from '../ics.js';
import { setDay, setShift, isSwapped, dShort, fullName, avatar, pageHead, empty, noteCard, addNote, unread, refreshNotifs } from './shared.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ═════════════ ECHIPĂ & SCHIMBURI ═════════════ */
// 2026-12-02, the user: "la Echipă se dublează colegii cu ce are Fulea, nu vreau să se sincronizeze asta".
// The Echipă list is mine: colleagues I added and the ones I was on patrol with. The team planning that comes from
// the server (S.roster after a sync) is not added here, and the same person written differently counts once.
const RANKS = new Set(['ag', 'agt', 'agent', 'sef', 'princ', 'pr', 'ppal', 'as', 'asp', 'aspirant', 'insp', 'inspector', 'sinsp', 'subinsp', 'sub', 'ins', 'cms', 'comisar', 'chestor', 'cpt', 'lt', 'slt', 'mr', 'pol', 'politie']);
const personKey = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(w => w.length > 1 && !RANKS.has(w)).sort().join(' ');
/** The same person, written differently: equal names, or one name's words all inside the other's ("Fulea" ~ "Fulea Ion"). */
const samePerson = (a, b) => { if (a === b) return true; const A = a.split(' '), B = b.split(' '); const [x, y] = A.length <= B.length ? [A, B] : [B, A]; return x.length > 0 && x.some(w => w.length >= 3) && x.every(w => y.includes(w)); };
function colleagues() {
  const m = new Map(); const keys = []; const hidden = (S.hiddenPeople || []);
  const add = (name, v) => {
    const k = personKey(name); if (!k) return null;
    if (hidden.some(h => samePerson(h, k))) return null;
    const hit = keys.find(x => samePerson(x.k, k)); if (hit) return m.get(hit.name);
    keys.push({ k, name }); m.set(name, v); return v;
  };
  for (const c of S.team) add(c.name, { ...c, shared: 0, next: null });
  const tk = todayKey();
  // colleagues from my own imported planning; the team planning that comes through the sync stays out of this list
  // (2026-12-02, the user: "la Echipă șterge ce se adăugase după ce s-a sincronizat cu restul colegilor")
  if (!S.cloudRosterAt) for (const nm of Object.keys(S.roster || {})) add(nm, { id: 'roster-' + nm, name: nm, role: 'Din planificare', auto: true, shared: 0, next: null });
  for (const [k, d] of Object.entries(S.days)) for (const p of d.partners || []) {
    const c = add(p, { id: 'auto-' + p, name: p, role: 'Coleg de tură', auto: true, shared: 0, next: null }); if (!c) continue;
    if (k.slice(0, 7) === tk.slice(0, 7)) c.shared++; if (k >= tk && (!c.next || k < c.next)) c.next = k;
  }
  return [...m.values()].sort((a, b) => (b.shared - a.shared) || a.name.localeCompare(b.name, 'ro'));
}
export function viewTeam() {
  const tab = ui.teamTab;
  const seg = `<div class="seg">${[['colegi', 'Colegi'], ['schimburi', 'Schimburi']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="ttab" data-v="${k}">${l}${k === 'schimburi' && S.swaps.some(s => s.status === 'asteptare') ? ' <i class="dot"></i>' : ''}</button>`).join('')}<i class="seg-ind" style="--n:2;--x:${tab === 'colegi' ? 0 : 1}"></i></div>`;
  let body;
  if (tab === 'colegi') {
    const list = colleagues();
    body = list.length ? `<div class="people">${list.map((c, i) => `<button class="person" style="--i:${i}" data-act="edit-colleague" data-name="${esc(c.name)}" aria-label="Editează ${esc(c.name)}"><span class="avatar ini" style="width:42px;height:42px;font-size:15px">${esc(c.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase())}</span>
        <div class="pp-m"><b>${esc(c.name)}</b><span>${esc(c.role || 'Coleg')}${c.next ? ` · următoarea tură împreună ${dShort(c.next)}` : ''}</span></div>${c.shared ? `<span class="pill ok">${c.shared} ture</span>` : ''}<span class="pp-edit">${ic('pencil')}</span></button>`).join('')}</div>
      <p class="muted small">Atinge un coleg ca să-i corectezi numele — se schimbă peste tot: în calendar, în patrulă, în schimburi. Colegii apar automat din planificare; datele salariale nu sunt partajate cu nimeni.</p>`
      : empty('users', 'Încă nu ai colegi', 'Încarcă planificarea și îi adaug automat pe cei din aceeași tură cu tine, sau adaugă-i manual.');
    body += `<button class="btn ghost wide" data-act="add-colleague">${ic('plus')} Adaugă coleg</button>`;
  } else {
    const st = { asteptare: ['În așteptare', 'warn'], aprobat: ['Aprobat', 'ok'], respins: ['Respins', 'bad'] };
    body = (S.swaps.length ? `<div class="list">${S.swaps.map((s, i) => `<div class="req" style="--i:${i}"><div class="rq-top"><b>${esc(cap(longDate(s.date)))}</b><span class="pill ${st[s.status][1]}">${st[s.status][0]}</span></div>
        <p>Cu <b>${esc(s.with)}</b>: tu ${esc(typeById(s.mine)?.name || '—')} ⇄ ${esc(typeById(s.theirs)?.name || '—')}</p>${s.note ? `<p class="small ${s.forced ? 'warn-t' : 'muted'}">${esc(s.note)}</p>` : ''}
        ${s.status === 'asteptare' ? `<div class="btn-row"><button class="btn ghost sm" data-act="swap-set" data-id="${s.id}" data-v="respins">${ic('x')} Respins</button><button class="btn primary sm" data-act="swap-set" data-id="${s.id}" data-v="aprobat">${ic('check')} Aprobat</button></div>` : ''}</div>`).join('')}</div>`
      : empty('swap', 'Niciun schimb de tură', 'Notează aici schimburile cerute colegilor. Când e aprobat, îl aplic automat în calendar.'));
    body += `<p class="muted small">Schimburile se țin pe telefonul tău: aprobarea o marchezi tu după ce o primești de la șef.</p><button class="btn primary wide" data-act="find-swap">${ic('search')} Găsește cu cine poți schimba</button><button class="btn ghost wide" data-act="new-swap">${ic('swap')} Solicită manual</button>`;
  }
  return `${pageHead('Echipa mea')}${seg}${body}`;
}
/** Rename a colleague everywhere (team, patrol partners, roster, swaps). */
function renameColleague(from, to) {
  if (!to || from === to) return;
  const t = S.team.find(x => x.name === from);
  if (t) t.name = to; else if (!S.team.some(x => x.name === to)) S.team.push({ id: newId(), name: to, role: 'Coleg de tură' });
  S.team = S.team.filter((x, i, a) => a.findIndex(y => y.name === x.name) === i);
  for (const d of Object.values(S.days)) if (d.partners?.includes(from)) d.partners = [...new Set(d.partners.map(p => (p === from ? to : p)))];
  for (const d of Object.values(S.days)) if (d.swapWith === from) d.swapWith = to;
  if (S.roster?.[from]) { S.roster[to] = { ...(S.roster[to] || {}), ...S.roster[from] }; delete S.roster[from]; }
  for (const sw of S.swaps) if (sw.with === from) sw.with = to;
  audit(`Coleg redenumit: ${from} → ${to}`);
}
actions['edit-colleague'] = el => {
  const name = el.dataset.name; const t = S.team.find(x => x.name === name);
  formSheet('Editează colegul', [
    { f: 'name', l: 'Nume și prenume', req: true, val: name },
    { f: 'role', l: 'Funcție / grad', val: t?.role || '', ph: 'ex: Agent' },
  ], {}, v => {
    renameColleague(name, v.name);
    const tt = S.team.find(x => x.name === v.name); if (tt) tt.role = v.role || tt.role; else S.team.push({ id: newId(), name: v.name, role: v.role });
    save(); nav.refresh(0, true); return 'Nume salvat';
  });
  setTimeout(() => document.querySelector('#sheet-root .sheet-inner')?.insertAdjacentHTML('beforeend', `<div class="sheet-body" style="padding-top:0"><button class="btn danger-ghost wide" data-act="del-colleague" data-name="${esc(name)}">${ic('trash')} Șterge colegul din listă</button></div>`), 60);
};
actions['del-colleague'] = el => { const name = el.dataset.name;
  confirmSheet('Ștergi colegul?', `„${name}” dispare din lista ta de colegi. Turele și planificarea nu se schimbă.`, 'Șterge', () => {
    S.team = S.team.filter(x => !samePerson(personKey(x.name), personKey(name)));
    (S.hiddenPeople ||= []).push(personKey(name)); audit(`Coleg șters din listă: ${name}`); save(); toast('Coleg șters'); nav.refresh(0, true);
  });
};
actions.ttab = el => { ui.teamTab = el.dataset.v; nav.refresh(0); };
actions['add-colleague'] = () => formSheet('Adaugă coleg', [{ f: 'name', l: 'Nume și prenume', req: true }, { f: 'role', l: 'Funcție / grad', ph: 'ex: Agent' }], {}, v => { S.hiddenPeople = (S.hiddenPeople || []).filter(h => !samePerson(h, personKey(v.name))); S.team.push({ id: newId(), name: v.name.trim(), role: v.role.trim() }); audit(`Coleg adăugat: ${v.name}`); save(); nav.refresh(0, true); return 'Coleg adăugat'; });
actions['new-swap'] = () => {
  const names = colleagues().map(c => c.name);
  formSheet('Solicită schimb de tură', [
    { f: 'date', l: 'Ziua', type: 'date', req: true, val: addDays(todayKey(), 1) },
    { f: 'with', l: 'Cu cine', req: true, list: names },
    { f: 'theirs', l: 'Tura pe care o iei', type: 'select', opts: S.types.map(t => [t.id, t.name]) },
    { f: 'note', l: 'Mențiuni (opțional)' },
  ], {}, v => { S.swaps.unshift({ id: newId(), date: v.date, with: v.with.trim(), mine: S.shifts[v.date] || null, theirs: v.theirs, note: v.note, status: 'asteptare', c: Date.now() }); audit(`Schimb solicitat ${v.date} cu ${v.with}`); save(); ui.teamTab = 'schimburi'; nav.refresh(0, true); return 'Cerere de schimb salvată'; });
};
actions['find-swap'] = () => formSheet('Ce zi vrei să schimbi?', [{ f: 'date', l: 'Ziua', type: 'date', req: true, val: addDays(todayKey(), 1) }], { check: v => (v.date < todayKey() ? 'Alege o zi de azi încolo.' : '') }, v => { setTimeout(() => { nav.go(`tura/${v.date}`); setTimeout(() => document.getElementById('swap')?.scrollIntoView({ behavior: 'smooth' }), 650); }, 450); return 'Caut colegii'; });
actions['swap-set'] = el => {
  const s = S.swaps.find(x => x.id === el.dataset.id); if (!s) return; s.status = el.dataset.v;
  if (s.status === 'aprobat') { setShift(s.date, s.theirs, 'Schimb de tură aprobat'); setDay(s.date, { swapWith: s.with }); if (S.roster?.[s.with]) { if (s.mine) S.roster[s.with][s.date] = s.mine; else delete S.roster[s.with][s.date]; } }
  audit(`Schimb ${s.date} ${s.status}`); save(); toast(s.status === 'aprobat' ? 'Aprobat — calendarul e actualizat' : 'Marcat respins'); nav.refresh(0, true);
};

/* ═════════════ CONCEDII ═════════════ */
export function viewLeaves() {
  const yr = new Date().getFullYear();
  const used = Object.entries(S.shifts).filter(([k, v]) => v === 'CO' && k.startsWith(String(yr))).length;
  const sick = Object.entries(S.shifts).filter(([k, v]) => v === 'CM' && k.startsWith(String(yr))).length;
  const st = { trimisa: ['Trimisă', 'warn'], aprobata: ['Aprobată', 'ok'], respinsa: ['Respinsă', 'bad'] };
  return `${pageHead('Concedii', `${yr}`)}
    <div class="stat-grid three"><div class="stat"><span class="stat-ic green">${ic('palm')}</span><b data-count="${used}">0</b><span>Zile CO în ${yr}</span></div><div class="stat"><span class="stat-ic red">${ic('alert')}</span><b data-count="${sick}">0</b><span>Zile CM</span></div><div class="stat"><span class="stat-ic blue">${ic('sheet')}</span><b>${S.leaves.filter(l => l.status === 'trimisa').length}</b><span>În așteptare</span></div></div>
    ${S.leaves.length ? `<div class="list">${S.leaves.map((l, i) => `<div class="req" style="--i:${i}"><div class="rq-top"><b>${dShort(l.from)} – ${dShort(l.to)}</b><span class="pill ${st[l.status][1]}">${st[l.status][0]}</span></div>
      <p>${esc(typeById(l.type)?.name || l.type)} · ${l.days} ${l.days === 1 ? 'zi' : 'zile'}</p>${l.reason ? `<p class="muted small">${esc(l.reason)}</p>` : ''}
      ${l.status === 'trimisa' ? `<div class="btn-row"><button class="btn ghost sm" data-act="leave-set" data-id="${l.id}" data-v="respinsa">${ic('x')} Respinsă</button><button class="btn primary sm" data-act="leave-set" data-id="${l.id}" data-v="aprobata">${ic('check')} Aprobată</button></div>` : ''}</div>`).join('')}</div>`
      : empty('palm', 'Nicio cerere de concediu', 'Notează perioada dorită; când e aprobată, o trec automat în calendar.')}
    <button class="btn primary wide" data-act="new-leave">${ic('plus')} Cerere de concediu</button>`;
}
actions['new-leave'] = () => formSheet('Cerere concediu', [
  { f: 'from', l: 'De la', type: 'date', req: true, val: addDays(todayKey(), 14) }, { f: 'to', l: 'Până la', type: 'date', req: true, val: addDays(todayKey(), 18) },
  { f: 'type', l: 'Tip', type: 'select', opts: [['CO', 'Concediu de odihnă'], ['CM', 'Concediu medical'], ['REC', 'Zile de recuperare']] },
  { f: 'reason', l: 'Motiv (opțional)', ph: 'ex: concediu de odihnă' },
], { check: v => (v.to < v.from ? 'Data de sfârșit este înaintea celei de început.' : '') }, v => {
  const days = Math.round((parseKey(v.to) - parseKey(v.from)) / 864e5) + 1;
  S.leaves.unshift({ id: newId(), from: v.from, to: v.to, type: v.type, reason: v.reason, days, status: 'trimisa', c: Date.now() });
  audit(`Cerere concediu ${v.from}–${v.to}`); save(); nav.refresh(0, true); return 'Cererea a fost salvată';
});
actions['leave-set'] = el => {
  const l = S.leaves.find(x => x.id === el.dataset.id); if (!l) return; l.status = el.dataset.v;
  if (l.status === 'aprobata') for (let k = l.from; k <= l.to; k = addDays(k, 1)) setShift(k, l.type, 'Concediu aprobat');
  audit(`Concediu ${l.from}–${l.to} ${l.status}`); save(); toast(l.status === 'aprobata' ? 'Aprobată — zilele sunt în calendar' : 'Marcată respinsă'); nav.refresh(0, true);
};

/* ═════════════ RECUPERĂRI ═════════════ */
export function viewRecov() {
  const rb = recoveryBalance(todayKey());
  return `${pageHead('Recuperări', 'Timp liber pentru weekend, sărbători și ore suplimentare')}
    <section class="money-card rec"><div class="mc-anim"></div><span class="mc-l">Ore de recuperat</span><b class="mc-v"><span data-count="${rb.owed}" data-fmt="h">0</span> <small>h</small></b>
      <div class="mc-split"><div><span>Câștigate</span><b>${fmtH(rb.earned)} h</b></div><div><span>Recuperate</span><b>${fmtH(rb.recovered)} h</b></div><div><span>Expiră în 14 zile</span><b>${fmtH(rb.expiring.reduce((a, x) => a + x.hours, 0))} h</b></div></div></section>
    <div class="note-box">${ic('info')} <span>În 2026, munca în weekend, sărbători și peste program se compensează cu timp liber în <b>90 de zile</b> (Legea 141/2025, art. XVIII). O zi de recuperare = ${normHoursPerDay()} h (după programul din profil).</span></div>
    ${rb.expired.length ? `<div class="note-box warn">${ic('alert')} ${fmtH(rb.expired.reduce((a, x) => a + x.hours, 0))} h au depășit 90 de zile fără compensare. Cere plata la compartimentul financiar (cu aprobarea ordonatorului ierarhic superior).</div>` : ''}
    <section class="card"><div class="card-head"><h2>De compensat</h2></div>${rb.open.length ? rb.open.slice(0, 40).map((x, i) => `<div class="il-row" style="--i:${i}"><span>${dShort(x.key)} · termen ${dShort(x.due)}</span><b>${fmtH(x.hours)} h</b></div>`).join('') : '<div class="empty-line">Nimic de recuperat. 👌</div>'}</section>
    <section class="card"><div class="card-head"><h2>Recuperate</h2></div>${S.recov.length ? S.recov.map(r => `<div class="il-row"><span>${dShort(r.date)}${r.note ? ` · ${esc(r.note)}` : ''}</span><b>${fmtH(r.hours)} h <button class="tk-del" data-act="rec-del" data-id="${r.id}" aria-label="Șterge">${ic('x')}</button></b></div>`).join('') : '<div class="empty-line">Marchează zilele de recuperare în calendar (tipul „Recuperare”) sau adaugă ore aici.</div>'}</section>
    <button class="btn primary wide" data-act="add-rec">${ic('plus')} Adaugă ore recuperate</button>`;
}
actions['add-rec'] = () => formSheet('Ore recuperate', [{ f: 'date', l: 'Ziua', type: 'date', req: true, val: todayKey() }, { f: 'hours', l: 'Ore', type: 'number', req: true, val: 4, min: 0.5, max: 24, step: 0.5 }, { f: 'note', l: 'Mențiuni (opțional)' }], {}, v => { S.recov.unshift({ id: newId(), date: v.date, hours: +v.hours, note: v.note }); audit(`Recuperare ${v.date}: ${v.hours} h`); save(); nav.refresh(0, true); return 'Ore recuperate salvate'; });
actions['rec-del'] = el => { S.recov = S.recov.filter(r => r.id !== el.dataset.id); save(); nav.refresh(0, true); };

/* ═════════════ PROFIL ═════════════ */
export const PROFILE_SECTIONS = {
  personale: { title: 'Date personale', icon: 'user', fields: [
    { f: 'prenume', l: 'Prenume', req: true }, { f: 'nume', l: 'Nume', req: true }, { f: 'email', l: 'E-mail', type: 'email', check: v => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Adresa de e-mail nu pare corectă.' : '') },
    { f: 'telefon', l: 'Telefon (opțional)', type: 'tel', check: v => (v && !/^[+\d][\d\s-]{8,}$/.test(v) ? 'Numărul de telefon nu pare corect.' : '') }] },
  profesionale: { title: 'Date profesionale', icon: 'briefcase', fields: [
    { f: 'institutie', l: 'Instituție' }, { f: 'inspectorat', l: 'Inspectorat', ph: 'ex: IPJ Brașov' }, { f: 'judet', l: 'Județ' }, { f: 'structura', l: 'Structură', ph: 'ex: Ordine publică' }, { f: 'subunitate', l: 'Subunitate' },
    { f: 'functie', l: 'Funcție', ph: 'ex: Agent de poliție' }, { f: 'grad', l: 'Grad profesional', ph: 'ex: Agent' }, { f: 'gradatie', l: 'Gradație', ph: 'ex: 3' }, { f: 'vechime', l: 'Vechime (ani)', type: 'number', min: 0, max: 60 }, { f: 'dataIncadrarii', l: 'Data încadrării', type: 'date' }] },
  salariu: { title: 'Date salariale', icon: 'wallet', fields: [
    { f: 'salFunctie', l: 'Salariu de funcție (lei)', type: 'number', min: 0, step: 1 }, { f: 'majorareOUG', l: 'Majorare cf. art. VIII OUG 26/2024 (lei)', type: 'number', min: 0, step: 1 },
    { f: 'salGrad', l: 'Salariu de grad (lei)', type: 'number', min: 0, step: 1 }, { f: 'salGradatie', l: 'Gradație separată (lei, dacă apare pe fluturaș)', type: 'number', min: 0, step: 1 },
    { f: 'majorareLunara', l: 'Majorare salariu lunar (lei)', type: 'number', min: 0, step: 1 }, { f: 'deducere', l: 'Deducere personală (lei)', type: 'number', min: 0, step: 1 },
    { f: 'retineri', l: 'Alte rețineri lunare (lei)', type: 'number', min: 0, step: 1 }, { f: 'hrana', l: 'Norme de hrană (lei)', type: 'number', min: 0, step: 1 }, { f: 'echipare', l: 'Norma de echipare (lei)', type: 'number', min: 0, step: 1 }],
    note: 'Cel mai simplu: scanează fluturașul din pagina Salariu și se completează singur. Sporurile fixe (condiții grele etc.) le găsești la „Sporuri și alte drepturi”. Datele rămân doar pe telefon (criptate dacă pui PIN).' },
  program: { title: 'Programul de lucru', icon: 'clock', fields: [{ f: 'program', l: 'Program', type: 'select', opts: [['8', 'Program de 8 ore'], ['12', 'Program de 12 ore'], ['24', 'Program de 24 de ore'], ['12/24', 'Ture 12/24'], ['12/48', 'Ture 12/48'], ['24/72', 'Ture 24/72'], ['custom', 'Program personalizat']] }] },
};
export function viewProfile() {
  const P = S.profile;
  const row = (sec, value) => `<button class="menu-row" data-act="edit-profile" data-sec="${sec}"><span class="mr-ic">${ic(PROFILE_SECTIONS[sec].icon)}</span><span class="mr-t"><b>${PROFILE_SECTIONS[sec].title}</b><small>${esc(value)}</small></span>${ic('right')}</button>`;
  return `<section class="profile-hero"><label class="ph-av">${avatar(92)}<span class="ph-cam">${ic('camera')}</span><input type="file" accept="image/*" id="avatar-in" hidden></label>
      <h1>${esc(fullName() || 'Profilul tău')}</h1><p>${esc([P.functie, P.inspectorat].filter(Boolean).join(' · ') || 'Completează datele de mai jos')}</p></section>
    <section class="card menu">${row('personale', [P.email, P.telefon].filter(Boolean).join(' · ') || 'Nume, e-mail, telefon')}${row('profesionale', [P.grad, P.structura, P.subunitate].filter(Boolean).join(' · ') || 'Instituție, funcție, grad')}${row('salariu', P.salFunctie ? 'Completate' : 'Necompletate')}${row('program', PROFILE_SECTIONS.program.fields[0].opts.find(o => o[0] === P.program)?.[1] || '')}
      <button class="menu-row" data-act="edit-sporuri"><span class="mr-ic">${ic('calc')}</span><span class="mr-t"><b>Sporuri și alte drepturi</b><small>${(P.sporuri || []).length ? `${P.sporuri.length} introduse` : 'Din fluturaș, ca sume'}</small></span>${ic('right')}</button></section>
    <section class="card menu">
      <button class="menu-row" data-go="setari"><span class="mr-ic">${ic('gear')}</span><span class="mr-t"><b>Setări aplicație</b><small>Temă, PIN, backup, tipuri de tură</small></span>${ic('right')}</button>
      <button class="menu-row" data-go="notificari"><span class="mr-ic">${ic('bell')}</span><span class="mr-t"><b>Notificări</b><small>${unread() ? `${unread()} necitite` : 'La zi'}</small></span>${ic('right')}</button>
      <button class="menu-row" data-go="merite"><span class="mr-ic">${ic('trophy')}</span><span class="mr-t"><b>Activități de merit</b><small>Ce ai realizat în ture</small></span>${ic('right')}</button>
      <button class="menu-row" data-go="notite"><span class="mr-ic">${ic('note')}</span><span class="mr-t"><b>Notițe</b><small>Jurnalul zilelor</small></span>${ic('right')}</button>
      <button class="menu-row" data-go="import"><span class="mr-ic">${ic('camera')}</span><span class="mr-t"><b>Încarcă planificarea</b><small>Poză, Excel, text sau rotație</small></span>${ic('right')}</button>
      <button class="menu-row" data-act="about"><span class="mr-ic">${ic('info')}</span><span class="mr-t"><b>Despre WorkShift</b><small>Produs independent · v3</small></span>${ic('right')}</button>
    </section>
    ${S.settings.pin ? `<button class="btn ghost wide" data-act="lock-now">${ic('lock')} Blochează acum</button>` : ''}`;
}
actions['edit-profile'] = el => {
  const sec = PROFILE_SECTIONS[el.dataset.sec];
  formSheet(sec.title, sec.fields.map(f => ({ ...f, val: S.profile[f.f] })), { note: sec.note }, v => { Object.assign(S.profile, v); audit(`Profil actualizat: ${sec.title}`); save(); nav.refresh(0, true); return 'Profil salvat'; });
};
actions['edit-sporuri'] = () => {
  const list = (S.profile.sporuri || []).map(s => ({ ...s }));
  const render = () => `<div class="sheet-head"><div><h3>Sporuri și alte drepturi</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><p class="muted small">Scrie sumele lunare din fluturaș (ex: spor condiții de muncă, risc și suprasolicitare neuropsihică). Aplicația nu inventează procente — le folosește exact cum le scrii.</p>
      ${list.map((s, i) => `<div class="f2 sp-row"><input class="field" data-i="${i}" data-k="name" value="${esc(s.name)}" placeholder="Denumire" aria-label="Denumire"><input class="field" data-i="${i}" data-k="amount" value="${esc(s.amount)}" type="number" min="0" inputmode="decimal" placeholder="lei" aria-label="Sumă"><button class="icon-btn" data-sp-del="${i}" aria-label="Șterge">${ic('trash')}</button></div>`).join('')}
      <button class="btn ghost wide" data-sp-add>${ic('plus')} Adaugă spor</button><button class="btn primary wide" data-sp-save data-busy="Salvez">${ic('check')} Salvează</button></div>`;
  openSheet(render, sheet => {
    sheet.addEventListener('input', e => { const i = e.target.dataset.i; if (i != null) list[+i][e.target.dataset.k] = e.target.value; });
    sheet.addEventListener('click', e => {
      if (e.target.closest('[data-sp-add]')) { list.push({ name: '', amount: '' }); repaint(); return; }
      const d = e.target.closest('[data-sp-del]'); if (d) { list.splice(+d.dataset.spDel, 1); repaint(); return; }
      const s = e.target.closest('[data-sp-save]'); if (s) busy(s, async () => { S.profile.sporuri = list.filter(x => x.name || x.amount); audit('Sporuri actualizate'); save(); }).then(() => setTimeout(() => { closeSheet(); toast('Sporuri salvate'); nav.refresh(0, true); }, 400));
    });
  });
};
actions['lock-now'] = () => { import('../store.js').then(m => { m.lockNow(); location.reload(); }); };
actions.about = () => openSheet(() => `<div class="sheet-head"><div><h3>Despre WorkShift</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="sheet-body about">${mark('m-about')}<p><b>WorkShift</b> — Turele tale, mereu sub control!</p><p class="muted">Produs independent, fără legătură oficială cu MAI sau Poliția Română și fără însemne instituționale. Datele stau doar pe telefonul tău; nu păstrează informații operative, cazuri, dosare sau trasee.</p><p class="muted small">Calculul salarial e o estimare pe baza Legii-cadru nr. 153/2017 și a Legii nr. 141/2025; fluturașul oficial este cel valabil.</p></div>`);
document.addEventListener('change', e => {
  if (e.target.id !== 'avatar-in' || !e.target.files[0]) return;
  const f = e.target.files[0]; e.target.value = ''; const img = new Image(); img.onload = () => cropPhoto(img); img.src = URL.createObjectURL(f);
});

/* ── generic validated form in a sheet ── */
export function formSheet(title, fields, opt, onSave) {
  const vals = Object.fromEntries(fields.map(f => [f.f, f.val ?? (f.type === 'select' ? f.opts[0][0] : '')]));
  const errs = {};
  const input = f => {
    const v = vals[f.f] ?? '';
    if (f.type === 'select') return `<select class="field" data-f="${f.f}" id="ff-${f.f}">${f.opts.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<input class="field" data-f="${f.f}" id="ff-${f.f}" type="${f.type || 'text'}" value="${esc(v)}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.type === 'number' ? 'inputmode="decimal"' : ''} ${f.list ? `list="dl-${f.f}"` : ''} autocomplete="off">${f.list ? `<datalist id="dl-${f.f}">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
  };
  const render = () => `<div class="sheet-head"><div><h3>${esc(title)}</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body form">${opt.note ? `<p class="muted small">${esc(opt.note)}</p>` : ''}
      ${fields.map(f => `<label class="field-l ${errs[f.f] ? 'has-err' : ''}" for="ff-${f.f}"><span>${esc(f.l)}${f.req ? ' *' : ''}</span>${input(f)}<em class="ferr">${esc(errs[f.f] || '')}</em></label>`).join('')}
      <div class="form-err ${errs._ ? 'show' : ''}" role="alert">${esc(errs._ || '')}</div>
      <button class="btn primary wide" data-fsave data-busy="Salvez">${ic('check')} Salvează</button></div>`;
  const validate = () => {
    for (const k of Object.keys(errs)) delete errs[k];
    for (const f of fields) {
      const v = String(vals[f.f] ?? '').trim();
      if (f.req && !v) errs[f.f] = 'Câmp obligatoriu.';
      else if (f.type === 'number' && v && (isNaN(+v) || (f.min != null && +v < f.min) || (f.max != null && +v > f.max))) errs[f.f] = `Introdu un număr${f.min != null ? ` ≥ ${f.min}` : ''}${f.max != null ? ` și ≤ ${f.max}` : ''}.`;
      else if (f.check) { const m = f.check(v); if (m) errs[f.f] = m; }
    }
    if (!Object.keys(errs).length && opt.check) { const m = opt.check(vals); if (m) errs._ = m; }
    return !Object.keys(errs).length;
  };
  openSheet(render, sheet => {
    sheet.addEventListener('input', e => { const f = e.target.dataset.f; if (f) { vals[f] = e.target.value; if (errs[f]) { delete errs[f]; e.target.closest('.field-l').classList.remove('has-err'); } } });
    sheet.addEventListener('change', e => { const f = e.target.dataset.f; if (f) vals[f] = e.target.value; });
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-fsave]'); if (!b) return;
      if (!validate()) { repaint(); haptic(20); $('.has-err input, .has-err select', sheet)?.focus(); return; }
      let msg = ''; busy(b, async () => { msg = onSave(Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]))); }).then(() => setTimeout(() => { closeSheet(); toast(msg || 'Salvat'); }, 420));
    });
  });
}

/* ═════════════ SETĂRI ═════════════ */
export function viewSettings() {
  const s = S.settings;
  const themeBtn = (v, l, i) => `<button class="${s.theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${ic(i)} ${l}</button>`;
  return `${pageHead('Setări')}
    <section class="card"><div class="card-head"><h2>Aspect</h2></div><div class="seg">${themeBtn('auto', 'Auto', 'grid')}${themeBtn('light', 'Luminos', 'sun')}${themeBtn('dark', 'Întunecat', 'moon')}<i class="seg-ind" style="--n:3;--x:${['auto', 'light', 'dark'].indexOf(s.theme)}"></i></div>
      <label class="switch-row"><span><b>Numărătoare inversă</b><small>Timpul până la tura următoare, pe ecranul principal.</small></span><input type="checkbox" data-act="set-toggle" data-k="countdown" ${s.countdown ? 'checked' : ''}><i></i></label>
      <label class="switch-row"><span><b>Notificări pe telefon</b><small>Cât timp aplicația e deschisă (fără server nu pot trimite notificări cu aplicația închisă).</small></span><input type="checkbox" data-act="set-notif" ${s.notif && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''}><i></i></label></section>
    <section class="card"><div class="card-head"><h2>Securitate</h2></div>
      <label class="switch-row"><span><b>Blocare cu PIN și criptare</b><small>${s.pin ? 'Activă — datele sunt criptate AES-256 pe telefon.' : 'PIN din 4 cifre; datele se criptează cu el. Fără PIN nu mai pot fi citite — fă un backup.'}</small></span><input type="checkbox" data-act="set-pin" ${s.pin ? 'checked' : ''}><i></i></label>
      <button class="menu-row" data-act="audit"><span class="mr-ic">${ic('history')}</span><span class="mr-t"><b>Jurnal de audit</b><small>${S.audit.length} acțiuni înregistrate</small></span>${ic('right')}</button>
      <button class="menu-row" data-act="privacy"><span class="mr-ic">${ic('shield')}</span><span class="mr-t"><b>Confidențialitate (GDPR)</b><small>Ce date păstrez și cum le ștergi</small></span>${ic('right')}</button></section>
    <section class="card"><div class="card-head"><h2>Personaje din calendar</h2></div>
      <label class="switch-row"><span><b>Personaje în calendar</b><small>Când atingi o zi de tură, intri tu din stânga cu o replică despre tură; la concediu medical și la forțări vin colegii.</small></span><input type="checkbox" data-act="set-toggle" data-k="cameos" ${s.cameos !== false ? 'checked' : ''}><i></i></label>
      <label class="fld"><span>Cine apare la concediu medical</span><input class="field" data-set="cameoCM" value="${esc(s.cameoCM || '')}" placeholder="ex. Șeful de tură" maxlength="50"></label>
      <label class="fld"><span>Cine apare la forțări</span><input class="field" data-set="cameoForce" value="${esc(s.cameoForce || '')}" placeholder="ex. Cel care face planificarea" maxlength="50"></label>
      <label class="fld"><span>Scena de la Petrom (pensia)</span><input class="field" data-cast="pension" value="${esc(s.cast?.pension || '')}" placeholder="Agent-șef principal" maxlength="50"></label>
      <label class="fld"><span>Scena cu mașina care se învârte</span><input class="field" data-cast="spin" value="${esc(s.cast?.spin || '')}" placeholder="Agentul de la volan" maxlength="50"></label>
      <label class="fld"><span>Scena cu doctorița</span><input class="field" data-cast="doctor" value="${esc(s.cast?.doctor || '')}" placeholder="Agentul de serviciu" maxlength="50"></label>
      <label class="fld"><span>Scena cu 112: fiul</span><input class="field" data-cast="son" value="${esc(s.cast?.son || '')}" placeholder="Fiul, 34 de ani" maxlength="50"></label>
      <label class="fld"><span>Scena cu 112: mama</span><input class="field" data-cast="mum" value="${esc(s.cast?.mum || '')}" placeholder="Mama" maxlength="50"></label>
      <label class="fld"><span>Mascatul care-l amendează pe Amadeus</span><input class="field" data-cast="swat" value="${esc(s.cast?.swat || '')}" placeholder="Agent ${esc(S.profile.nume || '')}" maxlength="50"></label>
      <p class="muted small">Numele le scrii tu și rămân doar pe telefonul tău. Apar deasupra personajelor din calendar și din scenele de la deschidere.</p></section>
    <section class="card"><div class="card-head"><h2>Tipuri de tură</h2></div>${typeEditor()}<button class="btn ghost wide" data-act="t-add">${ic('plus')} Tip nou</button></section>
    <section class="card"><div class="card-head"><h2>Date</h2></div>
      <div class="btn-row"><button class="btn ghost" data-act="bk-out">${ic('down')} Backup</button><label class="btn ghost">${ic('up')} Restaurează<input type="file" accept=".json,application/json" id="bk-in" hidden></label></div>
      <button class="btn ghost wide" data-act="ics-all">${ic('cal')} Pune turele în calendarul telefonului (.ics)</button>
      <button class="btn danger-ghost wide" data-act="wipe">${ic('trash')} Șterge toate datele</button></section>`;
}
function typeEditor() {
  return `<div class="types">${S.types.map(t => `<div class="type-ed" data-tid="${t.id}" style="--c:${t.color}">
    <button class="swatch" data-act="t-color" aria-label="Schimbă culoarea"></button>
    <div class="te-fields"><div class="te-row"><input class="field te-code" data-tf="code" value="${esc(t.code)}" maxlength="6" aria-label="Cod"><input class="field" data-tf="name" value="${esc(t.name)}" maxlength="40" aria-label="Nume"></div>
    <div class="te-row"><input class="field" type="time" data-tf="start" value="${t.start}" aria-label="Început"><span class="muted">–</span><input class="field" type="time" data-tf="end" value="${t.end}" aria-label="Sfârșit"><label class="tg"><input type="checkbox" data-tf="work" ${t.work ? 'checked' : ''}><span>Serviciu</span></label></div></div>
    <button class="icon-btn subtle" data-act="t-del" aria-label="Șterge tipul">${ic('trash')}</button></div>`).join('')}</div>`;
}
document.addEventListener('input', e => { const k = e.target.dataset.set; if (k) { S.settings[k] = e.target.value; save(); } });
document.addEventListener('input', e => { const k = e.target.dataset.cast; if (k) { (S.settings.cast ||= {})[k] = e.target.value; save(); } });
document.addEventListener('input', e => {
  const f = e.target.dataset.tf; if (!f) return;
  const t = typeById(e.target.closest('[data-tid]').dataset.tid); if (!t) return;
  t[f] = f === 'work' ? e.target.checked : e.target.value; save();
});
actions['t-color'] = el => { const t = typeById(el.closest('[data-tid]').dataset.tid); const i = PALETTE.indexOf(t.color); t.color = PALETTE[(i + 1) % PALETTE.length]; save(); el.closest('.type-ed').style.setProperty('--c', t.color); };
actions['t-add'] = () => { S.types.push({ id: 'T' + newId(), name: 'Tură nouă', code: 'T', start: '', end: '', color: nextColor(), work: true }); save(); nav.refresh(0, true); };
actions['t-del'] = el => { const t = typeById(el.closest('[data-tid]').dataset.tid); const used = Object.values(S.shifts).filter(v => v === t.id).length;
  const doIt = () => { S.types = S.types.filter(x => x.id !== t.id); for (const [k, v] of Object.entries(S.shifts)) if (v === t.id) delete S.shifts[k]; audit(`Tip șters: ${t.name}`); save(); nav.refresh(0, true); };
  used ? confirmSheet('Ștergi tipul?', `„${t.name}” apare în ${used} zile. Zilele acelea rămân goale.`, 'Șterge', doIt) : doIt(); };
actions['set-toggle'] = el => { S.settings[el.dataset.k] = el.checked; save(); toast('Salvat'); };
actions['set-notif'] = async el => {
  if (!el.checked) { S.settings.notif = false; save(); return; }
  if (!('Notification' in window)) { el.checked = false; toast('Telefonul nu permite notificări web aici', 'err'); return; }
  const p = await Notification.requestPermission(); S.settings.notif = p === 'granted'; el.checked = S.settings.notif; save();
  toast(S.settings.notif ? 'Notificări activate' : 'Permisiune refuzată', S.settings.notif ? 'ok' : 'err');
};
actions['set-pin'] = el => {
  if (!el.checked) { confirmSheet('Scoți PIN-ul?', 'Datele vor fi salvate necriptate pe telefon.', 'Scoate PIN-ul', async () => { await removePin(); audit('PIN dezactivat'); save(); toast('PIN dezactivat'); nav.refresh(0, true); }); el.checked = true; return; }
  el.checked = false;
  pinPad('Alege un PIN din 4 cifre', async pin1 => {
    pinPad('Repetă PIN-ul', async pin2 => {
      if (pin1 !== pin2) { toast('PIN-urile nu se potrivesc', 'err'); return false; }
      await setPin(pin1); audit('PIN activat — date criptate'); save(); toast('PIN activat. Datele sunt criptate.'); nav.refresh(0, true); return true;
    });
    return 'keep';
  });
};
actions.theme = el => setTheme(el.dataset.v, el);
actions['bk-out'] = () => { download(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), `workshift-backup-${todayKey()}.json`); audit('Backup exportat'); save(); toast('Backup descărcat'); };
document.addEventListener('change', e => {
  if (e.target.id !== 'bk-in' || !e.target.files[0]) return;
  e.target.files[0].text().then(t => { replaceState(JSON.parse(t)); audit('Backup restaurat'); save(); toast('Backup restaurat'); nav.refresh(0, true); }).catch(err => toast(err.message || 'Backup invalid', 'err'));
});
actions['ics-all'] = () => { const keys = [...new Set([...Object.keys(S.shifts), ...Object.keys(S.tasks)])].sort(); if (!keys.length) { toast('Nu ai ture de exportat', 'err'); return; } download(new Blob([buildICS(S, keys)], { type: 'text/calendar' }), 'workshift.ics'); };
actions.wipe = () => confirmSheet('Ștergi toate datele?', 'Planificarea, profilul, notițele și setările dispar de pe telefon. Nu se poate anula — fă înainte un backup.', 'Șterge tot', () => { wipeAll(); location.reload(); });
actions.audit = () => openSheet(() => `<div class="sheet-head"><div><h3>Jurnal de audit</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="sheet-body">${S.audit.length ? S.audit.slice(0, 200).map(a => `<div class="il-row"><span>${esc(a.what)}</span><b class="muted small">${new Date(a.t).toLocaleString('ro-RO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b></div>`).join('') : '<div class="empty-line">Nimic încă.</div>'}</div>`);
actions.privacy = () => openSheet(() => `<div class="sheet-head"><div><h3>Confidențialitate</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
  <div class="sheet-body legal-text"><p><b>Ce păstrez:</b> profilul tău (nume, contact, date profesionale și salariale), turele, orele, task-urile, notițele, cererile de concediu și schimburile.</p>
  <p><b>Unde:</b> în memoria telefonului. Doar dacă intri într-o echipă (Colegi online / Patrula) ajung pe server: numele, gradul, poza, telefonul, planificarea echipei, cererile de schimb, alarmele și locația ta, numai când o partajezi tu (ultima poziție, expiră) sau când trimiți o alarmă. Cu PIN activ, totul e criptat AES-256-GCM cu o cheie derivată din PIN.</p>
  <p><b>Ce nu păstrez:</b> CNP, informații operative, cazuri, dosare, trasee de patrulare sau informații clasificate. Nu le scrie în notițe.</p>
  <p><b>Drepturile tale (GDPR):</b> exporți oricând toate datele (Backup) și le ștergi definitiv (Șterge toate datele).</p>
  <p><b>Atenție:</b> pozele planificării se procesează pe telefon. Pentru citire se descarcă o singură dată modelul de limbă română al cititorului (Tesseract), fără să trimit poza.</p></div>`);

export function setTheme(v, origin) {
  S.settings.theme = v; save();
  const apply = () => { applyTheme(); document.querySelectorAll('[data-act="theme"]').forEach(b => b.classList.toggle('on', b.dataset.v === v)); const ind = $('.seg-ind', origin?.closest('.seg')); if (ind) ind.style.setProperty('--x', ['auto', 'light', 'dark'].indexOf(v)); };
  if (document.startViewTransition && !reduced() && origin) {
    const r = origin.getBoundingClientRect(); document.documentElement.style.setProperty('--vt-x', `${r.left + r.width / 2}px`); document.documentElement.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
    document.startViewTransition(apply);
  } else { document.documentElement.classList.add('theme-anim'); apply(); setTimeout(() => document.documentElement.classList.remove('theme-anim'), 500); }
}
export function applyTheme() {
  const v = S.settings.theme; const dark = v === 'dark' || (v === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#071A35');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.settings.theme === 'auto') applyTheme(); });

/* ═════════════ NOTIFICĂRI ═════════════ */
export function viewNotifs() {
  refreshNotifs();
  const icons = { shift: 'cal', force: 'alert', rec: 'recover', swap: 'swap' };
  const html = S.notifs.length ? `<div class="list">${S.notifs.map((n, i) => `<button class="notif ${n.read ? '' : 'unread'}" data-act="notif-open" data-id="${n.id}" style="--i:${i}"><span class="n-ic ${n.kind}">${ic(icons[n.kind] || 'bell')}</span><span class="n-m"><b>${esc(n.title)}</b><span>${esc(n.body)}</span><small>${new Date(n.c).toLocaleString('ro-RO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span>${n.read ? '' : '<i class="n-dot"></i>'}</button>`).join('')}</div>`
    : empty('bell', 'Nicio notificare', 'Îți spun aici despre tura următoare, forțări, ore de recuperat și schimburi.');
  return `${pageHead('Notificări', '', S.notifs.some(n => !n.read) ? '<button class="link" data-act="notif-all">Marchează citite</button>' : '')}${html}`;
}
actions['notif-open'] = el => { const n = S.notifs.find(x => x.id === el.dataset.id); if (!n) return; n.read = true; save(); if (n.go) nav.go(n.go); else nav.refresh(0, true); };
actions['notif-all'] = () => { S.notifs.forEach(n => { n.read = true; }); save(); nav.refresh(0, true); };

/* ═════════════ NOTIȚE ═════════════ */
export function viewNotes() {
  const k = ui.noteDay || todayKey(); const t = typeById(S.shifts[k]);
  const q = (ui.noteQ || '').toLowerCase();
  const days = Object.keys(S.notes).filter(x => S.notes[x]?.length).sort().reverse();
  const list = days.map(d => { const ns = S.notes[d].filter(n => !q || n.text.toLowerCase().includes(q)); if (!ns.length) return ''; const tt = typeById(S.shifts[d]);
    return `<section class="nday" style="--c:${tt ? tt.color : '#94A3B8'}"><button class="nday-head" data-go="tura/${d}"><b>${esc(cap(longDate(d)))}</b>${tt ? `<span class="tchip sm" style="--c:${tt.color}">${esc(tt.code)}</span>` : ''}${ic('right')}</button>${ns.map(n => noteCard(d, n)).join('')}</section>`; }).join('');
  return `${pageHead('Notițe', 'Jurnalul zilelor de serviciu')}
    <section class="card compose"><label class="cp-date">${ic('cal')}<b>${esc(cap(longDate(k)))}</b><input type="date" id="note-date" value="${k}" aria-label="Ziua notiței"></label>${t ? `<span class="tchip" style="--c:${t.color}">${esc(t.code)}</span>` : ''}
      <form class="note-add big" data-k="${k}"><textarea class="field note" name="text" rows="4" placeholder="Ce vrei să ții minte despre ziua asta? (fără informații operative)" maxlength="2000" aria-label="Notiță"></textarea><button class="btn primary wide">${ic('check')} Salvează notița</button></form></section>
    ${days.length ? `<div class="search">${ic('search')}<input id="note-search" value="${esc(ui.noteQ || '')}" placeholder="Caută în notițe…" autocomplete="off" aria-label="Caută"></div>` : ''}
    <div id="notes-list">${list || (days.length ? '<div class="empty-line">Nicio notiță găsită.</div>' : empty('note', 'Nicio notiță încă', 'Scrie prima notiță mai sus.'))}</div>`;
}
document.addEventListener('change', e => { if (e.target.id === 'note-date' && e.target.value) { ui.noteDay = e.target.value; nav.refresh(0, true); } });
document.addEventListener('input', e => { if (e.target.id === 'note-search') { ui.noteQ = e.target.value; const pos = e.target.selectionStart; nav.refresh(0, true); const i = $('#note-search'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });

/* ═════════════ PIN PAD ═════════════ */
export function pinPad(title, onDone, { overlay = false, sub = '' } = {}) {
  let pin = '';
  const html = () => `<div class="pin"><div class="pin-mark">${mark('m-pin')}</div><h3>${esc(title)}</h3>${sub ? `<p class="muted small">${esc(sub)}</p>` : ''}
    <div class="pin-dots">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(n => (n === '' ? '<span></span>' : `<button data-pin="${n}" aria-label="${n === '⌫' ? 'Șterge' : n}">${n}</button>`)).join('')}</div></div>`;
  const host = overlay ? (() => { const d = document.createElement('div'); d.id = 'lock'; d.innerHTML = html(); document.body.appendChild(d); return d; })() : openSheet(html, null, { cls: 'pin-sheet' });
  const paint = () => { $('.pin-dots', host).innerHTML = [0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join(''); };
  host.addEventListener('click', async e => {
    const b = e.target.closest('[data-pin]'); if (!b || host.classList.contains('checking')) return;
    haptic(6);
    if (b.dataset.pin === '⌫') pin = pin.slice(0, -1); else if (pin.length < 4) pin += b.dataset.pin;
    paint();
    if (pin.length === 4) {
      host.classList.add('checking');
      const ok = await onDone(pin);
      host.classList.remove('checking');
      if (ok === false) { $('.pin-dots', host).classList.add('shake'); haptic(40); setTimeout(() => { pin = ''; paint(); $('.pin-dots', host)?.classList.remove('shake'); }, 450); }
      else if (overlay) { host.classList.add('out'); setTimeout(() => host.remove(), 500); }
      else if (ok !== 'keep') closeSheet(true);
    }
  });
  return host;
}
export function lockScreen() {
  return new Promise(res => { pinPad('Introdu PIN-ul', async pin => { const ok = await unlock(pin); if (ok) res(); return ok; }, { overlay: true, sub: 'Datele tale sunt criptate pe acest telefon.' }); });
}

/* ═════════════ ONBOARDING + ÎNREGISTRARE ═════════════ */
const SLIDES = [
  { t: 'Organizează-ți turele', p: 'Fă o poză planificării: îți găsesc rândul, fac calendarul și îi trec pe colegii din aceeași tură.', ill: 'cal' },
  { t: 'Monitorizează orele lucrate', p: 'Ore de zi, de noapte, weekend, sărbători și suplimentare — calculate automat, cu forțările semnalate.', ill: 'clock' },
  { t: 'Calculează drepturile salariale', p: 'Estimare transparentă, cu sursa legală a fiecărei componente. Fără procente inventate.', ill: 'wallet' },
  { t: 'Ai totul într-un singur loc', p: 'Concedii, recuperări, schimburi de tură și rapoarte. Datele rămân doar pe telefonul tău.', ill: 'grid' },
];
function illustration(kind) {
  if (kind === 'cal') return `<div class="ill ill-cal">${Array.from({ length: 21 }, (_, i) => `<i style="--i:${i};--c:${['#70A9FF', '#1264E8', '#6366F1', '#94A3B8', '#94A3B8'][i % 5]}"></i>`).join('')}</div>`;
  if (kind === 'clock') return `<div class="ill ill-clock"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" class="ic-bg"/><circle cx="60" cy="60" r="48" class="ic-fg" pathLength="1"/></svg><div class="ill-bars">${[40, 70, 55, 90, 65, 30, 50].map((h, i) => `<i style="--h:${h}%;--i:${i}"></i>`).join('')}</div></div>`;
  if (kind === 'wallet') return `<div class="ill ill-money"><div class="im-card"><span>Total estimat</span><b>6.250 <small>lei</small></b><div class="im-rows"><i style="--w:80%"></i><i style="--w:55%"></i><i style="--w:35%"></i></div></div><span class="im-note">exemplu ilustrativ</span></div>`;
  return `<div class="ill ill-grid">${['cal', 'clock', 'wallet', 'users', 'palm', 'chart'].map((x, i) => `<span style="--i:${i}">${ic(x)}</span>`).join('')}</div>`;
}
export function onboarding() {
  return new Promise(res => {
    let i = 0; const el = document.createElement('div'); el.id = 'onb';
    const paint = dir => {
      el.innerHTML = `<button class="onb-skip" data-onb="skip">Sari peste</button>
        <div class="onb-slide ${dir > 0 ? 'from-r' : dir < 0 ? 'from-l' : ''}">${illustration(SLIDES[i].ill)}<h2>${SLIDES[i].t}</h2><p>${SLIDES[i].p}</p></div>
        <div class="onb-foot"><div class="onb-dots">${SLIDES.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
        <button class="btn primary wide onb-next" data-onb="next">${i === SLIDES.length - 1 ? 'Creează profilul' : 'Continuă'} ${ic('right')}</button></div>`;
    };
    paint(0); document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    const go = d => { const n = i + d; if (n < 0) return; if (n >= SLIDES.length) { finish(); return; } i = n; paint(d); haptic(5); };
    const finish = () => { el.classList.add('out'); setTimeout(() => el.remove(), 450); res(); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-onb]'); if (!b) return; if (b.dataset.onb === 'skip') finish(); else go(1); });
    let x0 = null; el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); });
  });
}
export function register() {
  return new Promise(res => {
    const steps = ['personale', 'profesionale', 'salariu', 'program']; let s = 0; const vals = { ...S.profile }; const errs = {};
    const el = document.createElement('div'); el.id = 'reg';
    const paint = dir => { const sec = PROFILE_SECTIONS[steps[s]];
      el.innerHTML = `<div class="reg-top"><button class="icon-btn" data-reg="back" aria-label="Înapoi" ${s === 0 ? 'style="visibility:hidden"' : ''}>${ic('left')}</button><div class="reg-prog"><i style="--p:${(s + 1) / steps.length}"></i></div><span class="muted small">${s + 1}/${steps.length}</span></div>
        <div class="reg-body ${dir > 0 ? 'from-r' : dir < 0 ? 'from-l' : ''}"><span class="reg-ic">${ic(sec.icon)}</span><h2>${sec.title}</h2>${sec.note ? `<p class="muted small">${sec.note}</p>` : s === 2 ? '' : ''}
        ${s === 0 ? `<label class="reg-photo">${vals.foto ? `<img src="${vals.foto}" alt="">` : ic('camera')}<span>Fotografie (opțional)</span><input type="file" accept="image/*" id="reg-photo" hidden></label>` : ''}
        ${sec.fields.map(f => `<label class="field-l ${errs[f.f] ? 'has-err' : ''}"><span>${f.l}${f.req ? ' *' : ''}</span>${f.type === 'select' ? `<select class="field" data-f="${f.f}">${f.opts.map(([k, l]) => `<option value="${k}" ${vals[f.f] === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : `<input class="field" data-f="${f.f}" type="${f.type || 'text'}" value="${esc(vals[f.f] || '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.type === 'number' ? 'inputmode="decimal" min="0"' : ''} autocomplete="off">`}<em class="ferr">${esc(errs[f.f] || '')}</em></label>`).join('')}
        ${s === 2 ? '<p class="muted small">Poți sări peste acum și completa mai târziu din Profil.</p>' : ''}</div>
        <div class="reg-foot"><button class="btn primary wide" data-reg="next">${s === steps.length - 1 ? 'Gata, intră în aplicație' : 'Continuă'} ${ic('right')}</button></div>`; };
    paint(0); document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
    el.addEventListener('input', e => { const f = e.target.dataset.f; if (f) { vals[f] = e.target.value; delete errs[f]; e.target.closest('.field-l')?.classList.remove('has-err'); } });
    el.addEventListener('change', e => {
      const f = e.target.dataset.f; if (f) vals[f] = e.target.value;
      if (e.target.id === 'reg-photo' && e.target.files[0]) { const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const r = Math.max(256 / img.width, 256 / img.height); c.getContext('2d').drawImage(img, (256 - img.width * r) / 2, (256 - img.height * r) / 2, img.width * r, img.height * r); vals.foto = c.toDataURL('image/jpeg', 0.85); paint(0); }; img.src = URL.createObjectURL(e.target.files[0]); }
    });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-reg]'); if (!b) return;
      if (b.dataset.reg === 'back') { s--; paint(-1); return; }
      const sec = PROFILE_SECTIONS[steps[s]];
      for (const k of Object.keys(errs)) delete errs[k];
      for (const f of sec.fields) { const v = String(vals[f.f] || '').trim(); if (f.req && !v) errs[f.f] = 'Câmp obligatoriu.'; else if (f.check) { const m = f.check(v); if (m) errs[f.f] = m; } else if (f.type === 'number' && v && (isNaN(+v) || +v < 0)) errs[f.f] = 'Introdu un număr pozitiv.'; }
      if (Object.keys(errs).length) { paint(0); haptic(20); return; }
      if (s < steps.length - 1) { s++; paint(1); haptic(5); return; }
      Object.assign(S.profile, vals); S.settings.onboarded = true; audit('Profil creat'); save();
      el.classList.add('out'); setTimeout(() => el.remove(), 450); res();
    });
  });
}

/* 2026-12-02, the user: "la poza de profil adaugă redimensionare". The photo opens in a round frame: drag to move,
   pinch or the slider to zoom, then Salvează (256 px, what goes on the profile and to the team). */
function cropPhoto(img) {
  let z = 1, x = 0, y = 0; const V = 260; const base = Math.max(V / img.width, V / img.height);
  openSheet(() => `<div class="sheet-head"><div><h3>Potrivește poza</h3><p class="muted small">Trage ca s-o muți, ciupește sau folosește bara ca s-o mărești.</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><div class="crop" id="crop"><canvas id="crop-cv" width="${V * 2}" height="${V * 2}"></canvas><i class="crop-ring"></i></div>
      <input type="range" id="crop-z" min="1" max="4" step="0.01" value="1" aria-label="Mărire">
      <div class="btn-row"><button class="btn ghost" data-act="crop-rot">${ic('loop')} Rotește</button><button class="btn primary" data-act="crop-save">${ic('check')} Salvează</button></div></div>`);
  let rot = 0;
  const cv = document.getElementById('crop-cv'); const g = cv.getContext('2d');
  const size = () => { const r = rot % 2 ? [img.height, img.width] : [img.width, img.height]; const b = Math.max(V / r[0], V / r[1]); return { w: r[0] * b * z, h: r[1] * b * z }; };
  const clampXY = () => { const { w, h } = size(); x = Math.min((w - V) / 2, Math.max(-(w - V) / 2, x)); y = Math.min((h - V) / 2, Math.max(-(h - V) / 2, y)); };
  const draw = (ctx, S2, scale) => { ctx.save(); ctx.clearRect(0, 0, S2, S2); ctx.translate(S2 / 2 + x * scale, S2 / 2 + y * scale); ctx.rotate(rot * Math.PI / 2);
    const b = Math.max(V / (rot % 2 ? img.height : img.width), V / (rot % 2 ? img.width : img.height)) * z * scale; ctx.drawImage(img, -img.width * b / 2, -img.height * b / 2, img.width * b, img.height * b); ctx.restore(); };
  const paint = () => { clampXY(); draw(g, V * 2, 2); };
  paint();
  const zr = document.getElementById('crop-z'); zr.addEventListener('input', () => { z = +zr.value; paint(); });
  // drag + pinch
  const pts = new Map(); let last = null, pinch0 = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b2] = [...pts.values()]; pinch0 = { d: Math.hypot(a[0] - b2[0], a[1] - b2[1]), z }; } });
  cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch0) { const [a, b2] = [...pts.values()]; z = Math.min(4, Math.max(1, pinch0.z * Math.hypot(a[0] - b2[0], a[1] - b2[1]) / pinch0.d)); zr.value = z; }
    else if (last) { const k = V / cv.getBoundingClientRect().width; x += (e.clientX - last[0]) * k; y += (e.clientY - last[1]) * k; last = [e.clientX, e.clientY]; }
    paint(); });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; last = pts.size ? [...pts.values()][0] : null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); z = Math.min(4, Math.max(1, z * (e.deltaY < 0 ? 1.08 : .93))); zr.value = z; paint(); }, { passive: false });
  actions['crop-rot'] = () => { rot = (rot + 1) % 4; x = y = 0; paint(); };
  actions['crop-save'] = () => {
    const out = document.createElement('canvas'); out.width = out.height = 256; const k = 256 / V; const sx = x, sy = y;
    const o = out.getContext('2d'); o.save(); o.translate(128 + sx * k, 128 + sy * k); o.rotate(rot * Math.PI / 2);
    const b = Math.max(V / (rot % 2 ? img.height : img.width), V / (rot % 2 ? img.width : img.height)) * z * k; o.drawImage(img, -img.width * b / 2, -img.height * b / 2, img.width * b, img.height * b); o.restore();
    S.profile.foto = out.toDataURL('image/jpeg', 0.88); audit('Fotografie de profil schimbată'); save(); closeSheet(); toast('Fotografie salvată'); nav.refresh(0, true);
    import('../cloud.js').then(m => { if (m.user()) m.syncUp().catch(() => {}); });
  };
}
