// Reading a photographed planning table, cell by cell.
// 1) black/white + grid-line masks  2) trace every table line (handles tilt and perspective)
// 3) cells = line intersections  4) one clean "sheet" image: each cell cleaned (dark cells inverted),
//    scaled and spaced out, so the OCR reads one code per slot and we know exactly which cell it is.
// Pure functions on grayscale arrays — shared by the browser and the Node tests.

/** Adaptive threshold (local mean) — survives uneven light and grey-shaded cells. */
export function binarize(gray, w, h, k = 0.82) {
  const W1 = w + 1;
  const I = new Uint32Array(W1 * (h + 1));   // 255 × 16 MP still fits; half the memory of Float64 (matters on iPhone)
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; }
  }
  const r = Math.max(8, Math.round(Math.max(w, h) / 70));
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
      dark[y * w + x] = gray[y * w + x] < mean * k ? 1 : 0;
    }
  }
  return dark;
}

/** Pixels on long straight-ish runs = table lines. */
export function lineMasks(dark, w, h, Lv, Lh) {
  const v = new Uint8Array(w * h), hz = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let run = 0, gap = 0;
    for (let y = 0; y <= h; y++) {
      const on = y < h && (dark[y * w + x] || (x > 0 && dark[y * w + x - 1]) || (x < w - 1 && dark[y * w + x + 1]));
      if (on) { run += 1 + gap; gap = 0; }
      else if (run && gap < 2 && y < h) gap++;
      else { if (run >= Lv) for (let k = y - run - gap; k < y - gap; k++) if (dark[k * w + x]) v[k * w + x] = 1; run = 0; gap = 0; }
    }
  }
  for (let y = 0; y < h; y++) {
    let run = 0, gap = 0;
    for (let x = 0; x <= w; x++) {
      const on = x < w && (dark[y * w + x] || (y > 0 && dark[(y - 1) * w + x]) || (y < h - 1 && dark[(y + 1) * w + x]));
      if (on) { run += 1 + gap; gap = 0; }
      else if (run && gap < 2 && x < w) gap++;
      else { if (run >= Lh) for (let k = x - run - gap; k < x - gap; k++) if (dark[y * w + k]) hz[y * w + k] = 1; run = 0; gap = 0; }
    }
  }
  return { v, h: hz };
}

const at = (mask, w, axis, along, across) => (axis === 'h' ? mask[across * w + along] : mask[along * w + across]);

/** Line positions crossing a band of the other axis (projection peaks). */
function seeds(mask, w, h, axis, a, b) {
  const N = axis === 'h' ? h : w;
  const hist = new Float64Array(N);
  for (let p = 0; p < N; p++) { let c = 0; for (let t = a; t < b; t++) if (at(mask, w, axis, t, p)) c++; hist[p] = c; }
  const sm = new Float64Array(N);
  for (let i = 1; i < N - 1; i++) sm[i] = hist[i - 1] + hist[i] + hist[i + 1];
  let max = 0; for (const c of sm) if (c > max) max = c;
  const out = [];
  for (let i = 1; i < N - 1; i++) if (sm[i] >= max * 0.25 && sm[i] >= sm[i - 1] && sm[i] > sm[i + 1]) {
    const last = out[out.length - 1];
    if (last != null && i - last < 9) { if (sm[i] > sm[last]) out[out.length - 1] = i; } else out.push(i);
  }
  return out;
}

/** Follow one line from its seed in both directions. Returns position per coordinate along the line. */
function trace(mask, w, h, axis, seed, start) {
  const N = axis === 'h' ? w : h, M = axis === 'h' ? h : w;
  const out = new Float32Array(N);
  let lo = start, hi = start;
  for (const dir of [1, -1]) {
    let p = seed, miss = 0;
    for (let t = start; t >= 0 && t < N; t += dir) {
      let s = 0, c = 0;
      const pr = Math.round(p);
      for (let q = Math.max(0, pr - 4); q <= Math.min(M - 1, pr + 4); q++) if (at(mask, w, axis, t, q)) { s += q; c++; }
      if (c) { p = p * 0.6 + (s / c) * 0.4; miss = 0; if (dir > 0) hi = t; else lo = t; } else miss++;
      out[t] = p;
    }
  }
  return { pos: out, lo, hi };
}

