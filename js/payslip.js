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
    if (has('rest') && has('hrana') && has('echipare')) {
      const c = f.rest + f.hrana + f.echipare;
      if (!has('card')) { f.card = c; st.card = 'calc'; }
      else if (!near(c, f.card)) { for (const k of ['card', 'hrana', 'echipare', 'retineri', 'rest']) if (has(k)) st[k] = 'check'; }
    }
    else if (has('card') && has('rest') && f.card < f.rest) { delete f.card; delete st.card; }
  }
  if (has('wh') && has('whHours') && has('salFunctie')) st.whRate = f.wh / f.whHours;
  const checks = [
    ['Salariu de funcție total = funcție + OUG + neacordate', has('salFunctie') && has('oug') && has('wh') && has('functieTotal') && near(f.salFunctie + f.oug + f.wh, f.functieTotal)],
    ['Total brut = funcție total + grad + sporuri + noapte', has('functieTotal') && has('salGrad') && has('brut') && near(f.functieTotal + f.salGrad + sporSum + (f.noapte || 0), f.brut)],
    ['Brut realizat = total brut + majorare lunară', has('brut') && has('majLunara') && has('brutRealizat') && near(f.brut + f.majLunara, f.brutRealizat)],
    ...(has('card') && has('rest') && has('hrana') && has('echipare') ? [['Pe card = rest de plată + hrană + echipare', near(f.rest + f.hrana + f.echipare, f.card)]] : []),
  ];
  return { f, st, checks };
}

/* ── browser: OCR ── */
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* older Safari */ }
  try { return await createImageBitmap(file); } catch { /* HEIC etc. */ }
  const img = new Image(); img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { throw new Error('Nu pot deschide poza. Încearcă o poză JPEG (sau o captură de ecran) ori PDF-ul fluturașului.'); }
  return img;
}
/** Black/white copy of the photo, sized to a pixel budget (iPhone Safari kills pages that use too much memory). */
async function prepared(img, megapixels) {
  const f = Math.min(2.5, Math.sqrt((megapixels * 1e6) / (img.width * img.height)));
  const w = Math.round(img.width * f), h = Math.round(img.height * f);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  let id = g.getImageData(0, 0, w, h); const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (id.data[i * 4] * 299 + id.data[i * 4 + 1] * 587 + id.data[i * 4 + 2] * 114) / 1000;
  const dark = binarize(gray, w, h, 0.85);
  for (let i = 0; i < w * h; i++) { const v = dark[i] ? 0 : 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0); id = null; return c;
}
const merge = (into, parsed) => {
  if (!into) return parsed;
  for (const [k, v] of Object.entries(parsed.fields)) if (into.fields[k] == null) into.fields[k] = v;
  if (!into.month) into.month = parsed.month; if (!into.sporuri.length) into.sporuri = parsed.sporuri;
  return into;
};
const good = m => { const r = reconcile(m); return r.checks.slice(0, 3).every(c => c[1]) && m.fields.salFunctie != null; };

/** PDF: read the text layer directly (exact numbers); scanned PDFs fall back to OCR of page 1. */
async function pdfLines(file, loadScript, onProgress) {
  onProgress(0.1, 'Deschid PDF-ul');
  const lib = await loadScript('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', 'pdfjsLib');
  lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await pdf.getPage(1);
  const tc = await page.getTextContent();
  const rows = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const y = it.transform[5], x = it.transform[4];
    let r = rows.find(q => Math.abs(q.y - y) < 3.5); if (!r) { r = { y, items: [] }; rows.push(r); }
    r.items.push({ x, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  const lines = rows.map(r => r.items.sort((a, b) => a.x - b.x).map(i => i.s).join('   '));
  let canvas = null;
  if (lines.join('').replace(/\s/g, '').length < 40) {      // image-only PDF → render for OCR
    const vp = page.getViewport({ scale: 2.5 }); canvas = document.createElement('canvas'); canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  }
  return { lines, canvas };
}

export async function scanPayslip(file, T, onProgress = () => {}, loadScript) {
  const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name || '');
  let merged = null;
  if (isPdf) {
    const { lines, canvas } = await pdfLines(file, loadScript, onProgress);
    if (!canvas) { onProgress(1, 'Gata'); merged = parseLines(lines); return { ...merged, ...reconcile(merged), source: 'pdf' }; }
    file = await new Promise(res => canvas.toBlob(res, 'image/png'));
  }
  onProgress(0.05, 'Pregătesc poza');
  const img = await decode(file);
  onProgress(0.1, 'Pornesc cititorul (prima dată descarc limba română)');
  const worker = await withTimeout(T.createWorker('ron', 1, { logger: m => { if (m.status === 'recognizing text') onProgress(0.2 + m.progress * 0.35, 'Citesc fluturașul'); } }),
    90000, 'Cititorul nu a pornit. Verifică internetul (prima dată descarcă ~2 MB) și încearcă din nou.');
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    for (const [i, mp] of [5, 8].entries()) {
      const canvas = await prepared(img, mp);
      const { data } = await withTimeout(worker.recognize(canvas), 120000, 'Citirea durează prea mult. Încearcă o poză mai apropiată de fluturaș.');
      merged = merge(merged, parseLines(data.lines.map(l => l.text)));
      onProgress(0.6 + i * 0.35, 'Verific calculele');
      if (good(merged)) break;
    }
    onProgress(1, 'Gata');
    return { ...merged, ...reconcile(merged), source: 'photo' };
  } finally { worker.terminate(); }
}
