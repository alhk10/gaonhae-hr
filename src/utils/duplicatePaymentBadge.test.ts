import { strict as assert } from 'node:assert';
import { duplicatePaymentBadge } from './duplicatePaymentBadge';

// Earlier payment still on record: names and links its invoice.
assert.deepEqual(
  duplicatePaymentBadge('PAY-202612-0055', { invoiceId: 'inv-1', invoiceNumber: 'INV-202612-0212' }),
  {
    text: 'Possible duplicate – same transfer as PAY-202612-0055 on INV-202612-0212',
    tone: 'red', invoiceId: 'inv-1', invoiceNumber: 'INV-202612-0212',
  },
);

// Earlier payment removed: amber wording, nothing to open.
const removed = duplicatePaymentBadge('PAY-202612-0190', null);
assert.equal(removed.text, 'Earlier payment PAY-202612-0190 was removed – no other payment uses this transfer');
assert.equal(removed.tone, 'amber');
assert.equal(removed.invoiceId, null);

// Still being looked up: plain red badge.
const loading = duplicatePaymentBadge('PAY-202612-0055', undefined);
assert.equal(loading.text, 'Possible duplicate – same transfer as PAY-202612-0055');
assert.equal(loading.tone, 'red');
assert.equal(loading.invoiceId, null);

// No payment number recorded.
const none = duplicatePaymentBadge(null, null);
assert.equal(none.text, 'Possible duplicate – same transfer as another payment');
assert.equal(none.invoiceId, null);

// The receipt shows a payment ID another payment already used.
const used = duplicatePaymentBadge('PAY-202701-0029', { invoiceId: 'inv-9', invoiceNumber: 'INV-202701-0030' }, true);
assert.equal(used.text, 'Receipt belongs to PAY-202701-0029 on INV-202701-0030');
assert.equal(used.invoiceId, 'inv-9');
assert.equal(duplicatePaymentBadge('PAY-202701-0029', null, true).text, 'Receipt belongs to PAY-202701-0029');

console.log('duplicatePaymentBadge tests passed');
