// Salariu: calculul lunii pe structura fluturașului, comparația cu fluturașul real și scanarea fluturașului cu camera.
import { S, save, audit } from '../store.js';
import { MONTHS, shiftMonth } from '../dates.js';
import { monthsWithData } from '../model.js';
import { calc, lei, STATUS } from '../salary.js';
import { FIELDS, scanPayslip } from '../payslip.js';
import { line } from '../charts.js';
import { $, esc, fmtH, toast, haptic, actions, ui, nav, openSheet, closeSheet, repaint, busy, loadScript } from '../core.js';
import { ic } from '../icons.js';
import { pageHead, monthNav, empty } from './shared.js';

const cur = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; };
const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;
const n = v => (v == null || v === '' ? '' : Math.round(+v).toLocaleString('ro-RO'));

function acc(x, i, minus = false) {
  const open = ui.salOpen[x.id]; const st = STATUS[x.status] || STATUS.estimat;
  const val = x.amount ? `${minus ? '− ' : ''}${lei(x.amount)}` : (x.id === 'wh' && x.hoursInfo > 0 ? `${fmtH(x.hoursInfo)} h timp liber` : '0 lei');
  return `<div class="acc ${open ? 'open' : ''}" style="--i:${i}">
    <button class="acc-h" data-act="sacc" data-id="${x.id}" aria-expanded="${!!open}"><span class="acc-t"><b>${esc(x.name)}</b><span class="st st-${x.status}">${st.label}</span></span><span class="acc-v ${minus ? 'neg' : ''}">${val}</span>${ic('chevdown')}</button>
    <div class="acc-b"><div>
      ${x.detail?.length ? `<div class="kv">${x.detail.map(([a, b]) => `<div><span>${esc(a)}</span><b>${typeof b === 'number' ? (/ore|Ore/.test(a) ? fmtH(b) + ' h' : (b % 1 ? b.toFixed(2).replace('.', ',') : n(b)) + (/lei|Salariu|×|Venit|Deducere/i.test(a) ? ' lei' : '')) : esc(b)}</b></div>`).join('')}</div>` : ''}
      <p><b>Formula:</b> ${esc(x.formula)}</p>${x.condition ? `<p><b>Condiții:</b> ${esc(x.condition)}</p>` : ''}
      <p class="src">${ic('info')} ${esc(x.source)} · ${esc(x.article)}</p></div></div></div>`;
}

