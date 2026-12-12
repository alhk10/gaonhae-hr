import { strict as assert } from 'node:assert';
import { gradingRowFlags } from './gradingRowFlags';

// A second charge for the same belt step is a possible duplicate, not an extra line.
{
  const f = gradingRowFlags({ source: 'invoice', duplicate_of: 'INV-202612-0372', invoice_status: 'paid', payment_pending: true });
  assert.equal(f.duplicateOf, 'INV-202612-0372');
  assert.equal(f.extraLine, false);
  assert.equal(f.paymentPending, true);
}

// An unjoined paid line with no earlier charge is an extra grading line.
assert.deepEqual(
  gradingRowFlags({ source: 'invoice', duplicate_of: null, invoice_status: 'verified' }),
  { duplicateOf: null, extraLine: true, paymentPending: false, balance: null },
);

// The balance shows only for a partially paid invoice.
assert.equal(gradingRowFlags({ source: 'registration', invoice_status: 'partially_paid', balance_due: 0.8 }).balance, 0.8);
assert.equal(gradingRowFlags({ source: 'registration', invoice_status: 'verified', balance_due: 0 }).balance, null);
assert.equal(gradingRowFlags({ source: 'registration', invoice_status: 'draft', balance_due: 512.3 }).balance, null);

// A normal joined entry carries no flags.
assert.deepEqual(
  gradingRowFlags({ source: 'registration', invoice_status: 'verified', payment_pending: false }),
  { duplicateOf: null, extraLine: false, paymentPending: false, balance: null },
);

console.log('gradingRowFlags tests passed');
