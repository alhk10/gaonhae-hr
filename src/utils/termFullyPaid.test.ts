import { isTermFullyPaid } from './termFullyPaid';
const eq = (a: unknown, b: unknown, m: string) => { if (a !== b) throw new Error(`${m}: ${a} !== ${b}`); };
eq(isTermFullyPaid([{ plan: 'four_weeks', weeks: 4 }], 12), false, '4 of 12 weeks is not paid');
eq(isTermFullyPaid([1, 2, 3].map(() => ({ plan: 'four_weeks', weeks: 4 })), 12), true, 'three 4-week plans cover 12 weeks');
eq(isTermFullyPaid([{ quantity: 12 }], 12), true, 'full-term quantity is paid');
eq(isTermFullyPaid([{ quantity: 3 }], 12), false, "Finn: 3 of 12 weeks is not paid");
eq(isTermFullyPaid([{ quantity: 6 }], 6), true, 'late joiner paying all remaining weeks is paid');
console.log('termFullyPaid ok');

import { termCoverage } from './termFullyPaid';
const T4 = { termStart: '2026-09-29', termEnd: '2026-12-20', termWeeks: 12 };
const ronan = termCoverage({ ...T4, firstInvoiceDate: '2026-09-25', paidWeeks: 4, today: '2026-10-15' });
eq(ronan.paidToday, true, 'Ronan 4 weeks: paid in October');
eq(ronan.coveredUntil, '2026-10-26', 'Ronan covered until 26/10');
eq(termCoverage({ ...T4, firstInvoiceDate: '2026-09-25', paidWeeks: 4, today: '2026-11-12' }).paidToday, false, 'Ronan unpaid in November');
eq(ronan.remainingWeeks, 8, 'Ronan owes 8 more weeks');
eq(ronan.gradingEligible, false, '4 of 12 weeks is below 50% for grading');
eq(termCoverage({ ...T4, firstInvoiceDate: '2026-09-25', paidWeeks: 6, today: '2026-11-12' }).gradingEligible, true, '6 of 12 weeks (50%) can grade');
const finn = termCoverage({ ...T4, firstInvoiceDate: '2026-11-11', paidWeeks: 3, today: '2026-11-12' });
eq(finn.isLateJoiner, true, 'Finn joined late');
eq(finn.paidToday, true, 'Finn paid today');
eq(finn.coveredUntil, '2026-12-01', 'Finn covered until 01/12');
eq(finn.remainingWeeks, 3, 'Finn owes 3 more weeks');
eq(finn.gradingEligible, true, 'late joiner exempt from 50% rule');
eq(termCoverage({ ...T4, firstInvoiceDate: '2026-09-20', paidWeeks: 12, today: '2026-12-15' }).paidToday, true, 'full term paid until term end');
console.log('termCoverage ok');

// Returning student, October-only invoice issued mid-November: counts from term start
const skye = termCoverage({ ...T4, firstInvoiceDate: '2026-11-14', returningStudent: true, paidWeeks: 4, today: '2026-11-17' });
eq(skye.paidToday, false, 'Skye (returning) unpaid in November with 4 weeks');
eq(termCoverage({ ...T4, firstInvoiceDate: '2026-11-14', returningStudent: true, paidWeeks: 4, today: '2026-10-10' }).paidToday, true, 'returning 4 weeks paid in October');
eq(termCoverage({ ...T4, firstInvoiceDate: '2026-11-14', returningStudent: true, paidWeeks: 8, today: '2026-11-17' }).paidToday, true, 'Oct+Nov paid in November');

{
  const base = { termStart: '2026-09-29', termEnd: '2026-12-20', termWeeks: 12, firstInvoiceDate: '2026-11-25', returningStudent: true };
  const lateWeeks = { ...base, paidWeeks: 8, ranges: [{ start: '2026-10-26', end: '2026-12-20', weeks: 8 }] };
  eq(termCoverage({ ...lateWeeks, today: '2026-12-08' }).paidToday, true, '8 weeks recorded for weeks 5-12 is paid in December');
  eq(termCoverage({ ...lateWeeks, today: '2026-10-06' }).paidToday, false, '8 weeks recorded for weeks 5-12 is not paid in early October');
  eq(termCoverage({ ...base, paidWeeks: 8, today: '2026-12-08' }).paidToday, false, '8 weeks with no recorded period count from term start');
}
