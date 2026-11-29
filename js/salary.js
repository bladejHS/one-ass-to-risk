// Salary engine — modelled on the real police payslip (fluturaș) and versioned rules.
// Every component says where it comes from: your payslip, the law, or an estimate.
import { S } from './store.js';
import { pontaj } from './model.js';

export const STATUS = {
  fluturas: { label: 'Din fluturaș', hint: 'Valoare sau regulă verificată pe fluturașul tău.' },
  confirmat: { label: 'Confirmat', hint: 'Procent din lege, verificat și pe fluturaș.' },
  estimat: { label: 'Estimat', hint: 'Regula e din lege; suma depinde de orele exacte pontate de unitate.' },
  conditionat: { label: 'Condiționat', hint: 'Se plătește doar dacă nu primești timp liber în 90 de zile.' },
  introdus: { label: 'Introdus de tine', hint: 'Valoare completată de tine; aplicația nu o poate verifica.' },
  neconfirmat: { label: 'Neconfirmat', hint: 'Nu am putut verifica; nu intră în total.' },
};

export const RULESETS = [{
  id: 'RO-2026.2', title: 'Regim salarial 2026', validFrom: '2026-01-01', validTo: '2026-12-31', verified: '2026-11-29',
  summary: 'Structura fluturașului de polițist: salariu de funcție (+ majorarea din OUG 26/2024 art. VIII și orele de repaus/sărbători neacordate plătite cu 75%), salariu de grad, sporuri, majorare lunară; contribuții 25% + 10% și impozit 10%. Baza legală: Legea-cadru nr. 153/2017 și Legea nr. 141/2025 pentru 2026.',
  rules: {
    functie: { name: 'Salariu de funcție', status: 'fluturas', formula: 'suma din fluturaș', source: 'Legea-cadru nr. 153/2017, Anexa VI', article: 'salariul de funcție (coeficient × valoare de referință)' },
    oug: { name: 'Majorare cf. art. VIII OUG 26/2024', status: 'fluturas', formula: 'suma din fluturaș (la tine: 16% din salariul de funcție)', source: 'OUG nr. 26/2024', article: 'art. VIII' },
    wh: { name: 'Sâmbete, duminici, sărbători legale/libere neacordate', rate: 0.75, status: 'confirmat', formula: '75% × salariul de funcție ÷ norma lunară × orele lucrate în weekend/sărbători, cel mult 60 de ore pe lună',
      condition: 'Se plătesc până la 60 de ore pe lună (cum se aplică în unitatea ta); orele care trec de 60 se compensează cu timp liber, în 90 de zile.', source: 'Legea nr. 141/2025 · fluturașul tău (75%: 54 ore = 1.019 lei)', article: 'art. XVIII alin. (2), (7)' },
    grad: { name: 'Salariu de grad', status: 'fluturas', formula: 'suma din fluturaș', source: 'Legea-cadru nr. 153/2017, Anexa VI', article: 'salariul gradului profesional' },
    noapte: { name: 'Spor ore de noapte', rate: 0.25, status: 'estimat', formula: '25% × salariul de funcție ÷ norma lunară × ore de noapte (22:00–06:00), din ture cu minimum 3 ore de noapte',
      condition: 'Baza orară se calibrează automat din fluturaș când ai în aplicație și turele lunii respective.', source: 'Legea-cadru nr. 153/2017', article: 'art. 20 alin. (1)' },
    sporuri: { name: 'Sporuri fixe (condiții grele și toxice etc.)', status: 'fluturas', formula: 'sumele din fluturaș', source: 'Legea-cadru nr. 153/2017, Anexa VI', article: 'art. 23, art. 25 (plafon)' },
    majLunara: { name: 'Majorare salariu lunar', status: 'fluturas', formula: 'suma din ultimul fluturaș', source: 'fluturașul tău', article: '—' },
    cas: { name: 'Contribuția individuală la bugetul de stat', rate: 0.25, status: 'confirmat', formula: '25% × total brut realizat', source: 'Codul fiscal · fluturașul tău', article: 'contribuție 25%' },
    cass: { name: 'CASS', rate: 0.10, status: 'confirmat', formula: '10% × total brut realizat', source: 'Codul fiscal · fluturașul tău', article: 'contribuție 10%' },
    impozit: { name: 'Impozit pe venit', rate: 0.10, status: 'confirmat', formula: '10% × (brut realizat − contribuții − deducere personală)', source: 'Codul fiscal · fluturașul tău', article: 'impozit 10%' },
  },
}];
export const ruleset = (y, m) => { const k = `${y}-${String(m + 1).padStart(2, '0')}-15`; return RULESETS.find(r => k >= r.validFrom && k <= r.validTo) || RULESETS[0]; };
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const r0 = Math.round;
const mk = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}`;

/** Lei per night hour: learned from a payslip month whose shifts are in the app, else 25% × (funcție + OUG + grad) ÷ normă. */
export function nightRate(y, m) {
  const P = S.profile; const p = pontaj(y, m); const norm = p.norm.hours || 168;
  for (const [k, f] of Object.entries(S.payslips || {}).sort().reverse()) {
    if (!f.noapte) continue;
    const [yy, mm] = k.split('-').map(Number); const pp = pontaj(yy, mm - 1);
    if (pp.nightEligible >= 8) return { rate: f.noapte / pp.nightEligible, calibrated: k };
  }
  // 25% of the salariu de funcție per hour (same base as the 75% weekend rate on the payslip)
  return { rate: 0.25 * num(P.salFunctie) / norm, calibrated: null };
}

/** Full month calculation, same structure and rounding as the payslip. */
export function calc(y, m) {
  const P = S.profile; const R = ruleset(y, m); const rr = R.rules; const p = pontaj(y, m);
  const norm = p.norm.hours || 168;
  const functie = num(P.salFunctie), oug = num(P.majorareOUG), grad = num(P.salGrad) + num(P.salGradatie);
  const hourlyF = functie / norm;
  const slip = S.payslips?.[mk(y, m)] || null;
  const whHours = p.whPaid;
  const wh = r0(rr.wh.rate * hourlyF * (whHours + p.paidExtra));
  const nr = nightRate(y, m);
  // with no shifts in the app for that month, the scanned payslip is the source for the night bonus
  const noapte = p.nightEligible > 0 ? r0(nr.rate * p.nightEligible) : (slip?.noapte ?? 0);
  const sporuri = (P.sporuri || []).filter(s => num(s.amount) > 0);
  const sporSum = sporuri.reduce((a, s) => a + num(s.amount), 0);
  const majLunara = num(P.majorareLunara);
  const functieTotal = functie + oug + wh;
  const brut = functieTotal + grad + sporSum + noapte;
  const brutRealizat = brut + majLunara;
  const cas = r0(brutRealizat * rr.cas.rate), cass = r0(brutRealizat * rr.cass.rate);
  const deducere = num(P.deducere);
  const venit = Math.max(0, brutRealizat - cas - cass - deducere);
  const impozit = r0(venit * rr.impozit.rate);
  const retineri = num(P.retineri);
  const net = venit - impozit - retineri;
  const hrana = num(P.hrana), echipare = num(P.echipare);
  const comp = [
    { id: 'functie', ...rr.functie, amount: functie },
    { id: 'oug', ...rr.oug, amount: oug },
    { id: 'wh', ...rr.wh, amount: wh, hoursInfo: p.compensable, detail: [['Ore weekend/sărbători lucrate', p.wh], ['Ore plătite (max. 60)', whHours], ['Ore suplimentare plătite', p.paidExtra], ['Ore rămase pentru timp liber', Math.max(0, p.wh - whHours)], ['Salariu de funcție ÷ normă', hourlyF], ['× 75%', rr.wh.rate * hourlyF]] },
    { id: 'grad', ...rr.grad, amount: grad },
    { id: 'sporuri', ...rr.sporuri, amount: sporSum, detail: sporuri.map(s => [s.name || 'Spor', num(s.amount)]) },
    { id: 'noapte', ...rr.noapte, status: nr.calibrated || (!p.nightEligible && slip?.noapte) ? 'fluturas' : 'estimat', amount: noapte, detail: [['Ore de noapte eligibile', p.nightEligible], ['Lei / oră de noapte', nr.rate], ['Calibrat din fluturaș', nr.calibrated ? nr.calibrated : 'nu încă']] },
    { id: 'majLunara', ...rr.majLunara, amount: majLunara },
  ];
  const deductions = [
    { id: 'cas', ...rr.cas, amount: cas }, { id: 'cass', ...rr.cass, amount: cass },
    { id: 'impozit', ...rr.impozit, amount: impozit, detail: [['Venit impozabil', venit], ['Deducere personală', deducere]] },
    { id: 'retineri', name: 'Alte rețineri', status: 'introdus', formula: 'din fluturaș (ex. CAR, cotizații)', source: 'fluturașul tău', article: '—', amount: retineri },
  ];
  return {
    ruleset: R, norm, hourly: hourlyF, p, comp, deductions, slip, nightInfo: nr,
    functieTotal, brut, brutRealizat, cas, cass, venit, impozit, retineri, net, hrana, echipare, card: net + hrana + echipare,
    owedHours: p.compensable, hasProfile: functie > 0,
  };
}
export const lei = v => `${Math.round(v).toLocaleString('ro-RO')} lei`;
