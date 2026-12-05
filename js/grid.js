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
function seeds(mask, w, h, axis, a, b, thr = 0.25) {
  const N = axis === 'h' ? h : w;
  const hist = new Float64Array(N);
  for (let p = 0; p < N; p++) { let c = 0; for (let t = a; t < b; t++) if (at(mask, w, axis, t, p)) c++; hist[p] = c; }
  const sm = new Float64Array(N);
  for (let i = 1; i < N - 1; i++) sm[i] = hist[i - 1] + hist[i] + hist[i + 1];
  let max = 0; for (const c of sm) if (c > max) max = c;
  const out = [];
  for (let i = 1; i < N - 1; i++) if (sm[i] >= max * thr && sm[i] >= sm[i - 1] && sm[i] > sm[i + 1]) {
    const last = out[out.length - 1];
    if (last != null && i - last < 9) { if (sm[i] > sm[last]) out[out.length - 1] = i; } else out.push(i);
  }
  return out;
}

/** Follow one line from its seed in both directions. Returns position per coordinate along the line. */
function trace(mask, w, h, axis, seed, start, fit = false) {
  const N = axis === 'h' ? w : h, M = axis === 'h' ? h : w;
  const out = new Float32Array(N), hit = new Uint8Array(N);
  let lo = start, hi = start;
  for (const dir of [1, -1]) {
    let p = seed, miss = 0;
    for (let t = start; t >= 0 && t < N; t += dir) {
      let s = 0, c = 0;
      const pr = Math.round(p);
      for (let q = Math.max(0, pr - 4); q <= Math.min(M - 1, pr + 4); q++) if (at(mask, w, axis, t, q)) { s += q; c++; }
      if (c) { p = p * 0.6 + (s / c) * 0.4; miss = 0; if (dir > 0) hi = t; else lo = t; hit[t] = 1; } else miss++;
      out[t] = p;
    }
  }
  return { pos: fit ? straighten(out, hit, lo, hi) : out, lo, hi, start };
}

/** The lines of one table bend together (tilt, perspective, a curved sheet). A line whose bend disagrees with its
 *  neighbours slid onto something else (text, the next line) somewhere: it gets the neighbours' bend instead,
 *  anchored where it was found. */
function agree(lines) {
  if (lines.length < 5) return lines;
  const N = lines[0].pos.length, gap = typicalGap(lines);
  const step = Math.max(1, Math.round(N / 200)), ts = []; for (let t = 0; t < N; t += step) ts.push(t);
  const bend = lines.map(l => ts.map(t => l.pos[t] - l.pos[l.start]));
  const bad = lines.map((l, i) => {
    const nb = []; for (let j = i - 3; j <= i + 3; j++) if (j !== i && j >= 0 && j < lines.length) nb.push(j);
    const ref = ts.map((_, k) => median(nb.map(j => bend[j][k])));
    const lo = Math.min(l.lo, ...nb.map(j => lines[j].lo)), hi = Math.max(l.hi, ...nb.map(j => lines[j].hi));   // where the cells are, even past this line's own trace
    let dev = 0; ts.forEach((t, k) => { if (t >= lo && t <= hi) dev = Math.max(dev, Math.abs(bend[i][k] - ref[k])); });
    return { dev, ref };
  });
  return lines.map((l, i) => {
    if (bad[i].dev <= gap * 0.3) return l;
    const pos = new Float32Array(N), ref = bad[i].ref, sk = Math.min(ts.length - 1, Math.round(l.start / step)), a = l.pos[l.start] - ref[sk];
    for (let t = 0; t < N; t++) { const k = Math.min(ts.length - 1, Math.floor(t / step)), k2 = Math.min(ts.length - 1, k + 1), f = Math.min(1, (t - ts[k]) / step); pos[t] = a + ref[k] * (1 - f) + ref[k2] * f; }
    return { pos, lo: Math.min(...lines.map(x => x.lo)), hi: Math.max(...lines.map(x => x.hi)), start: l.start };
  });
}

