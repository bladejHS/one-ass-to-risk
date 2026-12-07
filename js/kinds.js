// Which built-in kind a shift type is (2026-12-07, the user: "asigură-te că statisticile sunt sincronizate cu
// calendarul"). A planning received from the team can bring its own copy of Liber / CO / CM (another id, same code),
// so the statistics look at the code too, never only at the id.
const BASE = ['L', 'REC', 'CO', 'COS', 'CM'];

/** 'L' | 'REC' | 'CO' | 'COS' | 'CM' for a day off of that kind, otherwise null (work shifts are never a day off). */
export function baseKind(t) {
  if (!t) return null;
  if (BASE.includes(t.id)) return t.id;
  if (t.recovery) return 'REC';
  if (t.work) return null;
  const c = String(t.code || '').trim().toUpperCase();
  if (c === 'R') return 'REC';
  return BASE.includes(c) ? c : null;
}
export const isLeave = t => ['CO', 'COS', 'CM'].includes(baseKind(t));
export const isFreeDay = t => ['L', 'REC'].includes(baseKind(t));
