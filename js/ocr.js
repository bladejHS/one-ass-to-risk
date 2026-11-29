// Photo → table rows. OCR (Tesseract.js, loaded only when needed) gives words with boxes;
// wordsToRows() rebuilds the planning table: day-number header → columns, name on the left → row label.
import { fold } from './parse.js';

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const isDay = t => /^\d{1,2}$/.test(t) && +t >= 1 && +t <= 31;

function clusterY(ws, tol, key = 'y') {
  const sorted = [...ws].sort((a, b) => a[key] - b[key]);
  const bands = [];
  for (const w of sorted) {
    const b = bands[bands.length - 1];
    if (b && Math.abs(w[key] - b.yc) <= tol) { b.ws.push(w); b.yc = b.ws.reduce((s, x) => s + x[key], 0) / b.ws.length; }
    else bands.push({ ws: [w], yc: w[key] });
  }
  return bands;
}

/** Find the row of day numbers 1…31 by chaining 1→2→3… left to right (works on tilted photos). */
function findDayHeader(W, medH) {
  const ints = W.filter(w => isDay(w.t)).sort((a, c) => a.x - c.x);
  let best = null;
  for (const start of ints) {
    if (+start.t > 3) continue;
    const chain = [start]; let cur = start, slope = 0;
    for (;;) {
      let next = null;
      for (const w of ints) {
        const dv = +w.t - +cur.t;
        if (w.x <= cur.x || dv < 1 || dv > 6) continue;
        if (w.x - cur.x > dv * medH * 7) continue;
        if (Math.abs(w.y - (cur.y + slope * (w.x - cur.x))) > medH * 0.75) continue;
        if (!next || +w.t < +next.t || (+w.t === +next.t && w.x < next.x)) next = w;
      }
      if (!next) break;
      chain.push(next); cur = next;
      if (chain.length >= 3) { const f = chain[0]; slope = (cur.y - f.y) / ((cur.x - f.x) || 1); }
    }
    if (chain.length >= 12 && (!best || chain.length > best.length)) best = chain;
  }
  if (!best) return null;
  // linear fits: x = a + b·day  (fills missing days), y = c + slope·x  (photo tilt)
  const n = best.length;
  const dx = best.map(w => +w.t), xs = best.map(w => w.x), ys = best.map(w => w.y);
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const md = mean(dx), mx = mean(xs), my = mean(ys);
  let num = 0, den = 0, num2 = 0, den2 = 0;
  for (let i = 0; i < n; i++) { num += (dx[i] - md) * (xs[i] - mx); den += (dx[i] - md) ** 2; num2 += (xs[i] - mx) * (ys[i] - my); den2 += (xs[i] - mx) ** 2; }
  const b = num / den, a = mx - b * md;
  const slope = den2 ? num2 / den2 : 0;
  const maxDay = Math.max(...dx) >= 28 ? Math.max(...dx) : 31;
  const colX = {};
  for (let d = 1; d <= maxDay; d++) { const w = best.find(x => +x.t === d); colX[d] = w ? w.x : a + b * d; }
  return { colX, slope, spacing: Math.abs(b), maxDay, set: new Set(best) };
}

const codeLike = t => /\d/.test(t) || t.length <= 2 || ['CURS', 'LIBER', 'CO.', 'CM.'].includes(fold(t).toUpperCase());

/** words: [{text, x0, y0, x1, y1}] → rows of strings, first row = header ['', '1', … '31'] */
function splitBars(words) {
  const out = [];
  for (const w of words) {
    const parts = String(w.text || '').split(/[|¦]+/);
    if (parts.length < 2) { out.push(w); continue; }
    const total = parts.reduce((a, p) => a + p.length, 0) || 1; let x = w.x0; const wd = w.x1 - w.x0;
    for (const part of parts) { const pw = wd * part.length / total; if (part.trim()) out.push({ ...w, text: part, x0: x, x1: x + pw }); x += pw; }
  }
  return out;
}

