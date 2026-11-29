// Photo → table rows. OCR (Tesseract.js, loaded only when needed) gives words with boxes;
// wordsToRows() rebuilds the planning table: day-number header → columns, name on the left → row label.
import { fold } from './parse.js';
import { readTable } from './grid.js';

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

async function loadGray(file, maxSide = 2400) {
  let img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!img) { img = new Image(); img.src = URL.createObjectURL(file); await img.decode(); }
  const f = Math.min(2, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * f), h = Math.round(img.height * f);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  return { gray, w, h };
}
function grayCanvas(buf, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); const id = g.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { const v = buf[i]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0); return c;
}
/** A crop of the straightened photo as a data URL (to show the user what was read). */
export function cropURL(geo, x0, y0, x1, y1, scale = 1) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(geo.w, Math.ceil(x1)); y1 = Math.min(geo.h, Math.ceil(y1));
  const W = Math.max(1, Math.round((x1 - x0) * scale)), H = Math.max(1, Math.round((y1 - y0) * scale)), b = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) b[y * W + x] = geo.g[(y0 + Math.floor(y / scale)) * geo.w + x0 + Math.floor(x / scale)];
  return grayCanvas(b, W, H).toDataURL('image/jpeg', 0.85);
}

/** file → { rows (string[][]), geo }. onProgress(0…1, label) */
export async function photoToTable(file, onProgress = () => {}) {
  onProgress(0.02, 'Pregătesc poza');
  const [T, img] = await Promise.all([loadTesseract(), loadGray(file)]);
  onProgress(0.06, 'Pornesc cititorul');
  let base = 0, span = 1;
  const worker = await T.createWorker('ron', 1, {
    logger: m => { if (/load/.test(m.status) && m.progress < 1) onProgress(0.08, 'Descarc limba română (o singură dată)'); },
  });
  try {
    const ocr = async (buf, W, H, o) => {
      await worker.setParameters({ tessedit_pageseg_mode: o.psm, preserve_interword_spaces: '1', tessedit_char_whitelist: o.whitelist });
      const { data } = await worker.recognize(grayCanvas(buf, W, H));
      return data;
    };
    return await readTable(img.gray, img.w, img.h, ocr, onProgress);
  } finally { worker.terminate(); }
}