/** Least squares a + b·u + c·u² over the points kept. */
function fit2(ts, ps) {
  const n = ts.length; if (n < 3) return null;
  let S0 = 0, S1 = 0, S2 = 0, S3 = 0, S4 = 0, P0 = 0, P1 = 0, P2 = 0;
  for (let i = 0; i < n; i++) { const u = ts[i], u2 = u * u, y = ps[i]; S0++; S1 += u; S2 += u2; S3 += u2 * u; S4 += u2 * u2; P0 += y; P1 += u * y; P2 += u2 * y; }
  const A = [[S0, S1, S2, P0], [S1, S2, S3, P1], [S2, S3, S4, P2]];
  for (let i = 0; i < 3; i++) { let m = i; for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k; [A[i], A[m]] = [A[m], A[i]];
    if (Math.abs(A[i][i]) < 1e-9) return null; for (let k = 0; k < 3; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j]; } }
  return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
}
/** A table line is straight or gently curved: fit a curve through the traced points, ignoring the stretches where
 *  the trace slid onto text (bold names make long horizontal runs too), and keep the traced point only where it
 *  agrees with the curve. */
function straighten(pos, hit, lo, hi) {
  const span = Math.max(1, hi - lo); let ts = [], ps = [];
  for (let t = lo; t <= hi; t++) if (hit[t]) { ts.push((t - lo) / span); ps.push(pos[t]); }
  if (ts.length < 20) return pos;
  let co = null;
  for (let it = 0; it < 5; it++) {
    co = fit2(ts, ps); if (!co) return pos;
    const res = ps.map((y, i) => Math.abs(y - (co[0] + co[1] * ts[i] + co[2] * ts[i] * ts[i])));
    const lim = Math.max(1.2, [...res].sort((a, b) => a - b)[res.length >> 1] * 3);
    const keep = res.map(r => r <= lim); if (keep.every(Boolean)) break;
    ts = ts.filter((_, i) => keep[i]); ps = ps.filter((_, i) => keep[i]); if (ts.length < 20) return pos;
  }
  const out = new Float32Array(pos.length);
  for (let t = 0; t < pos.length; t++) { const u = (t - lo) / span, f = co[0] + co[1] * u + co[2] * u * u; out[t] = Math.abs(pos[t] - f) <= 1.5 ? pos[t] : f; }
  return out;
}

/** Grid of the table: traced horizontal and vertical lines, in order. */
export function findGrid(gray, w, h, opt = {}) {
  const { k = 0.82, thr = 0.25, multi = false } = opt;
  const dark = binarize(gray, w, h, k);
  const { v, h: hz } = lineMasks(dark, w, h, Math.round(h / 14), Math.round(w / 12));
  // seeds where the table is densest: middle band of the picture
  let hs = [], vs = [], hx = 0, vy = 0; const allH = [], allV = [];
  for (const f of [0.55, 0.45, 0.65, 0.35]) {
    const x0 = Math.round(w * f), s = seeds(hz, w, h, 'h', x0 - 20, x0 + 20, thr);
    if (s.length > hs.length) { hs = s; hx = x0; }
    const y0 = Math.round(h * f), t = seeds(v, w, h, 'v', y0 - 20, y0 + 20, thr);
    if (t.length > vs.length) { vs = t; vy = y0; }
    if (multi) { for (const q of s) allH.push(trace(hz, w, h, 'h', q, x0, true)); for (const q of t) allV.push(trace(v, w, h, 'v', q, y0, true)); }
  }
  if (!multi) return { dark, v, hz, H: hs.map(s => trace(hz, w, h, 'h', s, hx)), V: vs.map(s => trace(v, w, h, 'v', s, vy)) };
  // a photo of a screen: faint lines, shaded cells hide some of them in one band but not in another → every band's
  // lines together, the same line found twice kept once, bends made to agree, a single missing line put back
  return { dark, v, hz, H: fillGaps(agree(merge(allH))), V: fillGaps(agree(merge(allV))) };
}

const midOf = l => l.pos[l.pos.length >> 1];
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const typicalGap = lines => median(lines.slice(1).map((l, i) => midOf(l) - midOf(lines[i])).filter(d => d > 3)) || 10;
function merge(lines) {
  lines = lines.filter(l => l.hi - l.lo > l.pos.length * 0.15).sort((a, b) => midOf(a) - midOf(b));
  const gap = typicalGap(lines), out = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    if (prev && midOf(l) - midOf(prev) < gap * 0.4) { if (l.hi - l.lo > prev.hi - prev.lo) out[out.length - 1] = l; } else out.push(l);
  }
  return out;
}
function fillGaps(lines) {
  if (lines.length < 5) return lines;
  const gap = typicalGap(lines), out = [lines[0]];
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1], b = lines[i], d = midOf(b) - midOf(a);
    if (d >= gap * 1.7 && d <= gap * 2.4) { const pos = new Float32Array(a.pos.length); for (let t = 0; t < pos.length; t++) pos[t] = (a.pos[t] + b.pos[t]) / 2; out.push({ pos, lo: Math.max(a.lo, b.lo), hi: Math.min(a.hi, b.hi), start: a.start }); }
    out.push(b);
  }
  return out;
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

