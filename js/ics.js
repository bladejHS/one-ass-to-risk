// Calendar export (.ics) — opens in iPhone Calendar / Google Calendar.
const pad = n => String(n).padStart(2, '0');
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const day = k => k.replace(/-/g, '');
const escTxt = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

export function buildICS(S, keys) {
  const now = stamp(new Date());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//One Ass To Risk//RO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:One Ass To Risk'];
  for (const k of keys) {
    const t = S.types.find(x => x.id === S.shifts[k]);
    if (t) {
      L.push('BEGIN:VEVENT', `UID:oatr-${k}-${t.id}@oatr`, `DTSTAMP:${now}`);
      if (t.start && t.end) {
        const [y, m, d] = k.split('-').map(Number);
        const s = new Date(y, m - 1, d, ...t.start.split(':').map(Number));
        let e = new Date(y, m - 1, d, ...t.end.split(':').map(Number));
        if (e <= s) e = new Date(e.getTime() + 864e5);
        L.push(`DTSTART:${stamp(s)}`, `DTEND:${stamp(e)}`);
      } else {
        const [y, m, d] = k.split('-').map(Number);
        const n = new Date(y, m - 1, d + 1);
        L.push(`DTSTART;VALUE=DATE:${day(k)}`, `DTEND;VALUE=DATE:${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}`, 'TRANSP:TRANSPARENT');
      }
      L.push(`SUMMARY:${escTxt(t.name)}`, 'END:VEVENT');
    }
    for (const task of S.tasks[k] || []) {
      L.push('BEGIN:VEVENT', `UID:oatr-task-${task.id}@oatr`, `DTSTAMP:${now}`);
      if (task.time) {
        const [y, m, d] = k.split('-').map(Number);
        const s = new Date(y, m - 1, d, ...task.time.split(':').map(Number));
        L.push(`DTSTART:${stamp(s)}`, `DTEND:${stamp(new Date(s.getTime() + 30 * 6e4))}`);
      } else {
        const [y, m, d] = k.split('-').map(Number);
        const n = new Date(y, m - 1, d + 1);
        L.push(`DTSTART;VALUE=DATE:${day(k)}`, `DTEND;VALUE=DATE:${n.getFullYear()}${pad(n.getMonth() + 1)}${pad(n.getDate())}`, 'TRANSP:TRANSPARENT');
      }
      L.push(`SUMMARY:${escTxt('✓ ' + task.text)}`, 'END:VEVENT');
    }
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
