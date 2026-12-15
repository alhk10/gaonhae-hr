import { strict as assert } from 'node:assert';
import { uncollectedOrderAgeLevel } from './guardsOrderAge';

const NOW = Date.parse('2026-12-15T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const createdDaysAgo = (days: number, extraMs = 0) => new Date(NOW - days * DAY - extraMs).toISOString();

// Thresholds are strict: exactly seven days is normal; exactly 21 days is amber.
assert.equal(uncollectedOrderAgeLevel(createdDaysAgo(7), NOW), 'normal');
assert.equal(uncollectedOrderAgeLevel(createdDaysAgo(7, 1), NOW), 'over-week');
assert.equal(uncollectedOrderAgeLevel(createdDaysAgo(21), NOW), 'over-week');
assert.equal(uncollectedOrderAgeLevel(createdDaysAgo(21, 1), NOW), 'over-three-weeks');

// Missing, invalid and future timestamps must not produce a misleading warning.
assert.equal(uncollectedOrderAgeLevel(null, NOW), 'normal');
assert.equal(uncollectedOrderAgeLevel(undefined, NOW), 'normal');
assert.equal(uncollectedOrderAgeLevel('not-a-date', NOW), 'normal');
assert.equal(uncollectedOrderAgeLevel(createdDaysAgo(-1), NOW), 'normal');

console.log('guardsOrderAge tests passed');