/** A sheet of cells copied in gray, smoothly enlarged and contrast-stretched (better for small printed digits than
 *  the binarised sheet). cells: [{r, c, box}] → { buf, W, H, slots } */
export function graySheet(gray, w, h, cells, opt = {}) {
  const CH = opt.h || 72, GAP = 40, PAD = 30, SLOT = opt.slot || 130;
  const rows = [...new Set(cells.map(c => c.r))].sort((a, b) => a - b);
  const per = Math.max(...rows.map(r => cells.filter(c => c.r === r).length));
  const W = PAD * 2 + per * SLOT, H = PAD * 2 + rows.length * (CH + GAP);
  const buf = new Uint8Array(W * H).fill(255); const slots = [];
  const px = (x, y) => gray[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))];
  const bil = (sx, sy) => { const ix = Math.min(w - 2, Math.max(0, Math.floor(sx))), iy = Math.min(h - 2, Math.max(0, Math.floor(sy))); const fx = Math.min(1, Math.max(0, sx - ix)), fy = Math.min(1, Math.max(0, sy - iy));
    return gray[iy * w + ix] * (1 - fx) * (1 - fy) + gray[iy * w + ix + 1] * fx * (1 - fy) + gray[(iy + 1) * w + ix] * (1 - fx) * fy + gray[(iy + 1) * w + ix + 1] * fx * fy; };
  rows.forEach((r, ri) => {
    let x = PAD; const top = PAD + ri * (CH + GAP);
    for (const cell of cells.filter(c => c.r === r)) {
      const b = cell.box, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
      // search area: the cell, a bit taller (printed digits sit low), borders left out
      const ax0 = b.x0 + bw * (opt.tight ? .06 : .1), ax1 = b.x1 - bw * (opt.tight ? .06 : .1), ay0 = b.y0 + bh * .1, ay1 = b.y1 + bh * (opt.tight ? -.08 : .1);
      const vals = []; for (let y = ay0; y < ay1; y++) for (let xx = ax0; xx < ax1; xx++) vals.push(px(xx, y));
      let thr = otsu(Uint8Array.from(vals));
      // a shaded cell: the first split is fill vs white; split the dark part again → text vs fill
      if (opt.tight) { const dk = vals.filter(v => v <= thr); if (dk.length > vals.length * .45) { const t2 = otsu(Uint8Array.from(dk)); if (thr - t2 > 12 && dk.filter(v => v <= t2).length < dk.length * .6) thr = t2; } }
      // ink box (dark pixels clearly under the threshold)
      let ix0 = 1e9, ix1 = -1, iy0 = 1e9, iy1 = -1;
      // rows that are almost all dark are table lines, not the digit
      const lineRow = y => { let n = 0, t = 0; for (let xx = ax0; xx < ax1; xx++) { t++; if (px(xx, y) < thr - 12) n++; } return n > t * (opt.tight ? .9 : .45); };
      const skip = new Set(); for (let y = Math.floor(ay0); y < ay1; y++) if (lineRow(y)) { skip.add(y); skip.add(y - 1); skip.add(y + 1); skip.add(y + 2); skip.add(y - 2); }
      for (let y = Math.floor(ay0); y < ay1; y++) { if (skip.has(y)) continue; for (let xx = ax0; xx < ax1; xx++) if (px(xx, y) < thr - 12) { if (xx < ix0) ix0 = xx; if (xx > ix1) ix1 = xx; if (y < iy0) iy0 = y; if (y > iy1) iy1 = y; } }
      if (ix1 > 0) {
        const ih = iy1 - iy0 + 1, iw = ix1 - ix0 + 1; const sc = opt.tight ? Math.min((CH * .62) / ih, (SLOT - 14) / iw) : (CH * .62) / ih; const dw = Math.min(SLOT - 10, Math.round(iw * sc)), dh = Math.round(ih * sc);
        const ox = x + Math.round((SLOT - dw) / 2), oy = top + Math.round((CH - dh) / 2);
        for (let y = 0; y < dh; y++) for (let xx = 0; xx < dw; xx++) {
          const sy = iy0 + y / sc; if (skip.has(Math.round(sy))) continue; const v = bil(ix0 + xx / sc, sy);
          buf[(oy + y) * W + ox + xx] = v >= thr ? 255 : Math.max(0, Math.round(255 * Math.pow(Math.max(0, v - 0) / thr, 2.2)));
        }
      }
      slots.push({ r, c: cell.c, kind: 'day', x0: x, x1: x + SLOT, y0: top, y1: top + CH });
      x += SLOT;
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
  [/^(C0|0C|CO0|C00|O0|0O|OC|C|O|0|CU|CC|OO|CD|CCO|COO|UO)$/, 'CO'],
  [/^(CM|M|CN|OM|0M|CMM|NM|CL|CIM|CMC|MC)$/, 'CM'],
  [/^(COS|C0S|CO5|C05|CS|OS|0S)$/, 'COS'],
  [/^(LL|LI|IL)$/, 'L'],
  [/^(CURS|CUR|URS|CURSC|CUR5|CORS|CUS|CRS|UR|URSC|CURC|RS)$/, 'CURS'],
];
/** Clean one OCR reading of a day cell. */
export const CODES = new Set(['1', '2', '3', '8', 'L', 'Z', 'N', 'CO', 'CM', 'COS', 'CURS']);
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
export function decideCells(slots, passes, weights = []) {
  if (passes instanceof Map) passes = [passes];
  const reads = slots.map((s, i) => passes.map((p, k) => { const r = p.get(i); return r ? { t: snapCode(r.t, s.feat), conf: r.conf, w: weights[k] ?? 1 } : null; }));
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
  const alts = [];
  const labels = slots.map((s, i) => {
    if (s.kind !== 'day' || !s.feat) return '';
    const votes = new Map();
    const add = (t, wgt) => { if (t && t !== '?') votes.set(t, (votes.get(t) || 0) + wgt); };
    // a reading that is no shift code at all ("LU", "R") barely counts: another reading of the cell decides
    for (const r of reads[i]) if (r) add(r.t, (counts.get(r.t) >= 3 || totalsRow.has(s.r) ? 1 : 0.4) * (0.5 + r.conf / 200) * (CODES.has(r.t) || totalsRow.has(s.r) ? 1 : 0.1) * r.w * (r.w > 1 && r.conf >= 95 && !'2Z'.includes(r.t) ? 1.6 : 1));   // the grey reading, very sure (2 and Z look alike in grey)
    if (T.length && !totalsRow.has(s.r)) {
      const ranked = T.map(t => ({ code: t.code, d: featDist(s.feat, t.f) })).sort((a, b) => a.d - b.d);
      const margin = (ranked[1] ? ranked[1].d : 1) - ranked[0].d;
      add(ranked[0].code, 0.45 + Math.min(0.5, margin * 4));
      // the other shapes this cell resembles, kept as second choices for the totals check
      const alt = new Map(votes);
      for (const r of ranked.slice(1, 5)) { const w = 0.5 - (r.d - ranked[0].d) * 3; if (w > 0) alt.set(r.code, (alt.get(r.code) || 0) + w); }
      alts[i] = [...alt.entries()].sort((a, b) => b[1] - a[1]);
    } else alts[i] = [...votes.entries()].sort((a, b) => b[1] - a[1]);
    let best = '?', bv = 0; for (const [t, v] of votes) if (v > bv) { bv = v; best = t; }
    return best;
  });
  labels.alts = alts;
  return labels;
}

/**
 * The totals at the bottom of a planning ("SCHIMB 1/2/3", "LIBER": how many people per day) check the reading.
 * Where a day's counts don't match, the cheapest change of 1–2 cells to one of their second choices that makes every
 * count match is applied. Returns the days that still don't match.
 */
export function repairByTotals(per, altsPer, people, totals, nDays) {
  const codes = Object.keys(totals); const bad = [], fixed = [];
  for (let d = 0; d < nDays; d++) {
    // check the codes whose total was read that day (a total that couldn't be read is left out, not guessed)
    const want = {}; for (const c of codes) { const v = totals[c][d]; if (v != null && !Number.isNaN(v)) want[c] = v; }
    const known = Object.keys(want); if (known.length < 2) continue;
    const count = col => { const o = {}; for (const c of codes) o[c] = 0; for (const r of people) { const v = col(r); if (v in o) o[v]++; } return o; };
    const ok = o => known.every(c => o[c] === want[c]);
    if (ok(count(r => per[r][d]))) continue;
    // candidate changes: every cell's second choices, cheaper when the first choice was weak
    const cand = [];
    for (const r of people) { const a = altsPer[r]?.[d] || []; const top = a[0]?.[1] || 1; for (const [code, v] of a) if (code !== per[r][d]) cand.push({ r, code, cost: (top - v) / top }); }
    cand.sort((x, y) => x.cost - y.cost);
    let best = null;
    for (const c1 of cand) { if (ok(count(r => (r === c1.r ? c1.code : per[r][d])))) { if (!best || c1.cost < best.cost) best = { cost: c1.cost, ch: [c1] }; } }
    if (!best) { const top = cand.slice(0, 40); for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) { const a = top[i], b = top[j]; if (a.r === b.r) continue; const cost = a.cost + b.cost; if (best && cost >= best.cost) continue;
      if (ok(count(r => (r === a.r ? a.code : r === b.r ? b.code : per[r][d])))) best = { cost, ch: [a, b] }; } }
    if (best && best.ch.every(c => c.cost <= .55)) { for (const c of best.ch) { fixed.push({ r: c.r, d, from: per[c.r][d], to: c.code }); per[c.r][d] = c.code; } }
    else bad.push(d);
  }
  return { bad, fixed };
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
  // area average (not nearest pixel): thin grey grid lines survive the shrinking instead of breaking into dashes
  const n = Math.max(1, Math.round(1 / f));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const y0 = Math.min(h - 1, Math.floor(y / f)), x0 = Math.min(w - 1, Math.floor(x / f)); let s = 0, c = 0;
    for (let yy = y0; yy < Math.min(h, y0 + n); yy++) for (let xx = x0; xx < Math.min(w, x0 + n); xx++) { s += g[yy * w + xx]; c++; }
    o[y * W + x] = s / c;
  }
  return { g: o, w: W, h: H };
}
/** A grid found on the small picture, carried to the full-size one (lines and line masks scaled up). */
function scaleGrid(grid, sw, sh, W, H) {
  const fx = W / sw, fy = H / sh;
  const up = (l, N, f, g) => { const pos = new Float32Array(N); for (let t = 0; t < N; t++) pos[t] = lerpAt(l.pos, t / f) * g; return { pos, lo: Math.floor(l.lo * f), hi: Math.ceil(l.hi * f) }; };
  const mask = m => { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) { const r = Math.min(sh - 1, Math.floor(y / fy)) * sw; for (let x = 0; x < W; x++) o[y * W + x] = m[r + Math.min(sw - 1, Math.floor(x / fx))]; } return o; };
  return { H: grid.H.map(l => up(l, W, fx, fy)), V: grid.V.map(l => up(l, H, fy, fx)), hz: mask(grid.hz), v: mask(grid.v) };
}
function planOf(grid) {
  const boxes = cellBoxes(grid);
  const L = layout(boxes);
  return { grid, boxes, L, score: L && L.nameCol >= 0 && L.dayCols.length >= 20 && L.nameCol < L.dayCols[0] ? L.dayCols.length + boxes.length / 100 : 0 };
}
function plan(g, w, h, opt = {}) {
  const grid = findGrid(g, w, h, opt);
  const boxes = cellBoxes(grid);
  const L = layout(boxes);
  return { grid, boxes, L, score: L && L.nameCol >= 0 && L.dayCols.length >= 20 && L.nameCol < L.dayCols[0] ? L.dayCols.length + boxes.length / 100 : 0 };
}
const DAY_WHITELIST = '01238LZNCOSM';
const SCREEN_WHITELIST = '01238LZNCOSMURcm';   // a screen photo (Excel): also CURS, and "cm" in small letters
const NAME_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĂÂÎȘȚŞŢabcdefghijklmnopqrstuvwxyzăâîșțşţ- .';