const CODE_RE = /CURS|CO|CM|S[1-3IL]|\d{1,2}[-:]\d{1,2}|[ZNLD]|\d/g;
/** "COS1" spanning two cells → "CO" + "S1" placed at their share of the box. */
function splitMerged(w, spacing) {
  const t = fold(w.t).toUpperCase();
  if (w.x1 - w.x0 < spacing * 0.9 || t.length < 2) return [w];
  const parts = [...t.matchAll(CODE_RE)];
  if (parts.reduce((a, m) => a + m[0].length, 0) < t.length * 0.8 || parts.length < 2) return [w];
  const wd = w.x1 - w.x0;
  return parts.map(m => { const x0 = w.x0 + wd * m.index / t.length, x1 = w.x0 + wd * (m.index + m[0].length) / t.length; return { ...w, t: m[0], x0, x1, x: (x0 + x1) / 2 }; });
}
/** Typical OCR slips on shift codes. */
export function fixCode(t) {
  const u = fold(t).toUpperCase().replace(/[.,;:'"`~]+$/, '');
  if (/^[5S$][1IL!|]$/.test(u)) return 'S1';
  if (/^[5S$][2Z]$/.test(u)) return 'S2';
  if (/^[5S$]3$/.test(u)) return 'S3';
  if (/^(C0|0O|OO|CQ|C°|GO|CD)$/.test(u)) return 'CO';
  if (/^(OM|CN|GM|CH|C\.M)$/.test(u)) return 'CM';
  if (u === 'I' || u === 'T' || u === '!') return '1';
  return t;
}

export function wordsToRows(words) {
  words = splitBars(words);
  const W = words.map(w => ({ t: String(w.text || '').trim().replace(/^[|[\](){}]+|[|[\](){}]+$/g, ''), x: (w.x0 + w.x1) / 2, y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0, x0: w.x0, x1: w.x1 }))
    .filter(w => w.t && !/^[|_—–\-.,:;'"`~]+$/.test(w.t) || w.t === '-');
  if (!W.length) return [];
  const medH = median(W.map(w => w.h)) || 10;
  const hdr = findDayHeader(W, medH);
  const slope = hdr ? hdr.slope : 0;
  W.forEach(w => { w.ys = w.y - slope * w.x; });
  const bands = clusterY(W.filter(w => !hdr || !hdr.set.has(w)), medH * 0.62, 'ys');
  const rows = [];
  if (hdr) {
    const days = Array.from({ length: hdr.maxDay }, (_, i) => i + 1);
    rows.push(['', ...days.map(String)]);
    const left = hdr.colX[1] - hdr.spacing * 0.6;
    for (const b of bands) {
      const ws = b.ws.sort((a, c) => a.x - c.x);
      const label = ws.filter(w => w.x1 < left + hdr.spacing * 0.2 && w.x < left).map(w => w.t).join(' ');
      const cells = days.map(() => '');
      for (const w of ws.flatMap(x => (x.x < left ? [] : splitMerged(x, hdr.spacing)))) {
        w.t = fixCode(w.t);
        let bestD = 0, bestDist = Infinity;
        for (const d of days) { const dist = Math.abs(w.x - hdr.colX[d]); if (dist < bestDist) { bestDist = dist; bestD = d; } }
        if (bestDist <= hdr.spacing * 0.62) cells[bestD - 1] = cells[bestD - 1] ? `${cells[bestD - 1]} ${w.t}` : w.t;
      }
      rows.push([label, ...cells]);
    }
    return rows;
  }
  // no header: name words first, then the shifts in order
  let max = 0;
  const body = bands.map(b => {
    const ws = b.ws.sort((a, c) => a.x - c.x).map(w => w.t);
    let i = 0; while (i < ws.length && !codeLike(ws[i])) i++;
    const toks = ws.slice(i); max = Math.max(max, toks.length);
    return [ws.slice(0, i).join(' '), ...toks];
  });
  max = Math.min(31, max);
  return [['', ...Array.from({ length: max }, (_, i) => String(i + 1))], ...body.map(r => r.slice(0, max + 1))];
}

/* ───── browser part ───── */
let loading = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    s.onload = () => res(window.Tesseract); s.onerror = () => { loading = null; rej(new Error('Nu am putut încărca cititorul de poze (ai internet?)')); };
    document.head.appendChild(s);
  });
  return loading;
}

async function prepare(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  let img = bmp;
  if (!img) { img = new Image(); img.src = URL.createObjectURL(file); await img.decode(); }
  const w0 = img.width, h0 = img.height;
  const scale = Math.min(3, Math.max(1, 2600 / Math.max(w0, h0)));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * scale); c.height = Math.round(h0 * scale);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.filter = 'grayscale(1)';
  g.drawImage(img, 0, 0, c.width, c.height);
  g.filter = 'none';
  const id = g.getImageData(0, 0, c.width, c.height);
  cleanTable(id.data, c.width, c.height);
  g.putImageData(id, 0, 0);
  return c;
}

/** Adaptive black/white + erase the table's grid lines, so each cell's text stands alone. */
export function cleanTable(px, w, h) {
  const n = w * h;
  const gray = new Uint8Array(n);
  for (let i = 0; i < n; i++) gray[i] = px[i * 4];
  // integral image for local mean (uneven light in phone photos)
  const W1 = w + 1;
  const I = new Uint32Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; }
  }
  const r = Math.max(8, Math.round(Math.max(w, h) / 70));
  const dark = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      dark[y * w + x] = gray[y * w + x] < mean * 0.82 ? 1 : 0;
    }
  }
  // long runs = grid lines
  const Lv = Math.max(28, Math.round(Math.max(w, h) / 48)), Lh = Math.max(50, Math.round(w / 26));
  const line = new Uint8Array(n);
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0; y <= h; y++) {
      if (y < h && dark[y * w + x]) run++;
      else { if (run >= Lv) for (let k = y - run; k < y; k++) { line[k * w + x] = 1; if (x > 0) line[k * w + x - 1] = 1; if (x < w - 1) line[k * w + x + 1] = 1; } run = 0; }
    }
  }
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x <= w; x++) {
      if (x < w && dark[y * w + x]) run++;
      else { if (run >= Lh) for (let k = x - run; k < x; k++) { line[y * w + k] = 1; if (y > 0) line[(y - 1) * w + k] = 1; if (y < h - 1) line[(y + 1) * w + k] = 1; } run = 0; }
    }
  }
  for (let i = 0; i < n; i++) {
    const v = dark[i] && !line[i] ? 0 : 255;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255;
  }
}

/** file → rows (string[][]). onProgress(0…1, label) */
export async function photoToRows(file, onProgress = () => {}) {
  onProgress(0.02, 'Pregătesc poza');
  const [T, canvas] = await Promise.all([loadTesseract(), prepare(file)]);
  onProgress(0.08, 'Pornesc cititorul');
  const worker = await T.createWorker('ron', 1, {
    logger: m => { if (m.status === 'recognizing text') onProgress(0.15 + m.progress * 0.83, 'Citesc tabelul'); else if (/load/.test(m.status)) onProgress(0.1, 'Descarc limba română (o singură dată)'); },
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: '11',
      preserve_interword_spaces: '1',
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzĂÂÎȘȚăâîșțŞŢşţ0123456789-:. ',
    });
    const { data } = await worker.recognize(canvas);
    const words = (data.words || []).map(w => ({ text: w.text, ...w.bbox }));
    onProgress(1, 'Gata');
    return wordsToRows(words);
  } finally { worker.terminate(); }
}
