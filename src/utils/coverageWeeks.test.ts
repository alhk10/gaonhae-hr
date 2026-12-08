import { coverageRange, defaultStartWeek, coverageMonths, type StripWeek } from './coverageWeeks';
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`); };

const term: StripWeek[] = Array.from({ length: 12 }, (_, i) => {
  const s = new Date(Date.UTC(2026, 8, 28 + i * 7));
  const e = new Date(s); e.setUTCDate(e.getUTCDate() + 6);
  return { wk: i + 1, wstart: s.toISOString().slice(0, 10), wend: e.toISOString().slice(0, 10), paid: i < 8, booked: false };
});

eq(defaultStartWeek(term), 9, 'defaults to the first unpaid week');
eq(defaultStartWeek(term.map((w) => (w.wk === 9 ? { ...w, booked: true } : w))), 10, 'skips weeks on another open invoice');
const r = coverageRange(term, 9, 4)!;
eq([r.from, r.to, r.start, r.end], [9, 12, '2026-11-23', '2026-12-20'], '4 weeks from week 9');
eq(coverageMonths(r.start, r.end), 'Nov–Dec', 'month label');
eq(coverageRange(term, 11, 4)!.to, 12, 'caps at the last teaching week');
eq(coverageMonths('2026-09-28', '2026-10-25'), 'Oct', 'single month');
console.log('coverageWeeks ok');