function slotTexts(sheet, res, useWords) {
  const items = (useWords ? res.words : res.symbols).map(x => ({ t: x.text, conf: x.confidence ?? x.conf ?? 0, cx: (x.bbox.x0 + x.bbox.x1) / 2, cy: (x.bbox.y0 + x.bbox.y1) / 2 }));
  const m = new Map();
  sheet.slots.forEach((s, i) => {
    const ws = items.filter(x => x.cy >= s.y0 - 12 && x.cy <= s.y1 + 12 && x.cx >= s.x0 && x.cx < s.x1).sort((a, b) => a.cx - b.cx);
    if (ws.length) m.set(i, { t: ws.map(x => x.t).join(useWords ? ' ' : ''), conf: Math.min(...ws.map(x => x.conf)), avg: ws.reduce((a, x) => a + x.conf, 0) / ws.length });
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
  // a printed sheet has dark lines; a photo of a screen (Excel) has light grey grid lines: those are found with a
  // looser threshold, tried only when the strict one doesn't find a whole month
  const OPTS = [{}, { k: 0.9, thr: 0.1, multi: true }];
  let best = null;
  search: for (const dir of (h > w ? [-1, 1, 0, 2] : [0, 2, -1, 1])) {
    const r = dir ? rotGray(small.g, small.w, small.h, dir) : small;
    for (const opt of OPTS) {
      const p = plan(r.g, r.w, r.h, opt);
      if (!best || p.score > best.score + 0.5) best = { dir, opt, score: p.score, p, sw: r.w, sh: r.h };
      if (p.score >= 28) break search;
    }
  }
  const img = best.dir ? rotGray(gray, w, h, best.dir) : { g: gray, w, h };
  onProgress(0.15, 'Desenez grila');
  // the full-size picture is searched again (sharper cells); if the lines come out worse there (thin grey lines
  // broken into pieces), the grid of the small picture is scaled up instead
  // (a photo of a screen: the grid of the small picture, where the faint lines are whole, is always the one used)
  let P = best.opt.multi ? null : plan(img.g, img.w, img.h, best.opt);
  if (best.p && (!P || P.score < best.score - 0.5)) P = planOf(scaleGrid(best.p.grid, best.sw, best.sh, img.w, img.h));
  const { boxes, L, grid } = P;
  if (typeof window !== 'undefined' && window.__tcfg) window.__grid = grid;
  const lines = new Uint8Array(img.w * img.h); for (let i = 0; i < lines.length; i++) lines[i] = grid.hz[i] | grid.v[i];
  if (!L || L.dayCols.length < 20) return { rows: [], geo: null };
  const nameCells = boxes.map((row, r) => ({ r, c: L.nameCol, box: row[L.nameCol], kind: 'name' }));
  const dayCells = []; boxes.forEach((row, r) => L.dayCols.forEach(c => dayCells.push({ r, c, box: row[c], kind: 'day' })));
  onProgress(0.25, 'Citesc numele');
  const nameLines = lines;
  const ns = buildSheet(img.g, img.w, img.h, nameCells, { nameW: 1300, lineH: 60, lines: nameLines });
  const n1 = slotTexts(ns, await ocr(ns.buf, ns.W, ns.H, { psm: '6', whitelist: NAME_WHITELIST }), true);
  const names = new Map(); ns.slots.forEach((sl, i) => { if (n1.get(i)?.t.trim()) names.set(sl.r, n1.get(i)); });
  // screen photo: the loose line mask also catches bold names → read them once more without it, the surer one stays
  if (best.opt.multi) {
    const nb = buildSheet(img.g, img.w, img.h, nameCells, { nameW: 1300, lineH: 60 });
    const n4 = slotTexts(nb, await ocr(nb.buf, nb.W, nb.H, { psm: '6', whitelist: NAME_WHITELIST }), true);
    nb.slots.forEach((sl, i) => { const a = n4.get(i), b = names.get(sl.r); if (a?.t.trim() && (!b || a.avg > b.avg)) names.set(sl.r, a); });
  }
  const missing = nameCells.filter(c => !names.has(c.r));
  for (const lh of [44, 80]) {
    const left = missing.filter(c => !names.has(c.r)); if (!left.length) break;
    const ns2 = buildSheet(img.g, img.w, img.h, left, { nameW: 1300, lineH: lh, lines: nameLines });
    const n2 = slotTexts(ns2, await ocr(ns2.buf, ns2.W, ns2.H, { psm: '6', whitelist: NAME_WHITELIST }), true);
    ns2.slots.forEach((sl, i) => { if (n2.get(i)?.t.trim()) names.set(sl.r, n2.get(i)); });
  }
  const passes = []; let sheet = null;
  const glyphs = [0.72, 0.5];
  for (const [gi, glyph] of glyphs.entries()) {
    onProgress(0.4 + gi * 0.28, `Citesc turele (${gi + 1}/${glyphs.length})`);
    const sh = buildSheet(img.g, img.w, img.h, dayCells, { nameW: 0, slot: 160, glyph, lines });
    sheet ||= sh; if (typeof window !== 'undefined' && window.__tcfg) (window.__dsheets ||= []).push(sh);
    passes.push(slotTexts(sh, await ocr(sh.buf, sh.W, sh.H, { psm: '6', whitelist: best.opt.multi ? SCREEN_WHITELIST : DAY_WHITELIST }), false));
  }
  // one more reading on the smooth grey picture of every cell: red text, shaded cells and the thin letters of a screen
  // photo come out broken in black/white, whole in grey
  // (only for a photo of a screen: on a printed sheet the black/white readings are the better ones)
  if (best.opt.multi) {
    onProgress(0.84, 'Citesc turele (3/3)');
    const gsh = graySheet(img.g, img.w, img.h, dayCells, { h: 72, slot: 170, tight: true });
    if (typeof window !== 'undefined' && window.__tcfg) (window.__dsheets ||= []).push(gsh);
    if (gsh.slots.length === sheet.slots.length) passes.push(slotTexts(gsh, await ocr(gsh.buf, gsh.W, gsh.H, { psm: '6', whitelist: SCREEN_WHITELIST }), false));
  }
  if (typeof window !== 'undefined' && window.__tcfg) window.__passes = passes.map(p => Object.fromEntries(sheet.slots.map((s, i) => [s.r + ':' + s.c, p.get(i)?.t + '/' + Math.round(p.get(i)?.conf ?? 0)])));
  const labs = decideCells(sheet.slots, passes, passes.length === 3 ? [1, 1, 2.2] : []);
  const per = boxes.map(() => []); const altsPer = boxes.map(() => []);
  sheet.slots.forEach((s, i) => { per[s.r].push(labs[i]); altsPer[s.r].push(labs.alts[i] || []); });
  // CO and COS look alike in a photo; COS comes in runs: a CO stuck to a COS run on one side and not to a CO on the
  // other belongs to the run
  for (const row of per) for (let d = 0; d < row.length; d++) if (row[d] === 'CO') {
    const p = row[d - 1], n = row[d + 1];
    if ((p === 'COS' && n !== 'CO') || (n === 'COS' && p !== 'CO')) row[d] = 'COS';
  }
  // one day of a leave code stuck to a run (2+) of another leave code, the other side not continuing it: the run's
  // code (CO/COS/CM/CURS look alike in a photo, and a run rarely changes kind for a single day)
  const LEAVE = ['CO', 'CM', 'COS', 'CURS'];
  for (const row of per) for (let d = 0; d < row.length; d++) if (LEAVE.includes(row[d])) {
    const x = row[d], p = row[d - 1], n = row[d + 1];
    if (LEAVE.includes(p) && p !== x && row[d - 2] === p && n !== x) row[d] = p;
    else if (LEAVE.includes(n) && n !== x && row[d + 2] === n && p !== x) row[d] = n;
    else if (LEAVE.includes(p) && p !== x && p === n) row[d] = p;
  }
  // what still isn't a shift code, inside a run of leave / sick leave / course: the run's code
  for (const row of per) for (let d = 0; d < row.length; d++) if (!CODES.has(row[d])) {
    const p = row[d - 1], n = row[d + 1];
    if (['CO', 'CM', 'COS', 'CURS'].includes(p) && (n === p || n == null || !CODES.has(n))) row[d] = p;
    else if (['CO', 'CM', 'COS', 'CURS'].includes(n) && p == null) row[d] = n;
  }
  // the totals rows (SCHIMB 1, SCHIMB 2, SCHIMB 3, LIBER): read again as numbers, then used to check every day
  const nameOf = r => (names.get(r)?.t || '').replace(/\s+/g, ' ').trim();
  const tRows = boxes.map((_, r) => r).filter(r => /SCH[IL1]MB|LIBER/i.test(nameOf(r)));
  const totals = {}; let checks = null;
  if (tRows.length) {
    onProgress(0.9, 'Verific cu totalurile din tabel');
    const cells = dayCells.filter(c => tRows.includes(c.r));
    // three readings of every total (smooth gray sheet + two binarised sheets), one digit per cell, majority wins
    const bestDigit = (sheet, res) => { const out = new Map(); const syms = res.symbols.map(x => ({ t: x.text, conf: x.confidence ?? 0, cx: (x.bbox.x0 + x.bbox.x1) / 2, cy: (x.bbox.y0 + x.bbox.y1) / 2 }));
      sheet.slots.forEach((sl, i) => { const in_ = syms.filter(x => x.cy >= sl.y0 - 12 && x.cy <= sl.y1 + 12 && x.cx >= sl.x0 && x.cx < sl.x1 && /\d/.test(x.t)); if (!in_.length) return;
        const mid = (sl.x0 + sl.x1) / 2; const b = in_.sort((a, c) => (c.conf - Math.abs(c.cx - mid) * .3) - (a.conf - Math.abs(a.cx - mid) * .3))[0]; out.set(i, { t: b.t, conf: b.conf }); });
      return out; };
    const tsh = graySheet(img.g, img.w, img.h, cells);
    if (typeof window !== 'undefined' && window.__tcfg) window.__tsheet = { W: tsh.W, H: tsh.H, buf: Array.from(tsh.buf) };
    const readsT = [bestDigit(tsh, await ocr(tsh.buf, tsh.W, tsh.H, { psm: '6', whitelist: '0123456789' }))];
    { const g2 = graySheet(img.g, img.w, img.h, cells, { h: 110, slot: 170 }); readsT.push(bestDigit(g2, await ocr(g2.buf, g2.W, g2.H, { psm: '6', whitelist: '0123456789' }))); }
    // both sizes agree, or one of them is very sure; otherwise the day is not checked (better unchecked than wrong)
    const read = tsh.slots.map((sl, i) => { const a1 = readsT[0].get(i), a2 = readsT[1].get(i);
      if (a1 && a2 && a1.t === a2.t) return a1.t; const sure = [a1, a2].filter(x => x && x.conf >= 90).sort((x, y) => y.conf - x.conf)[0]; return sure ? sure.t : null; });
    // a totals row uses only a few digits (shift counts are 2 or 4 here): a reading outside the row's own digits is
    // replaced by the closest shape among them, learned from the sure cells of the same row
    tsh.slots.forEach(sl => { const cw = sl.x1 - sl.x0, ch = sl.y1 - sl.y0, px = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let xx = 0; xx < cw; xx++) px[y * cw + xx] = tsh.buf[(sl.y0 + y) * tsh.W + sl.x0 + xx] < 150 ? 0 : 255;
      sl.feat = inkFeature({ px, cw, ch }); });
    for (const r of tRows.filter(r => /SCH/i.test(nameOf(r)))) {   // LIBER uses many digits: left as read
      const idx = tsh.slots.map((sl, i) => i).filter(i => tsh.slots[i].r === r);
      const sure = idx.filter(i => { const a1 = readsT[0].get(i), a2 = readsT[1].get(i); return a1 && a2 && a1.t === a2.t; });
      const tpl = new Map(); for (const i of sure) if (tsh.slots[i].feat) (tpl.get(read[i]) || tpl.set(read[i], []).get(read[i])).push(tsh.slots[i].feat);
      const vocab = [...tpl.entries()].filter(([, fs]) => fs.length >= 3);
      if (!vocab.length) continue;
      for (const i of idx) {
        if (!tsh.slots[i].feat) continue;
        if (read[i] != null && vocab.some(([t]) => t === read[i])) continue;   // a digit the row uses often: keep
        const ranked = vocab.map(([t, fs]) => ({ t, d: fs.reduce((m, f) => Math.min(m, featDist(tsh.slots[i].feat, f)), 9) })).sort((x, y) => x.d - y.d);
        read[i] = ranked[0].d < 0.35 && (!ranked[1] || ranked[1].d - ranked[0].d > 0.03) ? ranked[0].t : null;  // unsure → that day isn't checked
      }
    }
    const vals = new Map(); tsh.slots.forEach((sl, i) => { (vals.get(sl.r) || vals.set(sl.r, []).get(sl.r)).push(parseInt(read[i] ?? '', 10)); });
    let k = 0;
    for (const r of tRows) { if (/LIBER/i.test(nameOf(r))) totals.L = vals.get(r); else if (k < 3) totals[String(++k)] = vals.get(r); }
    const firstT = Math.min(...tRows);
    const people = boxes.map((_, r) => r).filter(r => r < firstT && /[A-ZĂÂÎȘȚ]{3,}\s+[A-ZĂÂÎȘȚ]{2,}/i.test(nameOf(r)) && !/numele|prenume/i.test(nameOf(r)));
    const nDays = Math.min(L.dayCols.length, ...Object.values(totals).map(v => v.length));
    checks = { ...repairByTotals(per, altsPer, people, totals, Math.min(nDays, 31)), totals };
  }
  const rows = [['', ...L.dayCols.map((_, k) => String(k + 1))]];
  const rowOf = [];
  boxes.forEach((_, r) => {
    const raw = (names.get(r)?.t || '').replace(/\s+/g, ' ').trim();
    rows.push([raw, ...per[r]]); rowOf.push(r);
  });
  onProgress(1, 'Gata');
  return { rows, checks, geo: { g: img.g, w: img.w, h: img.h, boxes, dayCols: L.dayCols, nameCol: L.nameCol } };
}