/** Grid of the table: traced horizontal and vertical lines, in order. */
export function findGrid(gray, w, h) {
  const dark = binarize(gray, w, h);
  const { v, h: hz } = lineMasks(dark, w, h, Math.round(h / 14), Math.round(w / 12));
  // seeds where the table is densest: middle band of the picture
  let hs = [], vs = [], hx = 0, vy = 0;
  for (const f of [0.55, 0.45, 0.65, 0.35]) {
    const x0 = Math.round(w * f), s = seeds(hz, w, h, 'h', x0 - 20, x0 + 20);
    if (s.length > hs.length) { hs = s; hx = x0; }
    const y0 = Math.round(h * f), t = seeds(v, w, h, 'v', y0 - 20, y0 + 20);
    if (t.length > vs.length) { vs = t; vy = y0; }
  }
  const H = hs.map(s => trace(hz, w, h, 'h', s, hx));
  const V = vs.map(s => trace(v, w, h, 'v', s, vy));
  return { dark, v, hz, H, V };
}

const lerpAt = (arr, t) => { const n = arr.length - 1; const i = Math.max(0, Math.min(n, Math.floor(t))); const j = Math.min(n, i + 1); const f = t - i; return arr[i] * (1 - f) + arr[j] * f; };
/** Crossing point of horizontal line H[i] and vertical line V[j]. */
export function cross(Hl, Vl) {
  let x = Vl.pos[Math.round(Hl.pos.length ? 0 : 0)] || 0, y = 0;
  x = Vl.pos[Math.round(Vl.pos.length / 2)];
  for (let k = 0; k < 4; k++) { y = lerpAt(Hl.pos, x); x = lerpAt(Vl.pos, y); }
  return { x, y };
}

/** Rows × columns of cell boxes {x0,y0,x1,y1}; tiny gaps (double lines) are skipped. */
export function cellBoxes(grid) {
  const { H, V } = grid;
  const rowsIdx = [], colsIdx = [];
  const mid = (arr, i) => arr[i].pos[Math.round(arr[i].pos.length / 2)];
  for (let i = 0; i + 1 < H.length; i++) if (mid(H, i + 1) - mid(H, i) >= 14) rowsIdx.push([i, i + 1]);
  for (let j = 0; j + 1 < V.length; j++) if (mid(V, j + 1) - mid(V, j) >= 14) colsIdx.push([j, j + 1]);
  return rowsIdx.map(([a, b]) => colsIdx.map(([c, d]) => {
    const p1 = cross(H[a], V[c]), p2 = cross(H[a], V[d]), p3 = cross(H[b], V[c]), p4 = cross(H[b], V[d]);
    return { x0: Math.max(p1.x, p3.x), x1: Math.min(p2.x, p4.x), y0: Math.max(p1.y, p2.y), y1: Math.min(p3.y, p4.y) };
  }));
}

