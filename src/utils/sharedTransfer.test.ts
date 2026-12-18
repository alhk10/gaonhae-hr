import assert from 'node:assert/strict';
import { canApplyScannedPaymentAmount, isSharedTransferPayment, sharedTransferNote } from './sharedTransfer';

const allocations = [
  { invoice_id: 'one', invoice_number: 'INV-202612-0536', amount: 588.60 },
  { invoice_id: 'two', invoice_number: 'INV-202612-0547', amount: 40 },
];
const shared = {
  invoice_id: 'one', payment_method: 'paynow', proof_scan_amount: 628.60,
  proof_scan_details: { group_size: 2, group_total: 628.60, shared_allocations: allocations },
};
assert.equal(
  sharedTransferNote(shared),
  'Shared PayNow transfer S$628.60: S$588.60 applied to this invoice; S$40.00 also applied to INV-202612-0547.',
);
assert.equal(isSharedTransferPayment(shared), true);
assert.equal(canApplyScannedPaymentAmount(shared), false);
assert.equal(canApplyScannedPaymentAmount({ invoice_id: 'single', amount: 20 }), true);
assert.equal(canApplyScannedPaymentAmount({ invoice_id: 'single', amount: 20 }, true), false);
assert.equal(sharedTransferNote({ invoice_id: 'single', notes: 'Ordinary staff note' }), null);
assert.equal(
  sharedTransferNote({ ...shared, notes: 'Internal session note\nShared PayNow transfer S$628.60: S$588.60 applied to this invoice; S$40.00 also applied to INV-202612-0547.' }),
  'Shared PayNow transfer S$628.60: S$588.60 applied to this invoice; S$40.00 also applied to INV-202612-0547.',
);
const three = [
  { invoice_id: 'a', invoice_number: 'INV-A', amount: 10 },
  { invoice_id: 'b', invoice_number: 'INV-B', amount: 20 },
  { invoice_id: 'c', invoice_number: 'INV-C', amount: 30 },
];
assert.equal(
  sharedTransferNote({ invoice_id: 'b', payment_method: 'bank_transfer', proof_scan_details: { shared_allocations: three } }, 'AUD'),
  'Shared bank transfer A$60.00: A$20.00 applied to this invoice; A$10.00 also applied to INV-A; A$30.00 also applied to INV-C.',
);
console.log('Shared transfer notes and application guards passed');
