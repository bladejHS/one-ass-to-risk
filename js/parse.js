// Parsing of monthly shift plannings: spreadsheet grids, pasted text, lists, rotations.
// Pure functions — no DOM, no storage — so they can be tested with node --test.

const RO_MONTHS = ['ianuarie','februarie','martie','aprilie','mai','iunie','iulie','august','septembrie','octombrie','noiembrie','decembrie'];
const EN_MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

export const fold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, ' ').trim();
export const norm = s => fold(s).toUpperCase().replace(/\s+/g, ' ').replace(/[.;,:]+$/, '').trim();

const BUILTIN = {
  S1: ['S1', '1', 'I', 'SCH1', 'SCH 1', 'SCHIMB 1', 'SCHIMBUL 1', 'SCHIMBUL I', 'T1'],
  S2: ['S2', '2', 'II', 'SCH2', 'SCH 2', 'SCHIMB 2', 'SCHIMBUL 2', 'SCHIMBUL II', 'T2'],
  S3: ['S3', '3', 'III', 'SCH3', 'SCH 3', 'SCHIMB 3', 'SCHIMBUL 3', 'SCHIMBUL III', 'T3'],
  CURS: ['CURS', 'CURSURI', 'CR'],
  T8: ['8', 'T8', '8H', '8 H', '8-16', '08-16'],
  Z: ['Z', 'ZI', 'ZIUA', 'D', 'TZ'],
  N: ['N', 'NOAPTE', 'NOAPTEA', 'TN'],
  L: ['L', 'LB', 'LIBER', 'LIBERA', 'R', 'REPAUS', '-', '–', '—', 'LP', 'RL'],
  '24': ['24', '24H', '24 H', 'S24'],
  CO: ['CO', 'C', 'CONCEDIU', 'CONCEDIU ODIHNA', 'CONCEDIU DE ODIHNA'],
  COS: ['COS', 'ANTENA', 'CONCEDIU ANTENA', 'CONCEDIU DE ANTENA'],
  CM: ['CM', 'MEDICAL', 'CONCEDIU MEDICAL', 'BOALA'],
};

const RANGE = /^(\d{1,2})(?:[:.,h](\d{2}))?\s*[-–—/]\s*(\d{1,2})(?:[:.,h](\d{2}))?$/;
export function parseRange(t) {
  const m = RANGE.exec(String(t).trim());
  if (!m) return null;
  const h1 = +m[1], m1 = +(m[2] || 0), h2 = +m[3], m2 = +(m[4] || 0);
  if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) return null;
  return { start: `${pad(h1 % 24)}:${pad(m1)}`, end: `${pad(h2 % 24)}:${pad(m2)}` };
}

const cap = s => s.charAt(0) + s.slice(1).toLowerCase();

function resolveOne(t, types, aliases) {
  if (aliases[t] && types.some(x => x.id === aliases[t])) return { id: aliases[t], raw: t };
  let hit = types.find(x => norm(x.code) === t) || types.find(x => norm(x.name) === t);
  if (hit) return { id: hit.id, raw: t };
  for (const [id, list] of Object.entries(BUILTIN)) if (list.includes(t) && types.some(x => x.id === id)) return { id, raw: t };
  const r = parseRange(t);
  if (r) {
    hit = types.find(x => x.start === r.start && x.end === r.end);
    if (hit) return { id: hit.id, raw: t };
    return { unknown: true, raw: t, suggest: { name: `Tură ${r.start}–${r.end}`, code: t.replace(/\s/g, '').slice(0, 6), start: r.start, end: r.end, work: true } };
  }
  return null;
}

/** Map one cell to a shift type: {id} | {unknown, suggest} | null (empty). */
export function resolveToken(raw, types, aliases = {}) {
  const t = norm(raw);
  if (!t) return null;
  const direct = resolveOne(t, types, aliases);
  if (direct) return direct;
  if (t.includes(' ')) for (const part of t.split(' ')) { const r = resolveOne(part, types, aliases); if (r && !r.unknown) return { ...r, raw: t }; }
  return { unknown: true, raw: t, suggest: { name: t.length <= 4 ? `Tură ${t}` : cap(t), code: t.slice(0, 4), start: '', end: '', work: true } };
}

const intCell = v => {
  const s = fold(v).replace(/[:.)]+$/, '');
  if (!/^\d{1,2}$/.test(s) && !/^\d{1,2}\.0+$/.test(s)) return null;
  const n = parseInt(s, 10);
  return n >= 1 && n <= 31 ? n : null;
};

