import test from 'node:test';
import assert from 'node:assert/strict';
import { parseText, parseRows, resolveToken, detectMonth, rotation, parseRange } from '../js/parse.js';

const types = [
  { id: 'Z', name: 'Tură de zi', code: 'Z', start: '08:00', end: '20:00' },
  { id: 'N', name: 'Tură de noapte', code: 'N', start: '20:00', end: '08:00' },
  { id: 'S1', name: 'Schimbul 1', code: 'S1', start: '06:00', end: '14:00' },
  { id: 'S2', name: 'Schimbul 2', code: 'S2', start: '14:00', end: '22:00' },
  { id: 'S3', name: 'Schimbul 3', code: 'S3', start: '22:00', end: '06:00' },
  { id: 'CURS', name: 'Curs', code: 'Curs', start: '', end: '' },
  { id: 'T8', name: 'Tură de 8 ore', code: '8', start: '08:00', end: '16:00' },
  { id: 'L', name: 'Liber', code: 'L', start: '', end: '' },
  { id: 'CO', name: 'Concediu', code: 'CO', start: '', end: '' },
  { id: 'CM', name: 'Concediu medical', code: 'CM', start: '', end: '' },
];
const ctx = { year: 2026, month: 11 }; // decembrie 2026

test('tokens map to types', () => {
  assert.equal(resolveToken('z', types).id, 'Z');
  assert.equal(resolveToken('Noapte', types).id, 'N');
  assert.equal(resolveToken('8-20', types).id, 'Z');
  assert.equal(resolveToken('20:00 - 08:00', types).id, 'N');
  assert.equal(resolveToken('liberă', types).id, 'L');
  assert.equal(resolveToken('', types), null);
  const u = resolveToken('7-15', types);
  assert.ok(u.unknown); assert.equal(u.suggest.start, '07:00'); assert.equal(u.suggest.end, '15:00');
  assert.equal(resolveToken('Schimbul 2', types).id, 'S2');
  assert.equal(resolveToken('3', types).id, 'S3');
  assert.equal(resolveToken('22-6', types).id, 'S3');
  assert.equal(resolveToken('curs', types).id, 'CURS');
  assert.equal(resolveToken('8', types).id, 'T8');
  assert.equal(resolveToken('8-16', types).id, 'T8');
  assert.equal(resolveToken('X9', types, { X9: 'CO' }).id, 'CO');
});

test('range parsing', () => {
  assert.deepEqual(parseRange('7.30-15.30'), { start: '07:30', end: '15:30' });
  assert.equal(parseRange('Z'), null);
});

test('plain sequence fills month from day 1', () => {
  const r = parseText('Z N L L Z N L L', ctx);
  assert.equal(r.kind, 'seq');
  const e = r.candidates[0].entries;
  assert.equal(e.length, 8);
  assert.deepEqual(e[0], { key: '2026-12-01', raw: 'Z' });
  assert.deepEqual(e[7], { key: '2026-12-08', raw: 'L' });
});

