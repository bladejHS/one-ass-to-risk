// Romanian legal holidays + split of worked hours into night / weekend / holiday.
const pad = n => String(n).padStart(2, '0');
const k = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Orthodox Easter (Julian computus + 13 days, valid 1900–2099). */
export function orthodoxEaster(y) {
  const a = y % 4, b = y % 7, c = y % 19;
  const d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
  return new Date(y, month - 1, day + 13);
}

const cache = {};
/** { 'YYYY-MM-DD': 'name' } for one year — Codul muncii art. 139. */
export function holidays(y) {
  if (cache[y]) return cache[y];
  const H = {};
  const add = (m, d, n) => { H[`${y}-${pad(m)}-${pad(d)}`] = n; };
  add(1, 1, 'Anul Nou'); add(1, 2, 'Anul Nou'); add(1, 6, 'Boboteaza'); add(1, 7, 'Sf. Ioan'); add(1, 24, 'Unirea Principatelor');
  add(5, 1, 'Ziua Muncii'); add(6, 1, 'Ziua Copilului'); add(8, 15, 'Adormirea Maicii Domnului');
  add(11, 30, 'Sf. Andrei'); add(12, 1, 'Ziua Națională'); add(12, 25, 'Crăciunul'); add(12, 26, 'Crăciunul');
  const E = orthodoxEaster(y);
  const rel = (n, name) => { const d = new Date(E); d.setDate(d.getDate() + n); H[k(d)] = H[k(d)] ? `${H[k(d)]} · ${name}` : name; };
  rel(-2, 'Vinerea Mare'); rel(0, 'Paștele'); rel(1, 'Paștele'); rel(49, 'Rusaliile'); rel(50, 'Rusaliile');
  return (cache[y] = H);
}
export const holidayName = key => holidays(+key.slice(0, 4))[key] || '';

/** Hours of a shift starting on day `key`: {total, night, weekend, holiday}. Night = 22:00–06:00. */
export function splitHours(key, start, end) {
  const out = { total: 0, night: 0, weekend: 0, holiday: 0, wh: 0 };
  if (!start || !end) return out;
  const [y, m, d] = key.split('-').map(Number);
  const [h1, m1] = start.split(':').map(Number), [h2, m2] = end.split(':').map(Number);
  const s = new Date(y, m - 1, d, h1, m1);
  let e = new Date(y, m - 1, d, h2, m2);
  if (e <= s) e = new Date(y, m - 1, d + 1, h2, m2);
  const STEP = 5;
  for (let t = new Date(s); t < e; t = new Date(t.getTime() + STEP * 6e4)) {
    const h = t.getHours(), dow = t.getDay();
    out.total += STEP;
    if (h >= 22 || h < 6) out.night += STEP;
    const we = dow === 0 || dow === 6, hol = !!holidays(t.getFullYear())[k(t)];
    if (we) out.weekend += STEP;
    if (hol) out.holiday += STEP;
    if (we || hol) out.wh += STEP;
  }
  for (const f in out) out[f] /= 60;
  return out;
}