const DATE_RE = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\.?$/;
export function cellDate(v, ctx) {
  const s = fold(v).replace(/[:)]+$/, '');
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
  m = DATE_RE.exec(s);
  if (m) {
    let y = m[3] ? +m[3] : ctx.year; if (y < 100) y += 2000;
    const mo = +m[2] - 1, d = +m[1];
    if (mo < 0 || mo > 11 || d < 1 || d > daysIn(y, mo)) return null;
    return { y, m: mo, d };
  }
  const n = intCell(s);
  if (n) return n <= daysIn(ctx.year, ctx.month) ? { y: ctx.year, m: ctx.month, d: n } : null;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(+s);
    if (serial > 40000 && serial < 60000) {
      const dt = new Date(Date.UTC(1899, 11, 30) + serial * 864e5);
      return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
    }
  }
  return null;
}

const WD = new Set(['LUNI','MARTI','MIERCURI','JOI','VINERI','SAMBATA','DUMINICA','LU','MA','MI','JO','VI','SA','SI','DU','LUN','MAR','MIE','VIN','SAM','DUM','MON','TUE','WED','THU','FRI','SAT','SUN']);
const WD_LETTERS = new Set(['L','M','J','V','S','D', ...WD]);
function isWeekdayRow(tokens) {
  const t = tokens.map(norm);
  const inSet = t.filter(x => WD_LETTERS.has(x)).length;
  return inSet / t.length >= 0.9 && t.some(x => ['J','V','S','JO','VI','SA','JOI','VINERI','SAMBATA'].includes(x));
}

export function monthIndexOf(word) {
  const w = fold(word).toLowerCase();
  if (w.length < 3) return -1;
  let i = RO_MONTHS.findIndex(m => m === w || (w.length >= 3 && m.startsWith(w) && w.length >= 4));
  if (i < 0) i = EN_MONTHS.findIndex(m => m === w);
  return i;
}

/** Find a month (and year) written anywhere in a text, e.g. "PLANIFICARE DECEMBRIE 2026". */
export function detectMonth(text) {
  const words = fold(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const mi = RO_MONTHS.indexOf(words[i]) >= 0 ? RO_MONTHS.indexOf(words[i]) : EN_MONTHS.indexOf(words[i]);
    if (mi >= 0) {
      const y = words.slice(i + 1, i + 3).find(w => /^20\d{2}$/.test(w)) || words.slice(Math.max(0, i - 2), i).find(w => /^20\d{2}$/.test(w));
      return { month: mi, year: y ? +y : null };
    }
  }
  return null;
}

/** Row with the longest 1,2,3,… run of day numbers. */
export function findHeader(rows) {
  let best = null;
  rows.slice(0, 80).forEach((row, r) => {
    let run = null, bestRun = null;
    row.forEach((v, c) => {
      const n = intCell(v);
      if (n === 1) run = { cols: { [c]: 1 }, exp: 2 };
      else if (run && n === run.exp) { run.cols[c] = n; run.exp++; }
      if (run && (!bestRun || run.exp > bestRun.exp)) bestRun = { cols: { ...run.cols }, exp: run.exp };
    });
    if (bestRun) {
      const count = bestRun.exp - 1;
      if (count >= 20 && (!best || count > best.count)) best = { row: r, cols: bestRun.cols, count };
    }
  });
  return best;
}

function gridCandidates(rows, header, ctx) {
  const cols = Object.keys(header.cols).map(Number);
  const first = Math.min(...cols);
  const last = daysIn(ctx.year, ctx.month);
  const out = [];
  rows.forEach((row, r) => {
    if (r === header.row) return;
    const entries = [];
    for (const c of cols) {
      const d = header.cols[c];
      const v = fold(row[c]);
      if (v && d <= last) entries.push({ key: key(ctx.year, ctx.month, d), raw: v });
    }
    if (entries.length < 5) return;
    if (entries.filter(e => norm(e.raw).length <= 13).length / entries.length < 0.8) return;
    if (isWeekdayRow(entries.map(e => e.raw))) return;
    let label = '';
    row.slice(0, first).forEach(v => { const s = fold(v); if (s && !/^\d+\.?$/.test(s) && s.length > label.length) label = s; });
    out.push({ label: label || `Rândul ${r + 1}`, entries });
  });
  return out;
}

function listFromRows(rows, ctx) {
  const entries = [];
  for (const row of rows) {
    const cells = row.map(fold);
    let i = cells.findIndex(c => c && cellDate(c, ctx));
    if (i < 0) continue;
    const d = cellDate(cells[i], ctx);
    const rest = cells.slice(i + 1).filter(c => c && !WD.has(norm(c)) && !/^[:=>]$/.test(c));
    if (!rest.length) continue;
    entries.push({ key: key(d.y, d.m, d.d), raw: rest[0] });
  }
  return entries;
}

