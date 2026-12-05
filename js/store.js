// All data lives on the phone (localStorage). With a PIN set, it is stored AES-GCM encrypted
// with a key derived from the PIN (PBKDF2) — without the PIN nobody can read it, not even from a backup of the browser.
const KEY = 'oatr:v1';
const ENC = 'oatr:enc';

export const PALETTE = ['#70A9FF', '#1264E8', '#3B82F6', '#22B8CF', '#8B5CF6', '#20B879', '#E8B94F', '#F97316', '#EF4444', '#64748B', '#94A3B8', '#0EA5E9'];

export const DEFAULT_TYPES = [
  { id: 'S1', name: 'Schimbul 1', code: 'S1', start: '06:00', end: '14:00', color: '#70A9FF', work: true },
  { id: 'S2', name: 'Schimbul 2', code: 'S2', start: '14:00', end: '22:00', color: '#1264E8', work: true },
  { id: 'S3', name: 'Schimbul 3', code: 'S3', start: '22:00', end: '06:00', color: '#6366F1', work: true },
  { id: 'T8', name: 'Tură de 8 ore', code: '8', start: '08:00', end: '16:00', color: '#0EA5E9', work: true },
  { id: 'Z', name: 'Tură de zi', code: 'Z', start: '08:00', end: '20:00', color: '#22B8CF', work: true },
  { id: 'N', name: 'Tură de noapte', code: 'N', start: '20:00', end: '08:00', color: '#4338CA', work: true },
  { id: 'CURS', name: 'Curs', code: 'Curs', start: '', end: '', color: '#8B5CF6', work: true },
  { id: 'L', name: 'Liber', code: 'L', start: '', end: '', color: '#94A3B8', work: false },
  { id: 'REC', name: 'Recuperare', code: 'R', start: '', end: '', color: '#E8B94F', work: false, recovery: true },
  { id: 'CO', name: 'Concediu de odihnă', code: 'CO', start: '', end: '', color: '#20B879', work: false },
  { id: 'COS', name: 'Concediu de antenă', code: 'COS', start: '', end: '', color: '#0D9488', work: false },
  { id: 'CM', name: 'Concediu medical', code: 'CM', start: '', end: '', color: '#EF4444', work: false },
];

const EMPTY_PROFILE = {
  nume: '', prenume: '', foto: '', email: '', telefon: '',
  institutie: 'Poliția Română', inspectorat: '', judet: '', structura: '', subunitate: '', functie: '', grad: '', gradatie: '', vechime: '', dataIncadrarii: '',
  salFunctie: '', majorareOUG: '', salGrad: '', salGradatie: '', majorareLunara: '', sporuri: [], retineri: '', deducere: '', hrana: '', echipare: '', program: '8',
};
const fresh = () => ({
  v: 1, types: JSON.parse(JSON.stringify(DEFAULT_TYPES)), shifts: {}, tasks: {}, days: {}, notes: {}, aliases: {}, prefName: '', created: Date.now(),
  profile: { ...EMPTY_PROFILE }, settings: { theme: 'dark', countdown: true, onboarded: false, pin: false, notif: true },
  team: [], swaps: [], leaves: [], recov: [], notifs: [], audit: [], roster: {}, payslips: {}, whPaid: {}, merits: {},
});