function otsu(vals) {
  const hist = new Float64Array(256); for (const v of vals) hist[v]++;
  const n = vals.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF; const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/** Clean one cell: crop inside the borders, stretch, invert dark cells, black text on white. */
export function cellInk(gray, w, h, box, inset = 0.14, insetX = inset, lines = null) {
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const x0 = Math.round(box.x0 + bw * insetX), x1 = Math.round(box.x1 - bw * insetX);
  const y0 = Math.round(box.y0 + bh * inset), y1 = Math.round(box.y1 - bh * inset);
  const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
  const vals = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const X = Math.min(w - 1, Math.max(0, x0 + x)), Y = Math.min(h - 1, Math.max(0, y0 + y));
    vals[y * cw + x] = gray[Y * w + X];
  }
  if (lines) {
    const sorted = Array.from(vals).sort((a, b) => a - b); const med = sorted[sorted.length >> 1];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const X = Math.min(w - 1, Math.max(0, x0 + x)), Y = Math.min(h - 1, Math.max(0, y0 + y));
      if (lines[Y * w + X] || (X > 0 && lines[Y * w + X - 1]) || (X < w - 1 && lines[Y * w + X + 1]) || (Y > 0 && lines[(Y - 1) * w + X]) || (Y < h - 1 && lines[(Y + 1) * w + X])) vals[y * cw + x] = med;
    }
  }
  let mn = 255, mx = 0; for (const v of vals) { if (v < mn) mn = v; if (v > mx) mx = v; }
  const out = new Uint8Array(cw * ch).fill(255);
  if (mx - mn < 24) return { px: out, cw, ch, ink: 0 };      // flat = empty cell
  let thr = otsu(vals);
  let below = 0; for (const v of vals) if (v <= thr) below++;
  // shaded cell (dark fill, black text): split the dark part again → text vs fill
  if (below > vals.length * 0.3) {
    const darkVals = []; for (const v of vals) if (v <= thr) darkVals.push(v);
    const t2 = otsu(darkVals);
    let b2 = 0; for (const v of darkVals) if (v <= t2) b2++;
    if (b2 < darkVals.length * 0.6 && thr - t2 > 12) { thr = t2; below = b2; }
  }
  const invert = below > vals.length * 0.6;                   // light text on dark cell
  let ink = 0;
  for (let i = 0; i < vals.length; i++) { const isInk = invert ? vals[i] > thr : vals[i] <= thr; if (isInk) { out[i] = 0; ink++; } }
  // rows / columns that are almost all ink are table lines caught in the crop
  for (let y = 0; y < ch; y++) { let c = 0; for (let x = 0; x < cw; x++) if (!out[y * cw + x]) c++; if (c > cw * 0.55) for (let x = 0; x < cw; x++) out[y * cw + x] = 255; }
  for (let x = 0; x < cw; x++) { let c = 0; for (let y = 0; y < ch; y++) if (!out[y * cw + x]) c++; if (c > ch * 0.7) for (let y = 0; y < ch; y++) out[y * cw + x] = 255; }
  // drop specks touching the crop edge (rests of the cell borders)
  for (let y = 0; y < ch; y++) for (const x of [0, 1, cw - 2, cw - 1]) if (x >= 0 && x < cw) out[y * cw + x] = 255;
  for (let x = 0; x < cw; x++) for (const y of [0, 1, ch - 2, ch - 1]) if (y >= 0 && y < ch) out[y * cw + x] = 255;
  return { px: out, cw, ch, ink: ink / vals.length };
}

/**
 * Paint a clean sheet for the OCR: one line per table row, each wanted cell in its own wide slot.
 * cells: [{r, c, box, kind:'name'|'day'}] → { buf, W, H, slots:[{r,c,x0,x1,y0,y1,ink}] }
 */