/** Spreadsheet rows (array of arrays of strings). */
export function parseRows(rows, ctx) {
  rows = rows.map(r => (r || []).map(v => (v == null ? '' : String(v))));
  const header = findHeader(rows);
  if (header) {
    const candidates = gridCandidates(rows, header, ctx);
    if (candidates.length) return { kind: 'grid', candidates };
  }
  const list = listFromRows(rows, ctx);
  if (list.length >= 3) return { kind: 'list', candidates: [{ label: 'Planificarea', entries: list }] };
  const flat = rows.flat().map(fold).filter(Boolean);
  return parseText(flat.join(' '), ctx);
}

/** Pasted text: tab grid, CSV, "1 Z" lines, "01.12 08-20" lines, or a plain sequence "Z N L L …". */
export function parseText(text, ctx) {
  const lines = String(text ?? '').replace(/\r/g, '').split('\n').map(l => l.replace(/ /g, ' ')).filter(l => l.trim());
  if (!lines.length) return { kind: 'none', candidates: [] };
  for (const sep of ['\t', ';']) {
    if (lines.filter(l => l.split(sep).length >= 5).length >= 2) return parseRows(lines.map(l => l.split(sep)), ctx);
  }
  if (lines.filter(l => l.split(',').length >= 8).length >= 2) return parseRows(lines.map(l => l.split(',')), ctx);

  const dated = [], seq = [];
  let afterHeader = false;
  for (const line of lines) {
    const l = line.replace(/(?<![\d./-])(\d{1,2}(?:[:.]\d{2})?)\s*[-–—]\s*(\d{1,2}(?:[:.]\d{2})?)(?![\d./-])/g, '$1-$2');
    let toks = l.split(/[\s|;,]+/).filter(Boolean).filter(t => !WD.has(norm(t)) && monthIndexOf(t) < 0 && !/^20\d{2}$/.test(t));
    if (!toks.length) continue;
    if (toks.length >= 20 && toks.every((t, i) => intCell(t) === i + 1)) { afterHeader = true; continue; }
    const d = !afterHeader && toks.length >= 2 && toks.length <= 3 ? cellDate(toks[0], ctx) : null;
    if (d) {
      let rest = toks.slice(1);
      if (rest.length > 1 && /^[-–—:=>]+$/.test(rest[0])) rest = rest.slice(1);
      dated.push({ key: key(d.y, d.m, d.d), raw: rest.join(' ') });
      continue;
    }
    seq.push(...toks);
  }
  if (dated.length && dated.length >= seq.length) return { kind: 'list', candidates: [{ label: 'Planificarea', entries: dated }] };
  if (seq.length) {
    const n = Math.min(seq.length, daysIn(ctx.year, ctx.month));
    const entries = seq.slice(0, n).map((raw, i) => ({ key: key(ctx.year, ctx.month, i + 1), raw }));
    return { kind: 'seq', candidates: [{ label: 'Planificarea', entries }] };
  }
  return { kind: 'none', candidates: [] };
}

/** Rotation like Z N L L from a start date to the end of the n-th month. */
export function rotation(pattern, startKey, months = 1) {
  if (!pattern.length) return [];
  const [y, m, d] = startKey.split('-').map(Number);
  const end = new Date(y, m - 1 + months, 0);
  const out = [];
  for (let dt = new Date(y, m - 1, d), i = 0; dt <= end; dt.setDate(dt.getDate() + 1), i++) {
    out.push({ key: key(dt.getFullYear(), dt.getMonth(), dt.getDate()), id: pattern[i % pattern.length] });
  }
  return out;
}

/* ───── name matching: "Bet", "beteringhe", "Felix" all find "Beteringhe Felix-Andrei" ───── */
const nameToks = s => fold(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(t => t.length > 0 && !/^\d+$/.test(t));
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}
/** 0 = no match, higher = better. Every typed word must match the start of (or almost) a word of the label. */
export function nameScore(label, query) {
  const q = nameToks(query), L = nameToks(label);
  if (!q.length || !L.length) return 0;
  let score = 0;
  for (const t of q) {
    let best = 0;
    for (const w of L) {
      if (w === t) best = Math.max(best, 3);
      else if (w.startsWith(t)) best = Math.max(best, 2 + t.length / w.length * 0.9);
      else if (t.length >= 4 && (lev(t, w) <= (t.length >= 7 ? 2 : 1) || lev(t, w.slice(0, t.length)) <= 1)) best = Math.max(best, 1.2);
    }
    if (!best) return 0;
    score += best;
  }
  return score;
}
/** Indices of candidates matching a typed name, best first. */
export function matchNames(labels, query) {
  return labels.map((l, i) => ({ i, s: nameScore(l, query) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.i);
}
