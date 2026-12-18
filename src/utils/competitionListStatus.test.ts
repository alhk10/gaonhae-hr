import assert from 'node:assert/strict';
import { competitionStatusMatches } from './competitionListStatus';
for (const status of ['cancelled', 'canceled', 'refunded', 'cancelled_refunded', 'Cancelled & Refunded', 'cancelled_and_refunded']) {
  for (const field of ['paid_status', 'status', 'invoice_status']) {
    const row = { paid_status: 'pending', [field]: status };
    for (const filter of ['all', 'pending', 'paid', 'rejected'] as const) assert.equal(competitionStatusMatches(row, filter), false);
    assert.equal(competitionStatusMatches(row, 'cancelled_refunded'), true);
  }
}
const active = [{ paid_status: 'pending' }, { paid_status: 'paid' }, { paid_status: 'rejected' }];
assert.equal(active.filter(row => competitionStatusMatches(row, 'all')).length, 3);
for (const filter of ['pending', 'paid', 'rejected'] as const) {
  assert.deepEqual(active.filter(row => competitionStatusMatches(row, filter)), [{ paid_status: filter }]);
}
assert.equal(competitionStatusMatches({}, 'all'), true);
assert.equal(competitionStatusMatches({}, 'cancelled_refunded'), false);
console.log('Competition cancelled/refunded visibility and active filters passed');
