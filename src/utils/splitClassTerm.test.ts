import assert from 'node:assert/strict';
import { overlaySplitCoverage, resolveSplitCoverage, splitTermDiscounts } from './splitClassTerm';
import type { StripWeek } from './coverageWeeks';

const eq = (actual: unknown, expected: unknown) => assert.strictEqual(actual, expected);
const deepEq = (actual: unknown, expected: unknown) => assert.deepStrictEqual(actual, expected);
const isoDay = (offset: number) => new Date(Date.UTC(2027, 0, 4 + offset)).toISOString().slice(0, 10);
const weeks: StripWeek[] = Array.from({ length: 12 }, (_, index) => ({
  wk: index + 1,
  wstart: isoDay(index * 7),
  wend: isoDay(index * 7 + 6),
  paid: false,
  booked: false,
}));

const split = resolveSplitCoverage(weeks, [
  { id: 'weekday', weeks: 10 },
  { id: 'weekend', weeks: 2 },
]);
eq(split.error, undefined);
eq(split.starts["weekday"], weeks[0]!.wstart);
eq(split.starts["weekend"], weeks[10]!.wstart);

const occupied = overlaySplitCoverage(weeks, [{ id: 'weekday', weeks: 10, coverageStart: weeks[0]!.wstart }]);
eq(occupied[0]!.booked, true);
eq(occupied[9]!.booked, true);
eq(occupied[10]!.booked, false);

const overlap = resolveSplitCoverage(weeks, [
  { id: 'weekday', weeks: 10, coverageStart: weeks[0]!.wstart },
  { id: 'weekend', weeks: 2, coverageStart: weeks[9]!.wstart, label: 'Weekend class' },
]);
eq(overlap.error, 'Weekend class overlaps another class line on this invoice. Choose a different starting week.');

const beyond = resolveSplitCoverage(weeks, [
  { id: 'weekday', weeks: 10 },
  { id: 'weekend', weeks: 3 },
]);
eq(beyond.error, 'This class line needs 3 weeks, which would run beyond the end of this term.');

const full = splitTermDiscounts([{ id: 'weekday', weeks: 10 }, { id: 'weekend', weeks: 2 }], {
  termWeeks: 12,
  termStartDate: '2027-01-04',
  siblingAmount: 20,
  branch: 'Kembangan',
  now: new Date('2026-12-20T12:00:00+08:00'),
});
deepEq(full, {
  weekday: { early: 20, sibling: 20 },
  weekend: { early: 0, sibling: 0 },
});

const partial = splitTermDiscounts([{ id: 'weekday', weeks: 10 }, { id: 'weekend', weeks: 1 }], {
  termWeeks: 12,
  termStartDate: '2027-01-04',
  siblingAmount: 20,
  now: new Date('2026-12-20T12:00:00+08:00'),
});
deepEq(partial, {
  weekday: { early: 0, sibling: 5 },
  weekend: { early: 0, sibling: 0 },
});

const yishun2027 = splitTermDiscounts([{ id: 'weekday', weeks: 10 }, { id: 'weekend', weeks: 2 }], {
  termWeeks: 12,
  termStartDate: '2027-01-04',
  siblingAmount: 10,
  branch: 'Yishun',
  now: new Date('2026-12-31T12:00:00+08:00'),
});
deepEq(yishun2027["weekday"], { early: 15, sibling: 10 });
eq(yishun2027["weekend"]!.early, 0);

const afterStart = splitTermDiscounts([{ id: 'weekday', weeks: 10 }, { id: 'weekend', weeks: 2 }], {
  termWeeks: 12,
  termStartDate: '2027-01-04',
  siblingAmount: 20,
  now: new Date('2027-01-05T12:00:00+08:00'),
});
deepEq(afterStart["weekday"], { early: 0, sibling: 20 });

console.log('splitClassTerm tests passed');
