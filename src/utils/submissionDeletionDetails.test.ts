import { strict as assert } from 'node:assert';
import { submissionDeletionDetailLines } from './submissionDeletionDetails';

assert.deepEqual(submissionDeletionDetailLines('grading_registration', {
  current_belt: 'Red Tip', target_belt: 'Red', grading_date: '2026-12-20', start_time: '12:10:00',
  slot_title: 'Grading', term_year: 2026, term_number: 4, remark: 'To delete. Duplicate',
}), [
  'Belt: Red Tip → Red',
  'Slot: 20/12/2026 · 12:10 · Grading',
  'Term: 2026 Term 4',
  'Remark: To delete. Duplicate',
]);

assert.deepEqual(submissionDeletionDetailLines('competition', {
  event_name: 'National Championships', categories: ['Poomsae', 'Kyorugi'], competition_at: '2026-12-20T09:00:00',
}), [
  'Event: National Championships',
  'Categories: Poomsae, Kyorugi',
  'Competition: 20/12/2026 09:00',
]);

assert.deepEqual(submissionDeletionDetailLines('seminar', {
  event_name: 'Referee Seminar', package_label: 'Full course', session_dates: ['2026-12-20', '2026-12-21'],
}), [
  'Event: Referee Seminar',
  'Package: Full course',
  'Sessions: 20/12/2026, 21/12/2026',
]);

assert.deepEqual(submissionDeletionDetailLines('school_fees', {
  category: 'School fees', items: [{ description: 'Weekend ×12', qty: 1 }, { label: 'Uniform', quantity: 2 }],
}), ['Category: School fees', 'Weekend ×12', 'Uniform × 2']);

assert.deepEqual(submissionDeletionDetailLines('guards', {
  items: [{ key: 'le:shirt:White:130', label: 'Limited Edition - Christmas Shirt (White / 130)', design: 'White', size: '130', qty: 2 }],
}), ['Christmas Shirt · Size 130 · Colour White · Qty 2']);

assert.deepEqual(submissionDeletionDetailLines('grading_registration', null), []);
assert.deepEqual(submissionDeletionDetailLines('grading_registration', {}), []);

console.log('submissionDeletionDetails tests passed');