test('dated lines', () => {
  const r = parseText('1 Z\n2 - N\nMarți 3 08 - 20\n04.12.2026 L\n5: CO', ctx);
  assert.equal(r.kind, 'list');
  const e = r.candidates[0].entries;
  assert.deepEqual(e.map(x => x.key), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(e.map(x => x.raw), ['Z', 'N', '08-20', 'L', 'CO']);
});

test('header line of days followed by codes', () => {
  const days = Array.from({ length: 31 }, (_, i) => i + 1).join(' ');
  const codes = Array.from({ length: 31 }, (_, i) => ['Z', 'N', 'L', 'L'][i % 4]).join(' ');
  const r = parseText(`${days}\n${codes}`, ctx);
  assert.equal(r.candidates[0].entries.length, 31);
  assert.equal(r.candidates[0].entries[30].raw, 'L');
});

test('excel grid with several people and a weekday row', () => {
  const head = ['Nr', 'Nume', ...Array.from({ length: 31 }, (_, i) => String(i + 1))];
  const wd = ['', '', ...Array.from({ length: 31 }, (_, i) => 'LMMJVSD'[(i + 1) % 7])];
  const p1 = ['1', 'Popescu Ion', ...Array.from({ length: 31 }, (_, i) => ['Z', 'N', 'L', 'L'][i % 4])];
  const p2 = ['2', 'Ionescu Andrei', ...Array.from({ length: 31 }, (_, i) => ['8-20', '20-8', '', ''][i % 4])];
  const r = parseRows([['PLANIFICARE DECEMBRIE 2026'], head, wd, p1, p2], ctx);
  assert.equal(r.kind, 'grid');
  assert.deepEqual(r.candidates.map(c => c.label), ['Popescu Ion', 'Ionescu Andrei']);
  assert.equal(r.candidates[1].entries[0].raw, '8-20');
  assert.equal(r.candidates[1].entries.length, 16);
});

test('csv list with dates', () => {
  const r = parseText('Data;Zi;Tura;;\n01.12.2026;Luni;Z;;\n02.12.2026;Marti;N;;\n03.12.2026;Miercuri;L;;', ctx);
  assert.equal(r.kind, 'list');
  assert.deepEqual(r.candidates[0].entries.map(e => e.raw), ['Z', 'N', 'L']);
});

test('month detection', () => {
  assert.deepEqual(detectMonth('Planificare serviciu – Decembrie 2026'), { month: 11, year: 2026 });
  assert.deepEqual(detectMonth('luna IANUARIE'), { month: 0, year: null });
});

test('rotation goes to end of month', () => {
  const r = rotation(['Z', 'N', 'L', 'L'], '2026-12-30', 2);
  assert.equal(r[0].key, '2026-12-30');
  assert.equal(r.at(-1).key, '2027-01-31');
  assert.equal(r[4].id, 'Z');
});

test('numeric shift sequence on one line', () => {
  const r = parseText('1 2 3 L L 1 2 3 L L', ctx);
  assert.equal(r.kind, 'seq');
  assert.equal(r.candidates[0].entries.length, 10);
  assert.equal(r.candidates[0].entries[2].raw, '3');
  const d = parseText('1 Schimbul 1\n2 Schimbul 2\n3 L', ctx);
  assert.deepEqual(d.candidates[0].entries.map(e => e.raw), ['Schimbul 1', 'Schimbul 2', 'L']);
});

import { matchNames, nameScore } from '../js/parse.js';
import { wordsToRows } from '../js/ocr.js';
test('name search by first letters or one word', () => {
  const labels = ['Ag. Popescu Ion', 'Ag. sef Beteringhe Felix-Andrei', 'Ionescu Dan', 'Betea Mihai'];
  assert.equal(matchNames(labels, 'Beteringhe')[0], 1);
  assert.deepEqual(matchNames(labels, 'Bet').sort(), [1, 3]);
  assert.equal(matchNames(labels, 'felix')[0], 1);
  assert.equal(matchNames(labels, 'beteringe')[0], 1); // typo
  assert.equal(matchNames(labels, 'ion')[0], 0);
  assert.equal(nameScore('Popescu Ion', 'Vasile'), 0);
});

test('photo words become a table, even when the photo is tilted', () => {
  const words = [];
  const tilt = 0.03; // ~1.7°
  const W = (text, x, y) => words.push({ text, x0: x - 8, x1: x + 8, y0: y + tilt * x - 7, y1: y + tilt * x + 7 });
  for (let d = 1; d <= 31; d++) W(String(d), 300 + d * 40, 100);
  W('Popescu', 120, 140); W('Ion', 200, 140);
  W('Beteringhe', 110, 180); W('Felix-Andrei', 210, 180);
  for (let d = 1; d <= 31; d++) { if (d % 4 !== 0) W(['S1', 'S2', 'S3'][d % 3], 300 + d * 40, 140); W(['Z', 'N', 'L', 'L'][d % 4], 300 + d * 40, 180); }
  const rows = wordsToRows(words);
  const r = parseRows(rows, { year: 2026, month: 11 });
  assert.equal(r.kind, 'grid');
  const bet = r.candidates[matchNames(r.candidates.map(c => c.label), 'bet')[0]];
  assert.match(bet.label, /Beteringhe/);
  assert.equal(bet.entries.length, 31);
  assert.equal(bet.entries[0].raw, 'N');
  const pop = r.candidates.find(c => /Popescu/.test(c.label));
  assert.equal(pop.entries.find(e => e.key === '2026-12-04'), undefined);
  assert.equal(pop.entries.find(e => e.key === '2026-12-05').raw, 'S3');
});

import { orthodoxEaster, holidays, splitHours } from '../js/hours.js';
test('holidays and hour split', () => {
  assert.equal(orthodoxEaster(2026).toDateString(), new Date(2026, 3, 12).toDateString());
  assert.equal(orthodoxEaster(2027).toDateString(), new Date(2027, 4, 2).toDateString());
  assert.equal(holidays(2027)['2027-06-01'], 'Ziua Copilului');
  assert.equal(holidays(2026)['2026-06-01'], 'Ziua Copilului · Rusaliile');
  // Noapte 20–08 starting Saturday 2026-12-05: 12 h, night 22–06 = 8 h, weekend = all 12 (Sat night + Sun morning)
  assert.deepEqual(splitHours('2026-12-05', '20:00', '08:00'), { total: 12, night: 8, weekend: 12, holiday: 0, wh: 12 });
  // S3 22–06 on Thu 2026-12-24 → night 8, holiday 6 (Dec 25 00–06)
  assert.deepEqual(splitHours('2026-12-24', '22:00', '06:00'), { total: 8, night: 8, weekend: 0, holiday: 6, wh: 6 });
  // Friday S2 14–22 = no night
  assert.equal(splitHours('2026-12-04', '14:00', '22:00').night, 0);
});

import { parseLines, reconcile } from '../js/payslip.js';
test('payslip: OCR lines → fields, CNP dropped, arithmetic fills gaps', () => {
  const lines = ['BETERINGHE TEST # OCTOMBRIE 2026', 'CNP: 1234567890123', 'Salariu de functie (total)   6158', '- Salariu de functie   4430',
    '- Maj. samb., dum., sarbatori legale/libere neacordate 75%: 54 ore   1019', '- Majorare cf. art.VIII OUG 26/2024   709', 'Salariu de grad   1980',
    'Sporuri, indemnizatii', '- Conditii grele si toxic.   192', '- Ore de noapte   346', 'Total brut   8676', 'Majorare salariu lunar   335', 'Total brut realizat   9011',
    'Tontributia individuala la bugetul de stat   2253', 'TASS   50:', 'Deducere personala de baza (0 persoane in intretinere)   0', 'Ven:t impozabil   5857', 'TotaI impozit   588', 'Rest de plata   5266', 'Norme de hrana 1125', 'Norma de echipare 622'];
  const p = parseLines(lines);
  assert.equal(p.month, '2026-10');
  assert.equal(JSON.stringify(p).includes('1234567890123'), false);
  assert.deepEqual(p.sporuri, [{ name: 'Conditii grele si toxic.', amount: 192 }]);
  assert.equal(p.fields.whHours, 54);
  const r = reconcile(p);
  assert.equal(r.f.cass, 901); assert.equal(r.f.impozit, 586); assert.equal(r.f.retineri, 5); assert.equal(r.f.card, 7013);
  assert.ok(r.checks.every(c => c[1]));
});

import { baseKind, isLeave, isFreeDay } from '../js/kinds.js';
test('day-off kinds: built-in ids and copies from a team planning (other id, same code)', () => {
  assert.equal(baseKind({ id: 'L', code: 'L', work: false }), 'L');
  assert.equal(baseKind({ id: 'Tx81k2', code: 'L', work: false }), 'L');
  assert.equal(baseKind({ id: 'Tq1', code: 'cm', work: false }), 'CM');
  assert.equal(baseKind({ id: 'Tq2', code: 'R', work: false }), 'REC');
  assert.equal(baseKind({ id: 'S1', code: 'S1', work: true }), null);
  assert.equal(baseKind({ id: 'Tq3', code: 'L', work: true }), null);
  assert.equal(isLeave({ id: 'T9', code: 'CO', work: false }), true);
  assert.equal(isFreeDay({ id: 'T9', code: 'CO', work: false }), false);
  assert.equal(isFreeDay({ id: 'REC', code: 'R', work: false, recovery: true }), true);
  assert.equal(baseKind(null), null);
});
