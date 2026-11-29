// Salary engine — versioned rules with source, article, condition, validity and certainty.
// Nothing here is invented: rates come from the cited articles; amounts that depend on how your
// unit applies them are marked "estimat"; anything you type yourself is marked "introdus de tine".
import { S } from './store.js';
import { pontaj } from './model.js';

export const STATUS = {
  confirmat: { label: 'Confirmat', hint: 'Procent/regulă din textul legii citate.' },
  estimat: { label: 'Estimat', hint: 'Regula e din lege, dar suma depinde de cum o aplică unitatea ta (bază, normă, aprobări).' },
  conditionat: { label: 'Condiționat', hint: 'Se plătește doar în condițiile din lege — altfel primești timp liber, nu bani.' },
  introdus: { label: 'Introdus de tine', hint: 'Valoare completată de tine în profil. Aplicația nu o poate verifica.' },
  neconfirmat: { label: 'Neconfirmat', hint: 'Nu am putut verifica sursa oficială; nu intră în total.' },
};

export const RULESETS = [{
  id: 'RO-2026.1',
  title: 'Regim salarial 2026',
  validFrom: '2026-01-01', validTo: '2026-12-31',
  verified: '2026-11-29',
  summary: 'Legea-cadru nr. 153/2017 (art. 20, 21, 25) cu derogările din Legea nr. 141/2025 (art. XVI–XVIII, XX) pentru anul 2026.',
  rules: [
    { id: 'baza', name: 'Salariu de bază', status: 'introdus', formula: 'salariu de funcție + salariu de grad + gradație',
      condition: 'Valorile din fluturașul tău. În 2026 salariile de bază rămân la nivelul din decembrie 2025.',
      source: 'Legea nr. 141/2025', article: 'art. XVI alin. (1)' },
    { id: 'noapte', name: 'Spor pentru munca de noapte', rate: 0.25, status: 'estimat',
      formula: '25% × salariul de bază × ore de noapte eligibile ÷ norma lunară de ore',
      condition: 'Ore lucrate între 22:00 și 06:00, dacă în tură sunt cel puțin 3 ore de noapte. Proporționalizarea pe ore este o estimare.',
      source: 'Legea-cadru nr. 153/2017', article: 'art. 20 alin. (1)' },
    { id: 'weekend', name: 'Muncă în zile de repaus / weekend', rate: 1.0, status: 'conditionat',
      formula: 'implicit: timp liber egal cu orele lucrate, în 90 de zile; plată 100% din salariul orar doar pentru orele marcate „plătite”',
      condition: 'Pentru polițiști, în 2026 se acordă drepturile din decembrie 2025: întâi timp liber în 90 de zile; plata se face doar dacă nu s-a compensat și cu aprobarea ordonatorului ierarhic superior.',
      source: 'Legea nr. 141/2025 · Legea-cadru nr. 153/2017', article: 'art. XVIII alin. (2), (7) · art. 21 alin. (1), (3)' },
    { id: 'sarbatori', name: 'Muncă în sărbători legale', rate: 1.0, status: 'conditionat',
      formula: 'implicit: timp liber în 90 de zile; plată 100% doar pentru orele marcate „plătite”',
      condition: 'Aceeași regulă ca la zilele de repaus. Nu primești și timp liber, și bani pentru aceleași ore.',
      source: 'Legea nr. 141/2025 · Legea-cadru nr. 153/2017', article: 'art. XVIII alin. (2) · art. 21 alin. (3)' },
    { id: 'suplimentare', name: 'Ore suplimentare', rate: 0.75, status: 'conditionat',
      formula: 'implicit: timp liber în 90 de zile; plată 75% din salariul orar doar pentru orele marcate „plătite”',
      condition: 'Munca suplimentară trebuie dispusă în scris de șef; maximum 360 de ore pe an.',
      source: 'Legea-cadru nr. 153/2017 · Legea nr. 141/2025', article: 'art. 21 alin. (2), (4) · art. XVIII alin. (2)' },
    { id: 'alte', name: 'Alte sporuri (condiții de muncă, risc, suprasolicitare neuropsihică etc.)', status: 'introdus',
      formula: 'sumele lunare din fluturașul tău',
      condition: 'Procentele din Anexa VI nu au putut fi verificate aici; aplicația folosește doar sumele introduse de tine. În 2026 sporurile rămân cel mult la nivelul din decembrie 2025.',
      source: 'Legea-cadru nr. 153/2017 Anexa VI · Legea nr. 141/2025', article: 'art. 25 (plafon) · art. XVII' },
    { id: 'retineri', name: 'Rețineri', status: 'introdus', formula: 'suma introdusă de tine',
      condition: 'Aplicația nu calculează impozite și contribuții; dacă știi reținerile, scrie-le în profil ca să vezi un net estimat.',
      source: '—', article: '—' },
  ],
}];
export const ruleset = (y, m) => { const k = `${y}-${String(m + 1).padStart(2, '0')}-15`; return RULESETS.find(r => k >= r.validFrom && k <= r.validTo) || RULESETS[0]; };

const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Full calculation for a month. */
export function calc(y, m) {
  const P = S.profile; const R = ruleset(y, m); const p = pontaj(y, m);
  const rule = id => R.rules.find(r => r.id === id);
  const base = num(P.salFunctie) + num(P.salGrad) + num(P.salGradatie);
  const norm = p.norm.hours || 168;
  const hourly = base / norm;
  const extras = (P.sporuri || []).filter(s => num(s.amount) > 0);
  const comp = [];
  comp.push({ ...rule('baza'), amount: base, detail: [['Salariu de funcție', num(P.salFunctie)], ['Salariu de grad', num(P.salGrad)], ['Gradație', num(P.salGradatie)]] });
  comp.push({ ...rule('noapte'), amount: rule('noapte').rate * hourly * p.nightEligible,
    detail: [['Ore de noapte în luna aceasta', p.night], ['Ore eligibile (≥ 3 h/tură)', p.nightEligible], ['Norma lunară', norm], ['Salariu orar', hourly]] });
  comp.push({ ...rule('weekend'), amount: rule('weekend').rate * hourly * p.paidWeekend, hoursInfo: p.weekend,
    detail: [['Ore în weekend', p.weekend], ['Marcate „plătite”', p.paidWeekend], ['Salariu orar', hourly]] });
  comp.push({ ...rule('sarbatori'), amount: rule('sarbatori').rate * hourly * p.paidHoliday, hoursInfo: p.holiday,
    detail: [['Ore în sărbători legale', p.holiday], ['Marcate „plătite”', p.paidHoliday], ['Salariu orar', hourly]] });
  comp.push({ ...rule('suplimentare'), hoursInfo: p.extra, amount: rule('suplimentare').rate * hourly * p.paidExtra,
    detail: [['Ore suplimentare', p.extra], ['Marcate „plătite”', p.paidExtra], ['Rămase de compensat cu timp liber', Math.max(0, p.extra - p.paidExtra)]] });
  const otherSum = extras.reduce((a, s) => a + num(s.amount), 0);
  comp.push({ ...rule('alte'), amount: otherSum, detail: extras.map(s => [s.name || 'Spor', num(s.amount)]) });
  const brut = comp.reduce((a, c) => a + c.amount, 0);
  const ret = num(P.retineri);
  return {
    ruleset: R, base, hourly, norm, p, comp, brut,
    retineri: ret || null, net: ret ? brut - ret : null,
    owedHours: p.compensable, hasProfile: base > 0,
  };
}
export const lei = v => `${Math.round(v).toLocaleString('ro-RO')} lei`;
