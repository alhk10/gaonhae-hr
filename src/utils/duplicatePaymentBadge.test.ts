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

console.log('duplicatePaymentBadge tests passed');