export function buildSheet(gray, w, h, cells, opt = {}) {
  const LH = opt.lineH || 56, GAPY = opt.gapY || 36, SLOT = opt.slot || 120, NAMEW = opt.nameW || 900, PAD = 30;
  const rows = [...new Set(cells.map(c => c.r))].sort((a, b) => a - b);
  const maxDays = Math.max(0, ...rows.map(r => cells.filter(c => c.r === r && c.kind === 'day').length));
  const W = PAD * 2 + NAMEW + maxDays * SLOT, H = PAD * 2 + rows.length * (LH + GAPY);
  const buf = new Uint8Array(W * H).fill(255);
  const slots = [];
  rows.forEach((r, ri) => {
    const top = PAD + ri * (LH + GAPY);
    let x = PAD;
    for (const cell of cells.filter(c => c.r === r)) {
      const isName = cell.kind === 'name';
      const ink = isName ? cellInk(gray, w, h, cell.box, -0.12, 0.01, opt.lines) : cellInk(gray, w, h, cell.box, 0.14, 0.07, opt.lines);
      const slotW = isName ? NAMEW : SLOT;
      // ink bounding box → scale every glyph to the same height
      let bx0 = ink.cw, bx1 = -1, by0 = ink.ch, by1 = -1;
      for (let y = 0; y < ink.ch; y++) for (let xx = 0; xx < ink.cw; xx++) if (!ink.px[y * ink.cw + xx]) { if (xx < bx0) bx0 = xx; if (xx > bx1) bx1 = xx; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      if (bx1 >= 0) {
        const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
        let scale = (LH * (isName ? 0.62 : (opt.glyph || 0.72))) / bh;
        if (bw * scale > slotW - 30) scale = (slotW - 30) / bw;
        const dw = Math.max(1, Math.round(bw * scale)), dh = Math.max(1, Math.round(bh * scale));
        const ox = x + (isName ? 10 : Math.round((slotW - dw) / 2)), oy = top + Math.round((LH - dh) / 2);
        for (let y = 0; y < dh; y++) for (let xx = 0; xx < dw; xx++) {
          const sx = Math.min(ink.cw - 1, bx0 + Math.floor(xx / scale)), sy = Math.min(ink.ch - 1, by0 + Math.floor(y / scale));
          if (!ink.px[sy * ink.cw + sx]) buf[(oy + y) * W + ox + xx] = 0;
        }
      }
      slots.push({ r, c: cell.c, kind: cell.kind, x0: x, x1: x + slotW, y0: top, y1: top + LH, ink: ink.ink, feat: isName ? null : inkFeature(ink) });
      x += slotW;
    }
  });
  return { buf, W, H, slots };
}

/** Find which column is the names column and which are the day columns. */
export function layout(boxes) {
  if (!boxes.length) return null;
  const widths = boxes[0].map((_, c) => { const ws = boxes.map(r => r[c].x1 - r[c].x0).sort((a, b) => a - b); return ws[ws.length >> 1]; });
  const sorted = [...widths].sort((a, b) => a - b); const med = sorted[sorted.length >> 1];
  let nameCol = widths.indexOf(Math.max(...widths));
  if (widths[nameCol] < med * 2.5) nameCol = -1;
  const dayCols = [];
  for (let c = nameCol + 1; c < widths.length; c++) if (widths[c] < med * 1.6 && widths[c] > med * 0.6) dayCols.push(c); else if (dayCols.length) break;
  return { nameCol, dayCols, widths, med };
}

/** Shape signature of a cell's ink: 16×16 bitmap of the ink box + its aspect ratio. */
export function inkFeature(ink) {
  const { px, cw, ch } = ink;
  let x0 = cw, x1 = -1, y0 = ch, y1 = -1, n = 0;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (!px[y * cw + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (n < 6) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, S = 16;
  const vec = new Float32Array(S * S);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (!px[(y0 + y) * cw + x0 + x]) vec[Math.min(S - 1, Math.floor(y * S / bh)) * S + Math.min(S - 1, Math.floor(x * S / bw))] += 1;
  let norm = 0; for (const v of vec) norm += v * v; norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return { vec, aspect: bw / bh, fill: n / (bw * bh) };
}
const featDist = (a, b) => { let d = 0; for (let i = 0; i < a.vec.length; i++) d += a.vec[i] * b.vec[i]; return (1 - d) + Math.abs(Math.log(a.aspect / b.aspect)) * 0.6; };

const VOCAB_FIX = [
  [/^(C0|0C|CO0|C00|O0|0O|OC|C|O|0)$/, 'CO'],
  [/^(CM|M|CN|OM|0M|CMM|NM)$/, 'CM'],
  [/^(COS|C0S|CO5|C05|CS|OS|0S)$/, 'COS'],
  [/^(LL|LI|IL)$/, 'L'],
];
/** Clean one OCR reading of a day cell. */
export function snapCode(t, feat) {
  let u = String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (!u) return '';
  for (const [re, v] of VOCAB_FIX) if (re.test(u)) { u = v; break; }
  if ((u === 'CO' || u === 'COS') && feat) u = feat.aspect > 2.35 ? "COS" : "CO";
  return u;
}

/**
 * Final labels for day slots. passes: array of Map(slotIndex → {t, conf}) from OCR runs on differently
 * scaled sheets. Votes: each OCR pass + a shape template learned from this same table.
 */
export function decideCells(slots, passes) {
  if (passes instanceof Map) passes = [passes];
  const reads = slots.map((s, i) => passes.map(p => { const r = p.get(i); return r ? { t: snapCode(r.t, s.feat), conf: r.conf } : null; }));
  const first = reads.map((rs, i) => (slots[i].kind === 'day' && slots[i].feat ? (rs.find(Boolean)?.t || '?') : ''));
  // rows that are mostly numbers ≥ 4 are totals ("SCHIMB 1: 4, 2, 4 …") — keep them out of the statistics
  const byRow = new Map(); slots.forEach((s, i) => (byRow.get(s.r) || byRow.set(s.r, []).get(s.r)).push(i));
  const totalsRow = new Set();
  for (const [r, idx] of byRow) { const ts = idx.map(i => first[i]).filter(t => t && t !== '?'); if (ts.length && ts.filter(t => /^\d+$/.test(t) && +t >= 4 && t !== '8').length / ts.length > 0.4) totalsRow.add(r); }
  const counts = new Map();
  first.forEach((l, i) => { if (l && l !== '?' && !totalsRow.has(slots[i].r)) counts.set(l, (counts.get(l) || 0) + 1); });
  // templates from cells where all passes agree with good confidence
  const groups = new Map();
  slots.forEach((s, i) => {
    if (!s.feat || totalsRow.has(s.r)) return;
    const rs = reads[i].filter(Boolean); if (!rs.length) return;
    const top = rs.reduce((a, b) => (b.conf > a.conf ? b : a));
    const t = top.t; if (!t || t === '?' || top.conf < 80 || rs.some(r => r.t !== t && r.conf > 80)) return;
    (groups.get(t) || groups.set(t, []).get(t)).push(s.feat);
  });
  const T = [];
  for (const [code, fs] of groups) {
    if (fs.length < 3) continue;
    const vec = new Float32Array(256); let asp = 0;
    for (const f of fs) { for (let k = 0; k < 256; k++) vec[k] += f.vec[k]; asp += Math.log(f.aspect); }
    let n = 0; for (const v of vec) n += v * v; n = Math.sqrt(n) || 1; for (let k = 0; k < 256; k++) vec[k] /= n;
    T.push({ code, f: { vec, aspect: Math.exp(asp / fs.length) } });
  }
  return slots.map((s, i) => {
    if (s.kind !== 'day' || !s.feat) return '';
    const votes = new Map();
    const add = (t, wgt) => { if (t && t !== '?') votes.set(t, (votes.get(t) || 0) + wgt); };
    for (const r of reads[i]) if (r) add(r.t, (counts.get(r.t) >= 3 || totalsRow.has(s.r) ? 1 : 0.4) * (0.5 + r.conf / 200));
    if (T.length && !totalsRow.has(s.r)) {
      const ranked = T.map(t => ({ code: t.code, d: featDist(s.feat, t.f) })).sort((a, b) => a.d - b.d);
      const margin = (ranked[1] ? ranked[1].d : 1) - ranked[0].d;
      add(ranked[0].code, 0.45 + Math.min(0.5, margin * 4));
    }
    let best = '?', bv = 0; for (const [t, v] of votes) if (v > bv) { bv = v; best = t; }
    return best;
  });
}

/* ───────────── whole pipeline ───────────── */
export function rotGray(g, w, h, dir) {
  const o = new Uint8Array(w * h);
  if (dir === 2) { for (let i = 0; i < w * h; i++) o[w * h - 1 - i] = g[i]; return { g: o, w, h }; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = dir > 0 ? h - 1 - y : y, ny = dir > 0 ? x : w - 1 - x;
    o[ny * h + nx] = g[y * w + x];
  }
  return { g: o, w: h, h: w };
}
export function shrink(g, w, h, f) {
  const W = Math.max(1, Math.round(w * f)), H = Math.max(1, Math.round(h * f)), o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = g[Math.min(h - 1, Math.floor(y / f)) * w + Math.min(w - 1, Math.floor(x / f))];
  return { g: o, w: W, h: H };
}
function plan(g, w, h) {
  const grid = findGrid(g, w, h);
  const boxes = cellBoxes(grid);
  const L = layout(boxes);
  return { grid, boxes, L, score: L && L.nameCol >= 0 && L.dayCols.length >= 20 && L.nameCol < L.dayCols[0] ? L.dayCols.length + boxes.length / 100 : 0 };
}
const DAY_WHITELIST = '01238LZNCOSM';
const NAME_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĂÂÎȘȚŞŢabcdefghijklmnopqrstuvwxyzăâîșțşţ- .';

function slotTexts(sheet, res, useWords) {
  const items = (useWords ? res.words : res.symbols).map(x => ({ t: x.text, conf: x.confidence ?? x.conf ?? 0, cx: (x.bbox.x0 + x.bbox.x1) / 2, cy: (x.bbox.y0 + x.bbox.y1) / 2 }));
  const m = new Map();
  sheet.slots.forEach((s, i) => {
    const ws = items.filter(x => x.cy >= s.y0 - 12 && x.cy <= s.y1 + 12 && x.cx >= s.x0 && x.cx < s.x1).sort((a, b) => a.cx - b.cx);
    if (ws.length) m.set(i, { t: ws.map(x => x.t).join(useWords ? ' ' : ''), conf: Math.min(...ws.map(x => x.conf)) });
  });
  return m;
}

/**
 * gray photo → { rows: string[][] (header + one row per table row: [name, day1…]), geo }
 * ocr(buf, W, H, {psm, whitelist}) → Promise<{words, symbols}> (Tesseract-like)
 */
export async function readTable(gray, w, h, ocr, onProgress = () => {}) {
  onProgress(0.05, 'Caut tabelul în poză');
  const f = Math.min(1, 1100 / Math.max(w, h));
  const small = shrink(gray, w, h, f);
  let best = null;
  for (const dir of (h > w ? [-1, 1, 0, 2] : [0, 2, -1, 1])) {
    const r = dir ? rotGray(small.g, small.w, small.h, dir) : small;
    const p = plan(r.g, r.w, r.h);
    if (!best || p.score > best.score) best = { dir, score: p.score };
    if (p.score >= 26) break;
  }
  const img = best.dir ? rotGray(gray, w, h, best.dir) : { g: gray, w, h };
  onProgress(0.15, 'Desenez grila');
  const { boxes, L, grid } = plan(img.g, img.w, img.h);
  const lines = new Uint8Array(img.w * img.h); for (let i = 0; i < lines.length; i++) lines[i] = grid.hz[i] | grid.v[i];
  if (!L || L.dayCols.length < 20) return { rows: [], geo: null };
  const nameCells = boxes.map((row, r) => ({ r, c: L.nameCol, box: row[L.nameCol], kind: 'name' }));
  const dayCells = []; boxes.forEach((row, r) => L.dayCols.forEach(c => dayCells.push({ r, c, box: row[c], kind: 'day' })));
  onProgress(0.25, 'Citesc numele');
  const ns = buildSheet(img.g, img.w, img.h, nameCells, { nameW: 1300, lineH: 60, lines });
  const n1 = slotTexts(ns, await ocr(ns.buf, ns.W, ns.H, { psm: '6', whitelist: NAME_WHITELIST }), true);
  const names = new Map(); ns.slots.forEach((sl, i) => { if (n1.get(i)?.t.trim()) names.set(sl.r, n1.get(i)); });
  const missing = nameCells.filter(c => !names.has(c.r));
  for (const lh of [44, 80]) {
    const left = missing.filter(c => !names.has(c.r)); if (!left.length) break;
    const ns2 = buildSheet(img.g, img.w, img.h, left, { nameW: 1300, lineH: lh, lines });
    const n2 = slotTexts(ns2, await ocr(ns2.buf, ns2.W, ns2.H, { psm: '6', whitelist: NAME_WHITELIST }), true);
    ns2.slots.forEach((sl, i) => { if (n2.get(i)?.t.trim()) names.set(sl.r, n2.get(i)); });
  }
  const passes = []; let sheet = null;
  const glyphs = [0.72, 0.5];
  for (const [gi, glyph] of glyphs.entries()) {
    onProgress(0.4 + gi * 0.28, `Citesc turele (${gi + 1}/${glyphs.length})`);
    const sh = buildSheet(img.g, img.w, img.h, dayCells, { nameW: 0, slot: 160, glyph, lines });
    sheet ||= sh;
    passes.push(slotTexts(sh, await ocr(sh.buf, sh.W, sh.H, { psm: '6', whitelist: DAY_WHITELIST }), false));
  }
  const labs = decideCells(sheet.slots, passes);
  const per = boxes.map(() => []);
  sheet.slots.forEach((s, i) => { per[s.r].push(labs[i]); });
  const rows = [['', ...L.dayCols.map((_, k) => String(k + 1))]];
  const rowOf = [];
  boxes.forEach((_, r) => {
    const raw = (names.get(r)?.t || '').replace(/\s+/g, ' ').trim();
    rows.push([raw, ...per[r]]); rowOf.push(r);
  });
  onProgress(1, 'Gata');
  return { rows, geo: { g: img.g, w: img.w, h: img.h, boxes, dayCols: L.dayCols, nameCol: L.nameCol } };
}
