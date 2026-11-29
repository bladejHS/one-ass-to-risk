// Payslip (fluturaș) reader: OCR of a photo → fields → arithmetic cross-checks.
// The CNP and the name are never kept. Pure parsing functions are testable in Node.
import { binarize } from './grid.js';

const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];

export const FIELDS = [
  ['functieTotal', 'Salariu de funcție (total)'], ['salFunctie', 'Salariu de funcție'], ['wh', 'Sâmb./dum./sărbători neacordate'], ['whHours', 'Ore neacordate plătite'],
  ['oug', 'Majorare art. VIII OUG 26/2024'], ['salGrad', 'Salariu de grad'], ['noapte', 'Ore de noapte'], ['brut', 'Total brut'], ['majLunara', 'Majorare salariu lunar'],
  ['brutRealizat', 'Total brut realizat'], ['cas', 'Contribuția la bugetul de stat (25%)'], ['cass', 'CASS (10%)'], ['deducere', 'Deducere personală'], ['venit', 'Venit impozabil'],
  ['impozit', 'Total impozit'], ['retineri', 'Total rețineri'], ['rest', 'Rest de plată'], ['hrana', 'Norme de hrană'], ['echipare', 'Norma de echipare'], ['card', 'Total pe card'],
];
const RULES = [
  ['functieTotal', /salar\w*\s+de\s+func\w*\s*\(?\s*total/],
  ['wh', /(samb|dum\.|neacord|sarbator)/],
  ['oug', /(oug|majorare\s*cf|art\.?\s*viii)/],
  ['brutRealizat', /brut\s*real/],
  ['majLunara', /majorare\s*salar\w*\s*lun/],
  ['brut', /total\s*brut/],
  ['salGrad', /salar\w*\s*de\s*grad/],
  ['salFunctie', /salar\w*\s*de\s*func/],
  ['noapte', /ore\s*de\s*noapt/],
  ['cas', /(ontrib|bugetul\s*de\s*stat)/],
  ['cass', /\b[ct]a[s5]{2}\b/],
  ['deducere', /deducere/],
  ['venit', /ven.?.?t\s*impoz/],
  ['impozit', /tota.?\s*impoz/],
  ['retineri', /tota.?\s*re[tț]in/],
  ['rest', /rest\s*\S*\s*p.?.?ta/],
  ['hrana', /norm\w*\s*de\s*hran/],
  ['echipare', /echipar/],
  ['card', /(drepturi|pe\s*card)/],
];
const lastNumber = line => {
  const m = String(line).replace(/\b\d{13}\b/g, '').match(/(\d{1,3}(?:[.\s]\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)\s*[^\d]{0,3}$/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(/\s|\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

/** OCR lines → raw fields (no checks yet). */
export function parseLines(lines) {
  const f = {}; const sporuri = []; let inSpor = false; let month = null;
  for (const raw of lines) {
    const line = String(raw).trim(); if (!line) continue;
    const t = fold(line);
    if (/\bcnp\b/.test(t)) continue;                                   // never keep the CNP
    const mo = MONTHS.findIndex(x => t.includes(x)); const yr = t.match(/\b(20\d\d)\b/);
    if (mo >= 0 && yr && month == null) month = `${yr[1]}-${String(mo + 1).padStart(2, '0')}`;
    if (/sporuri|indemniza/.test(t) && !/\d{2}/.test(t)) { inSpor = true; continue; }
    const v = lastNumber(line);
    let key = null;
    for (const [k, re] of RULES) if (re.test(t)) { key = k; break; }
    if (key === 'brut' || key === 'brutRealizat') inSpor = false;
    if (key === 'wh') { const h = t.match(/(\d{1,3})\s*o\s*r\s*e|(\d{1,3})\s*re\b/); if (h) f.whHours = +(h[1] || h[2]); const pc = t.match(/(\d{2,3})\s*%/); if (pc) f.whPct = +pc[1]; }
    if (key && v != null && f[key] == null) { f[key] = v; continue; }
    if (!key && inSpor && v != null && /[a-z]{4}/.test(t)) {
      const name = line.replace(/[-–•.\s]*$/, '').replace(/\s*\d[\d.,\s]*[^\d]{0,3}$/, '').replace(/^[^a-zA-ZăâîșțĂÂÎȘȚ]+/, '').trim();
      sporuri.push({ name: name.charAt(0).toUpperCase() + name.slice(1), amount: v });
    }
  }
  if (f.noapte != null) sporuri.splice(0, 0); // night is its own field
  return { fields: f, sporuri, month };
}

/** Arithmetic of the payslip: fills what OCR missed and flags what doesn't add up. */
export function reconcile({ fields, sporuri }) {
  const f = { ...fields }; const st = {};
  const has = k => f[k] != null && Number.isFinite(f[k]);
  const set = (k, v, how) => { if (!has(k) || st[k] === 'check') { f[k] = Math.round(v); st[k] = how; } };
  const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;
  for (const k of Object.keys(f)) st[k] = 'ok';
  const sporSum = sporuri.reduce((a, s) => a + s.amount, 0);
  // salariu de funcție (total) = funcție + OUG + neacordate
  if (has('salFunctie') && has('oug') && has('wh')) {
    const tot = f.salFunctie + f.oug + f.wh;
    if (!has('functieTotal')) set('functieTotal', tot, 'calc'); else if (!near(tot, f.functieTotal)) st.functieTotal = 'check';
  }
  if (has('functieTotal') && has('salGrad')) {
    const b = f.functieTotal + f.salGrad + sporSum + (f.noapte || 0);
    if (!has('brut')) set('brut', b, 'calc');
    else if (!near(b, f.brut)) {
      // the night line is the one OCR misses most; the totals agree with each other, so derive it
      const nightFromTotal = f.brut - f.functieTotal - f.salGrad - sporSum;
      if (nightFromTotal >= 0 && (!has('brutRealizat') || !has('majLunara') || near(f.brut + f.majLunara, f.brutRealizat))) { f.noapte = nightFromTotal; st.noapte = 'calc'; }
      else st.brut = 'check';
    }
  }
  if (has('brut') && has('majLunara')) { const br = f.brut + f.majLunara; if (!has('brutRealizat') || !near(br, f.brutRealizat)) { if (has('brutRealizat')) st.brutRealizat = 'check'; set('brutRealizat', br, 'calc'); } }
  if (has('brutRealizat')) {
    const cas = Math.round(f.brutRealizat * 0.25), cass = Math.round(f.brutRealizat * 0.10);
    if (!has('cas') || !near(cas, f.cas, 1)) { f.cas = cas; st.cas = 'calc'; }
    if (!has('cass') || !near(cass, f.cass, 1)) { f.cass = cass; st.cass = 'calc'; }
    if (!has('deducere')) { f.deducere = 0; st.deducere = 'calc'; }
    const venit = f.brutRealizat - f.cas - f.cass - f.deducere;
    if (!has('venit') || !near(venit, f.venit, 1)) { f.venit = venit; st.venit = 'calc'; }
    const imp = Math.round(f.venit * 0.10);
    if (!has('impozit') || !near(imp, f.impozit, 1)) { f.impozit = imp; st.impozit = 'calc'; }
    if (has('rest') && !has('retineri')) { const r = f.venit - f.impozit - f.rest; if (r >= 0 && r < f.venit * 0.5) set('retineri', r, 'calc'); else st.rest = 'check'; }
    if (has('retineri') && (!has('rest') || !near(f.venit - f.impozit - f.retineri, f.rest))) { const r = f.venit - f.impozit - f.retineri; if (has('rest')) st.rest = 'check'; f.rest = r; st.rest = st.rest === 'check' ? 'calc' : 'calc'; }
    if (has('rest') && has('hrana') && has('echipare')) { const c = f.rest + f.hrana + f.echipare; if (!has('card') || !near(c, f.card)) { f.card = c; st.card = 'calc'; } }
    else if (has('card') && has('rest') && f.card < f.rest) { delete f.card; delete st.card; }
  }
  if (has('wh') && has('whHours') && has('salFunctie')) st.whRate = f.wh / f.whHours;
  const checks = [
    ['Salariu de funcție total = funcție + OUG + neacordate', has('salFunctie') && has('oug') && has('wh') && has('functieTotal') && near(f.salFunctie + f.oug + f.wh, f.functieTotal)],
    ['Total brut = funcție total + grad + sporuri + noapte', has('functieTotal') && has('salGrad') && has('brut') && near(f.functieTotal + f.salGrad + sporSum + (f.noapte || 0), f.brut)],
    ['Brut realizat = total brut + majorare lunară', has('brut') && has('majLunara') && has('brutRealizat') && near(f.brut + f.majLunara, f.brutRealizat)],
  ];
  return { f, st, checks };
}

/* ── browser: OCR ── */
async function grayOf(file, width) {
  let img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!img) { img = new Image(); img.src = URL.createObjectURL(file); await img.decode(); }
  const f = width / img.width; const w = Math.round(img.width * f), h = Math.round(img.height * f);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = 'blur(0.6px)'; g.drawImage(img, 0, 0, w, h); g.filter = 'none';
  const px = g.getImageData(0, 0, w, h).data; const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  const dark = binarize(gray, w, h, 0.85);
  const id = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = dark[i] ? 0 : 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0); return c;
}
export async function scanPayslip(file, T, onProgress = () => {}) {
  onProgress(0.05, 'Pregătesc poza');
  const worker = await T.createWorker('ron', 1, { logger: m => { if (m.status === 'recognizing text') onProgress(0.15 + m.progress * 0.4, 'Citesc fluturașul'); } });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    let merged = null;
    for (const [i, width] of [2400, 3000].entries()) {
      const canvas = await grayOf(file, width);
      const { data } = await worker.recognize(canvas);
      const parsed = parseLines(data.lines.map(l => l.text));
      if (!merged) merged = parsed; else { for (const [k, v] of Object.entries(parsed.fields)) if (merged.fields[k] == null) merged.fields[k] = v; if (!merged.month) merged.month = parsed.month; if (!merged.sporuri.length) merged.sporuri = parsed.sporuri; }
      const r = reconcile(merged);
      onProgress(0.55 + i * 0.4, 'Verific calculele');
      if (r.checks.every(c => c[1]) && merged.fields.retineri != null && merged.fields.hrana != null) break;
    }
    onProgress(1, 'Gata');
    return { ...merged, ...reconcile(merged) };
  } finally { worker.terminate(); }
}
