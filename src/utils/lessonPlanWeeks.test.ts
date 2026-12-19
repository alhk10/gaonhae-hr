import { termWeeks, weekOfDate } from './lessonPlanWeeks';
let fail = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fail++; console.error('FAIL', name, a, b); } };
const w = termWeeks('2027-01-02', '2027-03-25');
eq('week 1 starts on term start (Saturday)', w[0], { week: 1, start: '2027-01-02', end: '2027-01-08' });
eq('week 2 starts next Saturday', w[1]!.start, '2027-01-09');
eq('week 12', w[11], { week: 12, start: '2027-03-20', end: '2027-03-25' });
eq('current week', weekOfDate(w, '2027-01-10'), 2);
eq('before term -> 1', weekOfDate(w, '2026-11-01'), 1);
eq('after term -> last', weekOfDate(w, '2027-06-01'), w.length);
// Morley Term 4 2026: 21/09-11/12, break 05/10-16/10, 10 weeks
const m = termWeeks('2026-09-21', '2026-12-11', [{ start_date: '2026-10-05', end_date: '2026-10-16' }], 10);
eq('morley has 10 weeks', m.length, 10);
eq('morley week 3 after break', m[2]!.start, '2026-10-19');
eq('morley week 10', m[9]!.start, '2026-12-07');
eq('break date -> next teaching week', weekOfDate(m, '2026-10-07'), 3);
eq('sat term partial break keeps week', termWeeks('2027-01-02', '2027-03-25', [{ start_date: '2027-01-09', end_date: '2027-01-13' }])[1]!.start, '2027-01-09');
eq('sat term full sat-fri break skips week', termWeeks('2027-01-02', '2027-03-25', [{ start_date: '2027-01-09', end_date: '2027-01-15' }])[1]!.start, '2027-01-16');
if (fail) throw new Error(`${fail} failed`); console.log('lessonPlanWeeks ok');
