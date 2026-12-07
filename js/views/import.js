import { canonical } from '../people.js';
// Import of the monthly planning: photo (cell-by-cell reader), Excel/CSV, pasted text, rotation.
import { S, save, typeById, newId, nextColor, audit } from '../store.js';
import { MONTHS, DOW_MON, key, daysIn, monIndex, longDate, shiftMonth } from '../dates.js';
import { parseText, parseRows, resolveToken, detectMonth, rotation, fold, matchNames } from '../parse.js';
import { photoToTable, cropURL } from '../ocr.js';
import { $, esc, toast, haptic, actions, ui, nav, openSheet, closeSheet, confirmSheet } from '../core.js';
import { ic } from '../icons.js';
import { dayInfo, setDay, pageHead } from './shared.js';

/* ───────────── IMPORT ───────────── */
function defaultImpMonth() {
  const d = new Date(); return d.getDate() >= 20 ? shiftMonth(d.getFullYear(), d.getMonth(), 1) : { y: d.getFullYear(), m: d.getMonth() };
}
function imp() {
  if (!ui.imp) {
    const { y, m } = defaultImpMonth();
    ui.imp = { tab: 'photo', y, m, src: null, srcName: '', thumb: '', text: '', res: null, me: -1, qMe: S.prefName || '', geo: null, map: {}, over: {}, busy: null, rot: { pat: [], start: key(y, m, 1), months: 1 } };
  }
  return ui.imp;
}
const labelsOf = I => (I.res ? I.res.candidates.map(c => c.label) : []);
function pickNames() {
  const I = imp(); const L = labelsOf(I);
  if (L.length <= 1) { I.me = L.length ? 0 : -1; return; }
  const me = I.qMe ? matchNames(L, I.qMe) : [];
  I.me = me.length ? me[0] : -1;
}
function reparse() {
  const I = imp(); const ctx = { year: I.y, month: I.m };
  I.map = {}; I.over = {};
  if (!I.src) { I.res = null; return; }
  I.res = I.src.rows ? parseRows(I.src.rows, ctx) : parseText(I.src.text, ctx);
  pickNames();
}
function monthPicker(I) {
  const years = [I.y - 1, I.y, I.y + 1];
  return `<div class="mp">
    <select data-imp="m">${MONTHS.map((n, i) => `<option value="${i}" ${i === I.m ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <select data-imp="y">${years.map(y => `<option ${y === I.y ? 'selected' : ''}>${y}</option>`).join('')}</select>
  </div>`;
}
function viewImp() {
  const I = imp();
  const tabs = [['photo', 'camera', 'Poză'], ['file', 'file', 'Excel'], ['text', 'text', 'Text'], ['rot', 'loop', 'Rotație']].filter(t => !I.disp || t[0] !== 'rot');
  if (I.disp && I.tab === 'rot') I.tab = 'photo';
  let body = '';
  if (I.tab === 'photo') {
    body = `<label class="drop ${I.thumb ? 'has-img' : ''}">
      <input type="file" id="photo-in" accept="image/*">
      ${I.thumb ? `<img class="thumb" src="${I.thumb}" alt="">` : `<span class="drop-ic">${ic('camera')}</span>`}
      <b>${I.thumb ? 'Altă poză' : 'Fă o poză sau alege din galerie'}</b>
      <span class="muted small">Poza cu toată planificarea (merge și întoarsă). Citesc tabelul celulă cu celulă, găsesc rândul tău și colegii care sunt în aceeași tură cu tine.</span>
    </label>
    ${I.busy ? `<div class="progress"><div class="pg-top"><span>${esc(I.busy.label)}</span><b>${Math.round(I.busy.p * 100)}%</b></div><div class="pg-bar"><i style="width:${Math.round(I.busy.p * 100)}%"></i></div></div>` : ''}`;
  } else if (I.tab === 'file') {
    body = `<label class="drop">
      <input type="file" id="file-in" accept=".xlsx,.xls,.xlsm,.ods,.csv,.txt,.tsv">
      <span class="drop-ic">${ic('file')}</span>
      <b>${I.srcName && !I.thumb ? esc(I.srcName) : 'Alege planificarea'}</b>
      <span class="muted small">Excel (.xlsx, .xls), .ods sau .csv — tabelul cu zilele 1…31 pe un rând și turele pe rândul fiecăruia.</span>
    </label>`;
  } else if (I.tab === 'text') {
    body = `<textarea class="field big-ta" id="imp-text" rows="7" placeholder="Lipește planificarea. Merge oricum:
1 S1
2 S2
3 L
— sau pe un rând: S1 S2 S3 L L N Z …
— sau copiat direct din Excel.">${esc(I.text)}</textarea>
    <button class="btn primary wide" data-act="imp-parse">${ic('check')} Citește textul</button>`;
  } else {
    const R = I.rot;
    body = `<p class="muted small">Construiește ciclul atingând turele în ordine (ex: S1 · S2 · S3 · L · L).</p>
      <div class="rot-pat">${R.pat.map((id, i) => { const t = typeById(id); return t ? `<button class="rp" data-act="rot-del" data-i="${i}" style="--c:${t.color}">${esc(t.code)}</button>` : ''; }).join('') || '<span class="muted small">Ciclul e gol</span>'}</div>
      <div class="rot-add">${S.types.map(t => `<button class="lg" data-act="rot-add" data-id="${t.id}" style="--c:${t.color}"><i></i>${esc(t.code)}</button>`).join('')}</div>
      <div class="rot-opts">
        <label>Prima zi a ciclului<input type="date" class="field" data-rot="start" value="${R.start}"></label>
        <label>Câte luni<select class="field" data-rot="months">${[1, 2, 3, 6].map(n => `<option ${n === R.months ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <button class="btn primary wide" data-act="rot-go" ${R.pat.length ? '' : 'disabled'}>${ic('loop')} Generează</button>`;
  }
  return `${I.disp ? `${pageHead('Planificarea dispecerilor', 'O încarci tu, o vede toată echipa în calendar')}
    <div class="block disp-note">${ic('info')}<span>Încarci tabelul cu dispecerii, la fel ca o planificare obișnuită. Toți colegii văd în calendar cine e dispecer în fiecare tură.</span><button class="link" data-act="disp-cancel">Renunță</button></div>` : pageHead('Încarcă planificarea', 'Poză, Excel, text sau rotație')}
  <div class="seg ${I.disp ? 'seg3' : 'seg4'}">${tabs.map(([v, i, l]) => `<button class="${I.tab === v ? 'on' : ''}" data-act="imp-tab" data-v="${v}">${ic(i)} ${l}</button>`).join('')}</div>
  ${I.tab !== 'rot' ? `<div class="mp-row"><span class="muted small">Luna planificării</span>${monthPicker(I)}</div>` : ''}
  <section class="block">${body}</section>
  <div id="preview">${I.tab !== 'rot' ? previewHTML() : ''}</div>`;
}

function nameDyn(I, which) {
  const L = labelsOf(I);
  const q = I.qMe, sel = I.me;
  const hits = q ? matchNames(L, q) : [];
  const exact = sel >= 0 && fold(L[sel]).toLowerCase() === fold(q).toLowerCase();
  const show = q && !exact ? hits.slice(0, 6) : [];
  return `<div class="nb-found">${sel >= 0 ? `<span class="muted small">Rândul găsit:</span> <b>${esc(L[sel])}</b>` : q ? '<span class="warn-t small">Nu găsesc numele în planificare</span>' : ''}</div>
    ${show.length > 1 || (show.length === 1 && show[0] !== sel) ? `<div class="nb-sugg">${show.map(i => `<button data-act="pick-name" data-i="${i}" class="${i === sel ? 'on' : ''}">${esc(L[i])}</button>`).join('')}</div>` : ''}
    ${q && !hits.length && sel < 0 ? `<div class="nb-all"><span class="muted small">Alege rândul tău din ce am citit:</span>${L.map((l, i) => `<button data-act="pick-name" data-i="${i}"><b>${esc(l)}</b><span>${I.res.candidates[i].entries.slice(0, 8).map(e => esc(e.raw)).join(' ')}</span></button>`).join('')}</div>` : ''}`;
}
function nameBox(I, which) {
  const q = I.qMe, sel = I.me;
  return `<div class="namebox" data-nb="${which}">
    <label class="nb-label">${which === 'me' ? 'Numele tău' : 'Coleg de patrulă <span class="muted">(opțional)</span>'}</label>
    <div class="nb-input ${sel >= 0 ? 'ok' : q ? 'bad' : ''}">${ic(which === 'me' ? 'user' : 'users')}
      <input data-name="${which}" value="${esc(q)}" placeholder="${which === 'me' ? 'ex: Bet sau Beteringhe' : 'primele litere din nume'}" autocomplete="off" autocapitalize="words" spellcheck="false">
      <span class="nb-ok">${ic('check')}</span></div>
    <div class="nb-dyn">${nameDyn(I, which)}</div>
  </div>`;
}
function updateNames() {
  const I = imp();
  for (const w of ['me']) {
    const box = $(`[data-nb="${w}"]`); if (!box) continue;
    const q = I.qMe, sel = I.me;
    $('.nb-input', box).className = `nb-input ${sel >= 0 ? 'ok' : q ? 'bad' : ''}`;
    $('.nb-dyn', box).innerHTML = nameDyn(I, w);
  }
  const b = $('#pv-body'); if (b) b.innerHTML = previewBody();
}

function resolveEntries(c) {
  return c.entries.map(e => ({ ...e, r: e.raw === '?' ? { unread: true, raw: '?' } : resolveToken(e.raw, S.types, S.aliases) }));
}
function idOfResolved(I, r) {
  if (!r || r.unread) return null;
  if (!r.unknown) return r.id;
  const mv = I.map[r.raw] ?? 'new';
  return mv === 'skip' ? null : mv === 'new' ? `new:${r.raw}` : mv;
}
function finalId(I, e) {
  if (e.key in I.over) return I.over[e.key] || null;
  return idOfResolved(I, e.r);
}
const NOT_PERSON = /SCHIMB|LIBER|TOTAL|NUMELE|PRENUMELE|^\s*(CO|CM|COS|L)\s*$|^Rândul/i;
const isPerson = label => !NOT_PERSON.test(label) && (fold(label).match(/[a-z]{3,}/gi) || []).length >= 2;
/** Everyone else in the table who has the same work shift as me, per day → { key: [names] } */
function crewByDay(I) {
  const out = {};
  if (I.me < 0) return out;
  const R = I.res; if (!R || R.candidates.length < 2) return out;
  const mine = resolveEntries(R.candidates[I.me]);
  const others = R.candidates.map((c, i) => ({ c, i })).filter(({ c, i }) => i !== I.me && isPerson(c.label))
    .map(({ c }) => ({ name: canonical(prettyName(c.label)), by: Object.fromEntries(resolveEntries(c).map(e => [e.key, e])) }));
  for (const e of mine) {
    const a = finalId(I, e); const t = typeById(a);
    if (!a || (t && !(t.work && t.start))) continue;
    const names = others.filter(o => o.by[e.key] && idOfResolved(I, o.by[e.key].r) === a).map(o => o.name);
    if (names.length) out[e.key] = names;
  }
  return out;
}
const titleCase = s => s.toLowerCase().replace(/(^|[\s-])([a-zăâîșț])/g, (m, p, c) => p + c.toUpperCase());

function previewHTML() {
  const I = imp(); const R = I.res;
  if (!R) return '';
  if (I.disp) return dispPreview(I, R);
  if (!R.candidates.length) return `<div class="block warn">Nu am găsit ture în ce ai încărcat. ${I.thumb ? 'Încearcă o poză mai apropiată și dreaptă, doar cu tabelul, cu lumină bună.' : 'Verifică luna sau trimite-mi un exemplu de planificare și adaptez citirea.'}</div>`;
  const multi = R.candidates.length > 1;
  const names = multi ? `<section class="block names">
      <div class="block-head"><h2>Cine ești în tabel?</h2><span class="tag">${R.candidates.length} rânduri</span></div>
      ${nameBox(I, 'me')}
    </section>` : '';
  return `${names}<div id="pv-body">${previewBody()}</div>`;
}
function previewBody() {
  const I = imp(); const R = I.res;
  if (I.me < 0) return `<p class="muted small center">Scrie primele litere din numele tău ca să-ți văd turele.</p>`;
  const c = R.candidates[I.me];
  const resolved = resolveEntries(c);
  const unknown = [...new Map(resolved.filter(e => e.r && e.r.unknown && !(e.key in I.over)).map(e => [e.r.raw, e.r])).values()];
  const crew = crewByDay(I);
  const together = new Set(Object.keys(crew));
  const mapRows = unknown.map(u => {
    const v = I.map[u.raw] ?? 'new';
    return `<div class="map-row"><span class="raw">${esc(u.raw)}</span>${ic('right')}
      <select data-map="${esc(u.raw)}"><option value="new" ${v === 'new' ? 'selected' : ''}>Tip nou: ${esc(u.suggest.name)}</option>${S.types.map(t => `<option value="${t.id}" ${v === t.id ? 'selected' : ''}>${esc(t.code)} · ${esc(t.name)}</option>`).join('')}<option value="skip" ${v === 'skip' ? 'selected' : ''}>Ignoră</option></select></div>`;
  }).join('');
  const byMonth = {};
  for (const e of resolved) (byMonth[e.key.slice(0, 7)] ||= []).push(e);
  if (!Object.keys(byMonth).length) byMonth[key(I.y, I.m, 1).slice(0, 7)] = [];
  const grids = Object.entries(byMonth).slice(0, 3).map(([mk, es]) => {
    const [y, m] = mk.split('-').map(Number); const lead = monIndex(new Date(y, m - 1, 1));
    const map = Object.fromEntries(es.map(e => [e.key, e]));
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<i></i>';
    for (let d = 1; d <= daysIn(y, m - 1); d++) {
      const k = key(y, m - 1, d); const e = map[k] || { key: k, r: null };
      const id = finalId(I, e);
      const t = id && id.startsWith('new:') ? { color: '#FFB65C', code: id.slice(4, 8) } : typeById(id);
      const unread = !(k in I.over) && e.r && e.r.unread;
      cells += `<button data-act="pv" data-k="${k}" class="${k in I.over ? 'edited' : ''} ${together.has(k) ? 'mate' : ''} ${unread ? 'unread' : ''}" style="--c:${t ? t.color : 'transparent'}"><em>${d}</em>${t ? esc(String(t.code).slice(0, 4)) : unread ? '?' : ''}</button>`;
    }
    return `<div class="pv"><div class="pv-title">${MONTHS[m - 1]} ${y}</div><div class="pv-dow">${DOW_MON.map(d => `<b>${d}</b>`).join('')}</div><div class="pv-grid">${cells}</div></div>`;
  }).join('');
  const keys = new Set([...resolved.map(e => e.key), ...Object.keys(I.over)]);
  const all = new Map(resolved.map(e => [e.key, e]));
  const cnt = [...keys].filter(k => finalId(I, all.get(k) || { key: k, r: null })).length;
  return `<section class="block">
    <div class="block-head"><h2>Turele tale</h2><span class="tag">${cnt} zile</span></div>
    ${grids}
    ${(() => { const u = resolved.filter(e => e.r && e.r.unread && !(e.key in I.over)).length; return u ? `<div class="unread-box">${u} ${u === 1 ? 'zi nu a putut fi citită' : 'zile nu au putut fi citite'} (marcate cu ?). Atinge-le și alege tura — îți arăt celula din poză.</div>` : ''; })()}
    <p class="muted small">Atinge o zi ca s-o corectezi${I.geo ? ' — îți arăt și celula din poză' : ''}.</p>
    ${I.geo ? photoStrip(I, c) : ''}
    ${crewSummary(crew)}
    ${unknown.length ? `<div class="sec-label">Coduri noi găsite</div><p class="muted small">Spune-mi ce înseamnă — țin minte pentru lunile următoare.</p><div class="maps">${mapRows}</div>` : ''}
    <button class="btn primary wide" data-act="imp-apply">${ic('check')} Aplică planificarea</button>
    <p class="muted small center">Se înlocuiește doar luna asta. Lunile trecute, task-urile, colegii și notițele rămân.</p>
  </section>`;
}
function geoRow(I, c) {
  if (!I.geo || !I.src?.rows) return -1;
  const i = I.src.rows.findIndex((r, j) => j > 0 && fold(r[0]) && fold(r[0]) === fold(c.label));
  return i > 0 ? i - 1 : -1;
}
function cellBox(I, k) {
  const R = I.res; const c = R?.candidates[I.me]; if (!c) return null;
  const r = geoRow(I, c); if (r < 0) return null;
  const d = +k.slice(8); const col = I.geo.dayCols[d - 1];
  return col == null ? null : I.geo.boxes[r][col];
}
function photoStrip(I, c) {
  const r = geoRow(I, c); if (r < 0) return '';
  const g = I.geo, row = g.boxes[r];
  const n = Math.min(g.dayCols.length, daysIn(I.y, I.m));
  const b0 = row[g.dayCols[0]], b1 = row[g.dayCols[n - 1]];
  const url = cropURL(g, b0.x0 - 2, Math.min(b0.y0, b1.y0) - 3, b1.x1 + 2, Math.max(b0.y1, b1.y1) + 3, 1.4);
  return `<div class="strip-photo"><div class="sec-label">Rândul tău din poză — compară</div>
    <div class="sp-scroll"><div class="sp-nums">${Array.from({ length: n }, (_, i) => `<span style="left:${((row[g.dayCols[i]].x0 + row[g.dayCols[i]].x1) / 2 - b0.x0 + 2) * 1.4}px">${i + 1}</span>`).join('')}</div><img src="${url}" alt="Rândul tău din poză"></div></div>`;
}
function crewSummary(crew) {
  const keys = Object.keys(crew); if (!keys.length) return '';
  const count = new Map(); for (const k of keys) for (const n of crew[k]) count.set(n, (count.get(n) || 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]);
  return `<div class="crew"><div class="sec-label">Colegi în aceeași tură — îi adaug automat la „În patrulă cu”</div>
    <div class="crew-list">${top.map(([n, c]) => `<span class="crew-chip"><b>${esc(titleCase(n))}</b><em>${c} ${c === 1 ? 'tură' : 'ture'}</em></span>`).join('')}</div></div>`;
}
function refreshPreview() { const b = $('#pv-body'); if (b) b.innerHTML = previewBody(); else { const p = $('#preview'); if (p) p.innerHTML = previewHTML(); } }

function pvPick(k) {
  const I = imp();
  const bx = cellBox(I, k);
  const crop = bx ? cropURL(I.geo, bx.x0 - (bx.x1 - bx.x0) * 0.6, bx.y0 - (bx.y1 - bx.y0) * 0.3, bx.x1 + (bx.x1 - bx.x0) * 0.6, bx.y1 + (bx.y1 - bx.y0) * 0.3, 3) : '';
  openSheet(() => `<div class="sheet-head"><div><h3>${esc(longDate(k))}</h3></div><button class="icon-btn" data-act="close">${ic('x')}</button></div>
    <div class="sheet-body">${crop ? `<div class="cell-crop"><img src="${crop}" alt="Celula din poză"><span>Așa scrie în poză</span></div>` : ''}<div class="type-pick">${S.types.map(x => `<button class="tp" data-pv-set="${x.id}" style="--c:${x.color}"><b>${esc(x.code)}</b><span>${esc(x.name)}</span></button>`).join('')}
    <button class="tp" data-pv-set="" style="--c:#33405c"><b>—</b><span>Nimic</span></button></div></div>`,
  sheet => sheet.addEventListener('click', e => { const b = e.target.closest('[data-pv-set]'); if (!b) return; I.over[k] = b.dataset.pvSet; closeSheet(); refreshPreview(); }));
}

// "Ag. sef Beteringhe Felix-Andrei" → "Beteringhe Felix-Andrei"
function prettyName(label) {
  const t = String(label).split(/\s+/).filter(w => !/^(ag|ags|agent|asp|aspirant|sef|pr|principal|insp|inspector|sinsp|subinsp|subinspector|comisar|cms|asist|ofiter|subof|sg|sgt|sergent|cap|cpl|frt|plt|maistru|m|mm|lt|slt|cpt|nr|crt|\d+)\.?$/i.test(fold(w)));
  return titleCase(t.join(' ') || label);
}

function applyImport() {
  const I = imp(); const R = I.res; if (!R || I.me < 0) return;
  const c = R.candidates[I.me];
  const resolved = resolveEntries(c);
  const crew = crewByDay(I);
  const created = {};
  audit(`Planificare importată (${R.kind})`);
  const keys = new Set([...resolved.map(e => e.key), ...Object.keys(I.over)]);
  const months = new Set([...keys].map(k => k.slice(0, 7)));
  if (R.kind !== 'list') for (const mk of months) for (const k of Object.keys(S.shifts)) if (k.startsWith(mk)) delete S.shifts[k];
  for (const e of resolved) if (e.r && e.r.unknown) {
    const mv = I.map[e.r.raw] ?? 'new';
    if (mv === 'skip') continue;
    if (mv === 'new' && !created[e.r.raw]) { const nt = { id: 'T' + newId(), ...e.r.suggest, color: nextColor() }; S.types.push(nt); created[e.r.raw] = nt.id; }
    S.aliases[e.r.raw] = mv === 'new' ? created[e.r.raw] : mv;
  }
  let n = 0;
  const all = new Map(resolved.map(e => [e.key, e]));
  for (const k of keys) {
    let id = finalId(I, all.get(k) || { key: k, r: null });
    if (id && id.startsWith('new:')) id = created[id.slice(4)];
    if (!id) continue;
    S.shifts[k] = id; n++;
    if ('orig' in dayInfo(k)) setDay(k, { orig: null, swapWith: null });
    if (crew[k]) { const p = [...(dayInfo(k).partners || [])]; for (const nm of crew[k]) if (!p.includes(nm)) p.push(nm); setDay(k, { partners: p }); }
  }
  if (R.candidates.length > 1) S.prefName = I.qMe.trim() || c.label;
  save();
  const mk = [...months].sort()[0] || key(I.y, I.m, 1).slice(0, 7);
  const [y, m] = mk.split('-').map(Number);
  ui.cal = { y, m: m - 1 };
  ui.imp = null; ui.calView = 'month';
  // new colleagues are added only the first time (empty list); later the names are matched to the colleagues I have
  if (!S.team.length) for (const nm of new Set(Object.values(crew).flat())) S.team.push({ id: newId(), name: nm, role: 'Coleg de tură', auto: true });
  // colleagues' schedules (for finding shift swaps without forțare)
  if (R.candidates.length > 1) {
    S.roster ||= {};
    R.candidates.forEach((cand, i) => {
      if (i === I.me || !isPerson(cand.label)) return;
      const nm = canonical(prettyName(cand.label)); const row = (S.roster[nm] ||= {});
      for (const e of resolveEntries(cand)) { let id = idOfResolved(I, e.r); if (id && id.startsWith('new:')) id = created[id.slice(4)] || null; if (id) row[e.key] = id; else delete row[e.key]; }
    });
  }
  // 2026-12-05, the user: "elimină verifică planificarea" → no review step: names go to the colleague they match
  // (canonical), the totals at the bottom of the photo correct the cells while reading, and a person read twice
  // keeps the row with the exact spelling (validate.merged)
  delete S.nameReview; delete S.readChecks;
  save();
  // the team gets the whole planning, so colleagues don't have to import it
  try { if (localStorage.getItem('ws:team')) { const meC = R.candidates[I.me]; if (meC) S.cloudName ||= prettyName(meC.label); const mk = [...months].sort()[0]; setTimeout(() => import('./online.js').then(m => m.pickPlanningTarget(mk)), 900); } } catch { /* */ }
  const nCrew = Object.keys(crew).length;
  toast(`Gata — ${n} zile${nCrew ? ` · colegi în ${nCrew} ture` : ''}`);
  nav.go('cal');
}

async function loadXLSX() {
  if (window.XLSX) return window.XLSX;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Nu am putut încărca cititorul de Excel')); document.head.appendChild(s); });
  return window.XLSX;
}
function sheetRows(XLSX, ws) {
  if (!ws || !ws['!ref']) return [];
  const rg = XLSX.utils.decode_range(ws['!ref']); const rows = [];
  for (let r = rg.s.r; r <= Math.min(rg.e.r, rg.s.r + 400); r++) {
    const row = [];
    for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 80); c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      let v = '';
      if (cell) {
        if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
          const p = XLSX.SSF.parse_date_code(cell.v);
          const pd = n => String(n).padStart(2, '0');
          v = p.y < 1900 ? `${pd(p.H)}:${pd(p.M)}` : `${p.y}-${pd(p.m)}-${pd(p.d)}`;
        } else if (cell.t === 'n') v = String(Math.round(cell.v * 100) / 100);
        else if (cell.t === 'b') v = '';
        else v = cell.w ?? String(cell.v ?? '');
      }
      row.push(v);
    }
    rows.push(row);
  }
  return rows;
}
function afterLoad(srcText) {
  const I = imp();
  const det = detectMonth(srcText);
  if (det) { I.m = det.month; if (det.year) I.y = det.year; }
  reparse();
  nav.refresh(0, true);
  requestAnimationFrame(() => {
    $('#preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
async function handleFile(file) {
  const I = imp();
  I.srcName = file.name; I.thumb = ''; I.geo = null;
  try {
    if (/\.(csv|txt|tsv)$/i.test(file.name)) {
      const text = await file.text();
      I.src = { text }; afterLoad(`${file.name} ${text.slice(0, 600)}`); return;
    }
    toast('Citesc fișierul…');
    const XLSX = await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    let best = null;
    for (const name of wb.SheetNames.slice(0, 15)) {
      const r = sheetRows(XLSX, wb.Sheets[name]);
      const res = parseRows(r, { year: I.y, month: I.m });
      const score = res.candidates.reduce((a, c) => Math.max(a, c.entries.length), 0) + (res.kind === 'grid' ? 5 : 0);
      if (!best || score > best.score) best = { name, rows: r, score };
    }
    const rows = best ? best.rows : [];
    I.src = { rows };
    afterLoad(`${file.name} ${best ? best.name : ''} ${rows.slice(0, 8).flat().join(' ')}`);
  } catch (err) {
    toast(err.message || 'Fișierul nu a putut fi citit');
  }
}
async function handlePhoto(file) {
  const I = imp();
  I.srcName = file.name; I.res = null; I.src = null;
  if (I.thumb) URL.revokeObjectURL(I.thumb);
  I.thumb = URL.createObjectURL(file);
  I.busy = { p: 0, label: 'Pregătesc poza' };
  nav.refresh(0, true);
  let last = 0;
  try {
    const res = await photoToTable(file, (p, label) => {
      I.busy = { p, label };
      if (Date.now() - last < 120 && p < 1) return; last = Date.now();
      const bar = $('.pg-bar i'); const lab = $('.pg-top span'); const pct = $('.pg-top b');
      if (bar) { bar.style.width = `${Math.round(p * 100)}%`; lab.textContent = label; pct.textContent = `${Math.round(p * 100)}%`; }
    });
    I.busy = null;
    I.src = { rows: res.rows }; I.geo = res.geo; I.checks = res.checks || null;
    // a table with fewer days than the chosen month (30 in December) is another month: the nearest one that has
    // exactly that many days (a November planning read in December → November)
    const nd = res.geo?.dayCols?.length || 0;
    if (nd >= 28 && nd < daysIn(I.y, I.m)) for (const step of [-1, 1, -2, 2]) { const d = new Date(I.y, I.m + step, 1); if (daysIn(d.getFullYear(), d.getMonth()) === nd) { I.y = d.getFullYear(); I.m = d.getMonth(); break; } }
    afterLoad('');
  } catch (err) {
    I.busy = null; nav.refresh(0, true);
    toast(err.message || 'Nu am putut citi poza');
  }
}


/* ── events ── */
actions['imp-tab'] = el => { imp().tab = el.dataset.v; nav.refresh(0, true); };
actions['pick-name'] = el => { const I = imp(); const i = +el.dataset.i; I.qMe = prettyName(I.res.candidates[i].label); I.me = i; I.over = {}; const inp = $('[data-name="me"]'); if (inp) inp.value = I.qMe; updateNames(); haptic(); };
actions.pv = el => pvPick(el.dataset.k);
actions['rot-add'] = el => { imp().rot.pat.push(el.dataset.id); nav.refresh(0, true); };
actions['rot-del'] = el => { imp().rot.pat.splice(+el.dataset.i, 1); nav.refresh(0, true); };
actions['imp-parse'] = () => { const I = imp(); I.text = $('#imp-text').value; if (!I.text.trim()) { toast('Lipește întâi planificarea', 'err'); return; } I.src = { text: I.text }; I.srcName = ''; const det = detectMonth(I.text); if (det) { I.m = det.month; if (det.year) I.y = det.year; } reparse(); nav.refresh(0, true); $('#preview')?.scrollIntoView({ behavior: 'smooth' }); };
actions['imp-apply'] = () => applyImport();
actions['rot-go'] = () => {
  const R = imp().rot; const entries = rotation(R.pat, R.start, R.months);
  for (const e2 of entries) { S.shifts[e2.key] = e2.id; if ('orig' in dayInfo(e2.key)) setDay(e2.key, { orig: null, swapWith: null }); }
  audit(`Rotație generată: ${R.pat.join(' ')}`); save(); const [y, m] = R.start.split('-').map(Number); ui.cal = { y, m: m - 1 }; ui.imp = null;
  toast(`Gata — ${entries.length} zile generate`); nav.go('cal');
};
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'file-in' && el.files[0]) { handleFile(el.files[0]); el.value = ''; return; }
  if (el.id === 'photo-in' && el.files[0]) { handlePhoto(el.files[0]); el.value = ''; return; }
  const I = ui.imp; if (!I) return;
  if (el.dataset.imp === 'm') { I.m = +el.value; reparse(); $('#preview').innerHTML = previewHTML(); }
  if (el.dataset.imp === 'y') { I.y = +el.value; reparse(); $('#preview').innerHTML = previewHTML(); }
  if (el.dataset.map != null) { I.map[el.dataset.map] = el.value; refreshPreview(); }
  if (el.dataset.rot) I.rot[el.dataset.rot] = el.dataset.rot === 'months' ? +el.value : el.value;
});
document.addEventListener('input', e => {
  const I = ui.imp; if (!I) return;
  if (e.target.dataset.name) { const prevMe = I.me; I.qMe = e.target.value; pickNames(); if (I.me !== prevMe) I.over = {}; updateNames(); }
  if (e.target.id === 'imp-text') I.text = e.target.value;
});

/* ── dispatchers' planning (2026-12-07): the team's creator reads the dispatchers' table like any planning and
   publishes it for everyone (cloud.pushDispatch). Each cell keeps its code and hours, so colleagues see who is on
   duty without having these shift types themselves. ── */
function dispCell(e) {
  const r = e.r; if (!r || r.unread) return null;
  if (!r.unknown) { const t = typeById(r.id); return t ? { c: t.code, s: t.start || '', e: t.end || '', w: !!t.work } : null; }
  const sg = r.suggest || {}; return { c: sg.code || r.raw, s: sg.start || '', e: sg.end || '', w: sg.work !== false };
}
function dispPeople(R) {
  const people = {};
  for (const cand of R.candidates) {
    if (!isPerson(cand.label)) continue;
    const row = {}; for (const e of resolveEntries(cand)) { const v = dispCell(e); if (v) row[e.key] = v; }
    if (Object.keys(row).length) people[prettyName(cand.label)] = row;
  }
  return people;
}
function dispPreview(I, R) {
  if (!R.candidates.length) return `<div class="block warn">Nu am găsit dispeceri în ce ai încărcat. Încearcă o poză mai apropiată, doar cu tabelul.</div>`;
  const people = dispPeople(R); const names = Object.keys(people).sort((a, b) => a.localeCompare(b, 'ro'));
  if (!names.length) return `<div class="block warn">Am găsit rânduri, dar niciun nume de dispecer. Verifică poza sau luna.</div>`;
  return `<section class="block"><div class="block-head"><h2>Dispecerii găsiți</h2><span class="tag">${names.length}</span></div>
    ${names.map(n => { const row = people[n]; const work = Object.values(row).filter(v => v.w).length; const codes = [...new Set(Object.values(row).filter(v => v.w).map(v => v.c))].slice(0, 5);
      return `<div class="il-row"><span>${esc(n)}</span><b class="muted small">${work} ture${codes.length ? ` · ${esc(codes.join(', '))}` : ''}</b></div>`; }).join('')}
    <button class="btn primary wide" data-act="disp-apply">${ic('up')} Publică pentru toată echipa</button></section>`;
}
actions['disp-upload'] = () => { ui.imp = null; imp().disp = true; nav.go('import'); };
actions['disp-cancel'] = () => { ui.imp = null; nav.go('colegi'); };
actions['disp-apply'] = el => {
  const I = imp(); const R = I.res; if (!R) return;
  const people = dispPeople(R); const months = [...new Set(Object.values(people).flatMap(r => Object.keys(r).map(k => k.slice(0, 7))))];
  el.disabled = true;
  import('../cloud.js').then(c => c.pushDispatch(people, months)).then(() => {
    toast(`Planificarea dispecerilor e la toată echipa (${Object.keys(people).length} dispeceri)`, 'ok');
    const [y, m] = (months.sort()[0] || key(I.y, I.m, 1).slice(0, 7)).split('-').map(Number);
    ui.imp = null; ui.cal = { y, m: m - 1 }; nav.go('cal');
  }).catch(e => { el.disabled = false; toast(e.message || 'Nu am putut publica', 'err'); });
};

export { viewImp };