/** Plain list of what the number is built on, and what could still differ. */
function precision(c) {
  if (c.slip) return '';
  const nr = c.nightInfo; const items = [];
  items.push(['ok', 'Salariul de funcție, majorarea OUG, gradul, sporurile fixe, hrana și echiparea: exact ca pe ultimul fluturaș scanat.']);
  items.push(['ok', 'Contribuțiile (25% + 10%) și impozitul (10%): aceleași formule care dau exact fluturașul tău din octombrie.']);
  items.push(['ok', `Weekend și sărbători: ${fmtH(c.p.whPaid)} h × 75% (max. 60 h), din turele planificate.`]);
  items.push([nr.calibrated ? 'ok' : 'warn', nr.calibrated ? `Ore de noapte: tarif calibrat din fluturașul pe ${nr.calibrated}.` : `Ore de noapte: ${fmtH(c.p.nightEligible)} h × 25% din salariul de funcție ÷ normă (${(nr.rate).toFixed(2).replace('.', ',')} lei/h). Devine sigur după ce scanezi fluturașul unei luni pe care o ai și în calendar.`]);
  items.push(['warn', 'Majorarea salariului lunar și reținerile le iau din ultimul fluturaș; dacă se schimbă, se schimbă și suma.']);
  if (!c.p.shifts) items.unshift(['warn', 'Nu ai ture în luna asta — încarcă planificarea ca să calculez orele de noapte și de weekend.']);
  if (c.p.sickDays) items.push(['warn', `Concediu medical: ${c.p.sickDays} ${c.p.sickDays === 1 ? 'zi' : 'zile'}. Am păstrat salariul de bază și drepturile fixe întregi (OG nr. 38/2003, art. 37 alin. (1): polițiștii în incapacitate temporară de muncă primesc salariile de bază și celelalte drepturi bănești avute). În zilele de CM nu ai ore de noapte sau de weekend. Dacă fluturașul arată altfel (ex. hrana redusă), scanează-l și ajustez.`]);
  const nOk = items.filter(x => x[0] === 'ok').length, nW = items.length - nOk;
  return `<details class="card precision fold"><summary><h2>Cât de sigură e suma</h2><span class="pr-sum"><i class="ok">✓ ${nOk}</i>${nW ? `<i class="warn">! ${nW}</i>` : ''}</span></summary>${items.map(([k, t]) => `<div class="pr-row ${k}"><span>${k === 'ok' ? '✓' : '!'}</span><p>${esc(t)}</p></div>`).join('')}</details>`;
}
export function viewSalary() {
  ui.sm ||= cur(); const { y, m } = ui.sm; const c = calc(y, m);
  const scanBtn = `<div class="scan-row"><label class="btn primary scan-btn">${ic('camera')} Fă o poză<input type="file" accept="image/*" capture="environment" class="slip-in" hidden></label><label class="btn ghost scan-btn">${ic('up')} Poză sau PDF<input type="file" accept="image/*,application/pdf,.pdf" class="slip-in" hidden></label></div>
    <p class="muted small center">Merge cu poza fluturașului (sau a ecranului), cu o captură de ecran ori cu PDF-ul fluturașului — PDF-ul e citit exact.</p>`;
  if (!c.hasProfile) return `${pageHead('Salariu', 'Calcul pe structura fluturașului')}${monthNav(y, m, 'smonth')}
    ${empty('wallet', 'Scanează un fluturaș', 'Fă o poză fluturașului (sau ecranului cu fluturașul). Completez singur salariul de funcție, gradul, sporurile, reținerile și normele, apoi calculez fiecare lună ca pe fluturaș.', scanBtn)}
    <button class="btn ghost wide" data-act="edit-profile" data-sec="salariu">${ic('pencil')} Completez manual</button>`;
  const pm = shiftMonth(y, m, -1); const prev = calc(pm.y, pm.m);
  const diff = prev.hasProfile && (prev.p.shifts || prev.slip) && (c.p.shifts || c.slip) && prev.card ? (c.card - prev.card) / prev.card * 100 : null;
  const slip = c.slip;
  const hist = [...new Set([...monthsWithData(), ...Object.keys(S.payslips || {})])].sort().slice(-6).map(k => { const [yy, mm] = k.split('-').map(Number); const real = S.payslips?.[k]; return { label: MONTHS[mm - 1].slice(0, 3), value: real?.rest ?? calc(yy, mm - 1).net }; });
  const realCard = slip ? (() => {
    const rows = [['Total brut realizat', slip.brutRealizat, c.brutRealizat], ['Rest de plată', slip.rest, c.net], ['Total pe card', slip.card, c.card]].filter(r => r[1] != null);
    return `<section class="card real"><div class="card-head"><h2>Fluturașul real · ${MONTHS[m]}</h2><span class="pill ok">${ic('check')} scanat</span></div>
      ${rows.map(([l, real, est]) => { const d = Math.round(est - real); return `<div class="il-row"><span>${l}</span><b>${n(real)} lei ${d ? `<em class="dlt ${Math.abs(d) <= 2 ? 'ok' : ''}">${d > 0 ? '+' : ''}${n(d)}</em>` : '<em class="dlt ok">exact</em>'}</b></div>`; }).join('')}
      <p class="muted small">Cifra mică arată diferența calculului meu față de fluturaș.${rows.some(r => Math.abs(r[2] - r[1]) > 2) ? ' Diferențele vin de obicei din orele de noapte sau din orele neacordate plătite în luna asta — le poți corecta mai jos.' : ''}</p></section>`;
  })() : '';
  return `${pageHead('Salariu', 'Calcul pe structura fluturașului')}${monthNav(y, m, 'smonth')}
    <section class="money-card"><div class="mc-anim"></div>
      <span class="mc-l">Îți intră în cont · salariul pe ${MONTHS[m]} ${y}</span>
      <b class="mc-v"><span data-count="${c.card}" data-fmt="lei">0</span> <small>lei</small></b>
      <span class="mc-pay">${ic('cal')} se plătește în ${MONTHS[(m + 1) % 12]}${m === 11 ? ` ${y + 1}` : ''} · ${c.p.shifts ? `calculat din ${c.p.shifts} ture planificate` : 'nu ai ture planificate în luna asta'}</span>
      <div class="mc-row">${diff != null ? `<span class="trend ${diff >= 0 ? 'up' : 'down'}">${ic('trend')} ${diff >= 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')}% față de ${MONTHS[pm.m]}</span>` : ''}<span class="net">Rest de plată <b>${lei(c.net)}</b></span></div>
      <div class="mc-split"><div><span>Rest de plată</span><b>${lei(c.net)}</b></div><div><span>Norme de hrană</span><b>${lei(c.hrana)}</b></div><div><span>Norma de echipare</span><b>${lei(c.echipare)}</b></div></div>
      <div class="mc-split"><div><span>Brut realizat</span><b>${lei(c.brutRealizat)}</b></div><div><span>Contribuții + impozit</span><b>${lei(c.cas + c.cass + c.impozit)}</b></div><div><span>Alte rețineri</span><b>${lei(c.retineri)}</b></div></div>
    </section>
    ${slip ? '' : `<div class="scan-cta"><span>${ic('camera')} Ai fluturașul? Scanează-l și calculul devine exact.</span>${scanBtn}</div>`}
    ${realCard}
    ${precision(c)}
    <section class="card"><div class="card-head"><h2>Weekend și sărbători plătite în ${MONTHS[m]}</h2>${S.whPaid?.[mkey(y, m)] != null ? '<button class="link" data-act="whp-auto">Automat</button>' : '<span class="tag">automat</span>'}</div>
      <div class="ot-row"><button class="ot-step" data-act="whp" data-d="-1" aria-label="Minus o oră">−</button><div class="ot-val"><b>${fmtH(c.p.whPaid)}</b><span>din ${fmtH(c.p.wh)} h · max 60</span></div><button class="ot-step" data-act="whp" data-d="1" aria-label="Plus o oră">+</button>
      <div class="ot-quick">${[8, 12, 24].map(h => `<button data-act="whp" data-d="${h}">+${h} h</button>`).join('')}</div></div>
      <details class="mini-fold"><summary>Cum funcționează</summary><p class="muted small">Calculez singur orele lucrate sâmbăta, duminica și în sărbători (din ture) și le plătesc cu 75%, până la 60 de ore pe lună — pe fluturaș apar ca „Maj. sâmb., dum., sărbători legale/libere neacordate 75%”. Ce trece de 60 h rămâne de recuperat cu timp liber.${c.owedHours > 0 ? ` Ai acum <b>${fmtH(c.owedHours)} h</b> de recuperat.` : ''} Dacă unitatea ți-a plătit alt număr de ore, corectează cu − / +.</p></details></section>
    <section class="card"><div class="card-head"><h2>Venituri</h2><b class="sum">${lei(c.brutRealizat)}</b></div><div class="accs">${c.comp.map((x, i) => acc(x, i)).join('')}</div></section>
    <section class="card"><div class="card-head"><h2>Rețineri</h2><b class="sum neg">− ${lei(c.cas + c.cass + c.impozit + c.retineri)}</b></div><div class="accs">${c.deductions.map((x, i) => acc(x, i, true)).join('')}</div></section>
    ${hist.length > 1 ? `<section class="card"><div class="card-head"><h2>Rest de plată pe luni</h2></div>${line(hist, { color: 'var(--gold)', fmt: v => lei(v) })}</section>` : ''}
    <details class="card legal fold"><summary><h2>Cum calculez</h2></summary><p>${esc(c.ruleset.summary)} Rotunjesc fiecare sumă la leu, ca pe fluturaș.</p><div class="st-legend">${Object.entries(STATUS).map(([k, v]) => `<span class="st st-${k}">${v.label}</span>`).join('')}</div></details>
    ${slip ? scanBtn : ''}
    <div class="btn-row three"><button class="btn ghost" data-act="edit-profile" data-sec="salariu">${ic('pencil')} Date</button><button class="btn ghost" data-act="exp" data-f="pdf" data-what="sal" data-busy="PDF">${ic('pdf')} PDF</button><button class="btn ghost" data-act="exp" data-f="xlsx" data-what="sal" data-busy="Excel">${ic('sheet')} Excel</button></div>`;
}
actions.smonth = el => { ui.sm = shiftMonth(ui.sm.y, ui.sm.m, +el.dataset.d); nav.refresh(+el.dataset.d); };
actions.sacc = el => { const id = el.dataset.id; ui.salOpen[id] = !ui.salOpen[id]; el.closest('.acc').classList.toggle('open', !!ui.salOpen[id]); el.setAttribute('aria-expanded', !!ui.salOpen[id]); };
actions.whp = el => { const k = mkey(ui.sm.y, ui.sm.m); S.whPaid ||= {}; const base = S.whPaid[k] != null ? +S.whPaid[k] : calc(ui.sm.y, ui.sm.m).p.whPaid; S.whPaid[k] = Math.max(0, base + +el.dataset.d); save(); haptic(); nav.refresh(0, true); };
actions['whp-auto'] = () => { delete S.whPaid[mkey(ui.sm.y, ui.sm.m)]; save(); toast('Revin la calculul automat (max. 60 h)'); nav.refresh(0, true); };

/* ── scan ── */
document.addEventListener('change', e => { if (e.target.classList?.contains('slip-in') && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; scan(f); } });
async function scan(file) {
  let prog = { p: 0, label: 'Pregătesc poza' };
  openSheet(() => `<div class="sheet-head"><div><h3>Citesc fluturașul</h3></div></div><div class="sheet-body"><div class="progress"><div class="pg-top"><span>${esc(prog.label)}</span><b>${Math.round(prog.p * 100)}%</b></div><div class="pg-bar"><i style="width:${Math.round(prog.p * 100)}%"></i></div></div><p class="muted small">CNP-ul și numele nu se păstrează. Totul se procesează pe telefon.</p></div>`);
  try {
    const T = await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', 'Tesseract');
    const res = await scanPayslip(file, T, (p, label) => { prog = { p, label }; repaint(); }, loadScript);
    const found = Object.values(res.f || {}).filter(v => v != null).length;
    if (found < 3) throw new Error('Nu am găsit cifrele fluturașului în poză. Încearcă o poză dreaptă, de aproape, cu tot tabelul, sau încarcă PDF-ul.');
    review(res);
  } catch (err) { failed(file, err); }
}
function failed(file, err) {
  openSheet(() => `<div class="sheet-head"><div><h3>Nu am putut citi fluturașul</h3></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body"><div class="note-box warn">${ic('alert')}<span>${esc(err?.message || 'Eroare necunoscută')}</span></div>
    <div class="btn-row"><button class="btn ghost" data-slip="retry">${ic('recover')} Încearcă din nou</button><button class="btn primary" data-slip="manual">${ic('pencil')} Completez manual</button></div></div>`,
  sheet => sheet.addEventListener('click', e => {
    const b = e.target.closest('[data-slip]'); if (!b) return;
    if (b.dataset.slip === 'retry') scan(file); else review({ f: {}, st: {}, sporuri: (S.profile.sporuri || []).map(x => ({ ...x })), checks: [], month: null });
  }));
}
function review(res) {
  const P = S.profile;
  const f = { ...res.f }; const st = { ...res.st };
  for (const [k, pk] of [['hrana', 'hrana'], ['echipare', 'echipare'], ['retineri', 'retineri']]) if (f[k] == null && P[pk]) { f[k] = +P[pk]; st[k] = 'profil'; }
  const sporuri = res.sporuri.map(s => ({ ...s }));
  let month = res.month || mkey(cur().y, cur().m);
  const badge = k => ({ ok: '<span class="rv ok">citit</span>', calc: '<span class="rv calc">calculat</span>', check: '<span class="rv bad">verifică</span>', profil: '<span class="rv calc">din profil</span>' }[st[k]] || '<span class="rv bad">completează</span>');
  const render = () => `<div class="sheet-head"><div><h3>Verifică fluturașul</h3><p class="muted small">Corectează orice cifră greșită, apoi salvează.</p></div><button class="icon-btn" data-act="close" aria-label="Închide">${ic('x')}</button></div>
    <div class="sheet-body">
      <div class="checks">${res.checks.map(([l, ok]) => `<div class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '!'} ${esc(l)}</div>`).join('')}</div>
      <label class="field-l"><span>Luna fluturașului</span><input type="month" class="field" id="rv-month" value="${month}"></label>
      ${FIELDS.map(([k, l]) => `<label class="rv-row"><span>${esc(l)} ${badge(k)}</span><input class="field" inputmode="decimal" data-rk="${k}" value="${f[k] ?? ''}" aria-label="${esc(l)}"></label>`).join('')}
      <div class="sec-label">Sporuri fixe</div>
      ${sporuri.map((s, i) => `<div class="f2"><input class="field" data-si="${i}" data-sk="name" value="${esc(s.name)}" aria-label="Denumire"><input class="field" inputmode="decimal" data-si="${i}" data-sk="amount" value="${s.amount}" aria-label="Sumă"><span></span></div>`).join('') || '<p class="muted small">Niciun spor găsit.</p>'}
      <button class="btn primary wide" data-act="slip-save" data-busy="Salvez">${ic('check')} Salvează și completează profilul</button>
    </div>`;
  openSheet(render, sheet => {
    sheet.addEventListener('input', e => {
      const k = e.target.dataset.rk; if (k) { f[k] = e.target.value === '' ? null : +String(e.target.value).replace(',', '.'); st[k] = 'ok'; }
      const i = e.target.dataset.si; if (i != null) sporuri[+i][e.target.dataset.sk] = e.target.dataset.sk === 'amount' ? +e.target.value : e.target.value;
      if (e.target.id === 'rv-month') month = e.target.value;
    });
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-act="slip-save"]'); if (!b) return;
      busy(b, async () => {
        if (f.rest != null && f.hrana != null && f.echipare != null) f.card = f.rest + f.hrana + f.echipare;
        const keep = Object.fromEntries(FIELDS.map(([k]) => [k, f[k] ?? null]));
        S.payslips ||= {}; S.payslips[month] = { ...keep, sporuri: sporuri.filter(s => s.amount > 0), scanned: Date.now() };
        Object.assign(S.profile, {
          salFunctie: f.salFunctie ?? S.profile.salFunctie, majorareOUG: f.oug ?? S.profile.majorareOUG, salGrad: f.salGrad ?? S.profile.salGrad,
          majorareLunara: f.majLunara ?? S.profile.majorareLunara, retineri: f.retineri ?? S.profile.retineri, deducere: f.deducere ?? S.profile.deducere,
          hrana: f.hrana ?? S.profile.hrana, echipare: f.echipare ?? S.profile.echipare, sporuri: sporuri.filter(s => s.amount > 0),
        });
        if (f.whHours) { S.whPaid ||= {}; S.whPaid[month] = f.whHours; }
        audit(`Fluturaș scanat: ${month}`); save();
      }).then(() => setTimeout(() => {
        closeSheet();
        const planned = monthsWithData().filter(k => k >= month).sort().pop() || monthsWithData().sort().pop();
        const target = planned || month; const [yy, mm] = target.split('-').map(Number); ui.sm = { y: yy, m: mm - 1 };
        const c = calc(yy, mm - 1);
        toast(planned && planned !== month ? `Salariul pe ${MONTHS[mm - 1]}: îți intră ${lei(c.card)}` : 'Fluturaș salvat — profilul e completat');
        nav.refresh(0, true);
      }, 400));
    });
  });
}
