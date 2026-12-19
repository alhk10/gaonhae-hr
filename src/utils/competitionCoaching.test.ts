import assert from 'node:assert/strict';
import { competitionCoachingQuote, competitionCoachingChoices } from './competitionCoaching';

const event = {
  coaching_pricing_mode: 'highest_category' as const, coaching_amount: 120, coaching_required: true, gst_inclusive: false,
  extra_lines: [
    { key: 'p', label: 'Individual Poomsae', amount: 100, coaching_amount: 120 },
    { key: 'k', label: 'Individual Kyorugi', amount: 100, coaching_amount: 120 },
    { key: 'm', label: 'Mixed pair', amount: 90, coaching_amount: 120 },
    { key: 'b', label: 'Kyukpa', amount: 30, coaching_amount: 60 },
    { key: 'a', label: 'Add-on', kind: 'other' as const, amount: 10, coaching_amount: 999 },
  ],
};
for (const i of [0, 1, 2]) assert.equal(competitionCoachingQuote(event, [i], true, .09).coachingBase, 120);
assert.equal(competitionCoachingQuote(event, [3], true, .09).coachingBase, 60);
assert.equal(competitionCoachingQuote(event, [0, 1, 2], true, .09).coachingBase, 120);
assert.equal(competitionCoachingQuote(event, [0, 1, 3], true, .09).coachingBase, 120);
assert.equal(competitionCoachingQuote(event, [3, 4], true, .09).coachingBase, 60);
assert.equal(competitionCoachingQuote(event, [3], true, .09).totalAmount, 98.1);
assert.equal(competitionCoachingQuote(event, [0, 3], true, .09).totalAmount, 272.5);
assert.equal(competitionCoachingQuote({ ...event, gst_inclusive: true }, [3], true, .09).totalAmount, 90);
assert.equal(competitionCoachingQuote({ ...event, coaching_pricing_mode: 'flat' }, [3], true, .09).totalAmount, 163.5);
assert.equal(competitionCoachingQuote({ ...event, coaching_required: false }, [3], false, .09).totalAmount, 98.1);
assert.equal(competitionCoachingQuote({ ...event, coaching_pricing_mode: 'flat', coaching_required: false }, [3], false, .09).totalAmount, 32.7);
assert.deepEqual(competitionCoachingChoices(event, [3], .09).map(c => [c.amount, c.checked]), [[60, true], [120, false]]);
assert.deepEqual(competitionCoachingChoices(event, [3], .09).map(c => c.label), ['Kyukpa Coaching Fee', 'Standard Coaching Fee']);
assert.deepEqual(competitionCoachingChoices(event, [0], .09).map(c => [c.amount, c.checked]), [[60, false], [120, true]]);
assert.deepEqual(competitionCoachingChoices(event, [0, 1, 2, 3], .09).map(c => [c.amount, c.checked]), [[60, false], [120, true]]);
assert.ok(competitionCoachingChoices(event, [], .09).every(c => !c.checked));
const breakingEvent = {
  ...event,
  extra_lines: [
    ...event.extra_lines.slice(0, 3),
    { key: 'knife', label: 'Knifehand Breaking', amount: 30, coaching_amount: 30 },
    { key: 'fist', label: 'Fist Breaking', amount: 30, coaching_amount: 30 },
  ],
};
for (const indices of [[3], [4], [3, 4]]) {
  assert.deepEqual(competitionCoachingChoices(breakingEvent, indices, .09).map(c => [c.label, c.amount, c.checked]), [
    ['Kyukpa Coaching Fee', 30, true], ['Standard Coaching Fee', 120, false],
  ]);
}
assert.deepEqual(competitionCoachingChoices(breakingEvent, [0, 1, 2, 3, 4], .09).map(c => [c.label, c.amount, c.checked]), [
  ['Kyukpa Coaching Fee', 30, false], ['Standard Coaching Fee', 120, true],
]);
assert.equal(competitionCoachingQuote(event, [4], true, .09).hasCategory, false);
const fractional = competitionCoachingQuote({ ...event, extra_lines: [{ key: 'f', label: 'Fractional', amount: .01, coaching_amount: .01 }] }, [0], true, .09);
assert.equal(Math.round((fractional.coachingGross + fractional.extras[0]!.amount) * 100), Math.round(fractional.totalAmount * 100));
console.log('Competition highest-category coaching rules passed');