const KEY = 'oatr:v1';

export const PALETTE = ['#5AA9FF', '#7B83FF', '#2F6BFF', '#3CCFCF', '#9CC4FF', '#B58CFF', '#46D6A8', '#FFB65C', '#FF6B7A', '#5B6B8C', '#9AA7C7', '#E6EDFF'];

export const DEFAULT_TYPES = [
  { id: 'S1', name: 'Schimbul 1', code: 'S1', start: '06:00', end: '14:00', color: '#9CC4FF', work: true },
  { id: 'S2', name: 'Schimbul 2', code: 'S2', start: '14:00', end: '22:00', color: '#5AA9FF', work: true },
  { id: 'S3', name: 'Schimbul 3', code: 'S3', start: '22:00', end: '06:00', color: '#2F6BFF', work: true },
  { id: 'Z', name: 'Zi', code: 'Z', start: '08:00', end: '20:00', color: '#3CCFCF', work: true },
  { id: 'N', name: 'Noapte', code: 'N', start: '20:00', end: '08:00', color: '#7B83FF', work: true },
  { id: 'CURS', name: 'Curs', code: 'Curs', start: '', end: '', color: '#B58CFF', work: true },
  { id: 'L', name: 'Liber', code: 'L', start: '', end: '', color: '#5B6B8C', work: false },
  { id: 'CO', name: 'Concediu de odihnă', code: 'CO', start: '', end: '', color: '#46D6A8', work: false },
  { id: 'CM', name: 'Concediu medical', code: 'CM', start: '', end: '', color: '#FF6B7A', work: false },
];

const fresh = () => ({ v: 1, types: JSON.parse(JSON.stringify(DEFAULT_TYPES)), shifts: {}, tasks: {}, days: {}, notes: {}, aliases: {}, prefName: '', mateName: '', created: Date.now() });

function valid(o) {
  return o && o.v === 1 && Array.isArray(o.types) && o.shifts && typeof o.shifts === 'object';
}

function load() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY));
    if (valid(r)) { r.tasks ||= {}; r.days ||= {}; r.notes ||= {}; r.aliases ||= {}; r.prefName ||= ''; return r; }
  } catch { /* corrupt → fresh */ }
  return fresh();
}

export let S = load();
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full */ } };
export function replaceState(o) {
  if (!valid(o)) throw new Error('Fișier de backup invalid');
  o.tasks ||= {}; o.days ||= {}; o.notes ||= {}; o.aliases ||= {}; o.prefName ||= '';
  S = o; save();
}

export const typeById = id => (id == null ? null : S.types.find(t => t.id === id) || null);
export const mins = hhmm => { if (!hhmm) return null; const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
export function durationH(t) {
  if (!t) return 0;
  const a = mins(t.start), b = mins(t.end);
  if (a == null || b == null) return 0;
  let d = b - a; if (d <= 0) d += 1440;
  return d / 60;
}
export const newId = () => Math.random().toString(36).slice(2, 9);
export function nextColor() {
  const used = new Set(S.types.map(t => t.color));
  return PALETTE.find(c => !used.has(c)) || PALETTE[S.types.length % PALETTE.length];
}