function valid(o) { return o && o.v === 1 && Array.isArray(o.types) && o.shifts && typeof o.shifts === 'object'; }
/** Older saves → current shape (nothing is thrown away). */
function migrate(o) {
  const f = fresh();
  for (const k of Object.keys(f)) if (o[k] == null) o[k] = f[k];
  // 2026-12-01, the user: "fă aplicația neagră la bază cu ceva albastru" → black is the default look (once)
  if (!o.settings.blackV1) { if (o.settings.theme === 'auto') o.settings.theme = 'dark'; o.settings.blackV1 = true; }
  if (!o.types.length) o.types = JSON.parse(JSON.stringify(DEFAULT_TYPES));
  // the "8" shift is 08:00–16:00 (also fixes a type created earlier from an unknown "8" code)
  const eight = o.types.find(t => t.id === 'T8' || String(t.code).trim() === '8');
  if (eight) { if (!eight.start) { eight.start = '08:00'; eight.end = '16:00'; eight.work = true; if (/^Tură 8$/.test(eight.name)) eight.name = 'Tură de 8 ore'; } }
  else o.types.splice(Math.max(0, o.types.findIndex(t => t.id === 'Z')), 0, { ...DEFAULT_TYPES.find(t => t.id === 'T8') });
  o.profile = { ...EMPTY_PROFILE, ...o.profile };
  o.settings = { ...f.settings, ...o.settings };
  if (!o.types.some(t => t.id === 'REC')) o.types.splice(Math.max(0, o.types.findIndex(t => t.id === 'L') + 1), 0, { ...DEFAULT_TYPES.find(t => t.id === 'REC') });
  if (!o.settings.onboarded && Object.keys(o.shifts).length) o.settings.onboarded = true;
  // 2026-12-05, the user: "COS = concediu de antenă" (not a work shift). A type made earlier from an unknown "COS"
  // (a "Tură COS" counted as work) becomes it, keeping the days already marked
  if (!o.types.some(t => t.id === 'COS')) {
    const old = o.types.find(t => String(t.code).trim().toUpperCase() === 'COS');
    if (old) {
      const was = old.id; Object.assign(old, { id: 'COS', name: 'Concediu de antenă', code: 'COS', start: '', end: '', work: false });
      for (const k of Object.keys(o.shifts || {})) if (o.shifts[k] === was) o.shifts[k] = 'COS';
      for (const row of Object.values(o.roster || {})) for (const k of Object.keys(row)) if (row[k] === was) row[k] = 'COS';
      for (const a of Object.keys(o.aliases || {})) if (o.aliases[a] === was) o.aliases[a] = 'COS';
    } else o.types.splice(Math.max(0, o.types.findIndex(t => t.id === 'CO') + 1), 0, { ...DEFAULT_TYPES.find(t => t.id === 'COS') });
  }
  // 2026-12-05, the user: "elimină verifică planificarea" → no review step, no leftover notices
  delete o.nameReview; delete o.readChecks;
  if (Array.isArray(o.notifs)) o.notifs = o.notifs.filter(n => n.go !== 'nume');
  return o;
}

export let S = fresh();
export let locked = false;
let cryptoKey = null, salt = null;

(function load() {
  if (localStorage.getItem(ENC)) { locked = true; return; }
  try { const r = JSON.parse(localStorage.getItem(KEY)); if (valid(r)) S = migrate(r); } catch { /* corrupt → fresh */ }
})();

/* ── crypto ── */
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pin, saltBytes) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: saltBytes, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function writeEncrypted() {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, new TextEncoder().encode(JSON.stringify(S)));
  localStorage.setItem(ENC, JSON.stringify({ salt: b64(salt), iv: b64(iv), data: b64(data) }));
  localStorage.removeItem(KEY);
}
/** Unlock with the PIN. Returns true when the PIN is right. */
export async function unlock(pin) {
  try {
    const blob = JSON.parse(localStorage.getItem(ENC));
    salt = unb64(blob.salt);
    cryptoKey = await deriveKey(pin, salt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, cryptoKey, unb64(blob.data));
    S = migrate(JSON.parse(new TextDecoder().decode(plain)));
    locked = false; return true;
  } catch { cryptoKey = null; return false; }
}
export async function setPin(pin) {
  salt = crypto.getRandomValues(new Uint8Array(16));
  cryptoKey = await deriveKey(pin, salt);
  S.settings.pin = true;
  await writeEncrypted();
}
export async function removePin() {
  S.settings.pin = false; cryptoKey = null;
  localStorage.removeItem(ENC);
  localStorage.setItem(KEY, JSON.stringify(S));
}
export const lockNow = () => { if (S.settings.pin) { locked = true; S = fresh(); cryptoKey = null; } };

let pending = null;
export function save() {
  if (locked) return;
  if (S.settings.pin && cryptoKey) { clearTimeout(pending); pending = setTimeout(() => writeEncrypted().catch(() => {}), 120); return; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* full */ }
}
export function replaceState(o) {
  if (!valid(o)) throw new Error('Fișierul nu este un backup WorkShift');
  const pin = S.settings.pin;
  S = migrate(o); S.settings.pin = pin && !!cryptoKey;
  save();
}
export function wipeAll() { localStorage.removeItem(KEY); localStorage.removeItem(ENC); S = fresh(); cryptoKey = null; locked = false; }

/* ── journal (audit) ── */
export function audit(what) {
  S.audit.unshift({ t: Date.now(), what });
  if (S.audit.length > 400) S.audit.length = 400;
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
