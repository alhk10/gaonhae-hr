import { strict as assert } from 'node:assert';
import { REMARK_OPTIONS, remarkOptionsFor, medicalMoveLabel, medicalMoveToast } from './gradingRemarks';

// Only four remarks can be chosen.
assert.deepEqual([...REMARK_OPTIONS], ['AWOL', 'Medical Certificate', 'Double Testing', 'Video Testing']);
assert.deepEqual(remarkOptionsFor(null), [...REMARK_OPTIONS]);
assert.deepEqual(remarkOptionsFor('AWOL'), [...REMARK_OPTIONS]);
// An older saved remark stays visible on its own entry only.
assert.deepEqual(remarkOptionsFor('For refund as credits'), [...REMARK_OPTIONS, 'For refund as credits']);
assert.deepEqual(remarkOptionsFor('To delete. Duplicate').slice(-1), ['To delete. Duplicate']);

assert.equal(medicalMoveLabel(null), null);
assert.equal(medicalMoveLabel({ awaiting: true, from_date: null, to_date: null }), 'Waiting for next grading slot');
assert.equal(medicalMoveLabel({ awaiting: false, from_date: '2026-12-20', to_date: '2027-03-21' }), 'Moved from 20/12/2026');
assert.equal(medicalMoveToast({ awaiting: false, from_date: '2026-12-20', to_date: '2027-03-21' }), 'Moved to next grading slot – 21/03/2027');
assert.equal(medicalMoveToast({ awaiting: true, from_date: null, to_date: null }), 'No later slot yet – will move automatically when one is created');
assert.equal(medicalMoveToast(undefined), 'Remark updated – not moved');

console.log('gradingRemarks tests passed');
