export const MONTHS = ['ianuarie','februarie','martie','aprilie','mai','iunie','iulie','august','septembrie','octombrie','noiembrie','decembrie'];
export const MONTHS_SHORT = ['ian','feb','mar','apr','mai','iun','iul','aug','sep','oct','noi','dec'];
export const DOW = ['Duminică','Luni','Marți','Miercuri','Joi','Vineri','Sâmbătă'];
export const DOW_SHORT = ['Du','Lu','Ma','Mi','Jo','Vi','Sâ'];
export const DOW_MON = ['Lu','Ma','Mi','Jo','Vi','Sâ','Du'];

const pad = n => String(n).padStart(2, '0');
export const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const keyOf = dt => key(dt.getFullYear(), dt.getMonth(), dt.getDate());
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const monIndex = dt => (dt.getDay() + 6) % 7;
export const todayKey = () => keyOf(new Date());
export const shiftMonth = (y, m, n) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; };
export const longDate = k => { const d = parseKey(k); return `${DOW[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const shortDate = k => { const d = parseKey(k); return `${DOW_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`; };
