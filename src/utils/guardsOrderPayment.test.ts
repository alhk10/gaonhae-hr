import { strict as assert } from 'node:assert';
import { isStaffInvoiceOrder, orderAwaitingPayment, orderNeedsVerification } from './guardsOrderPayment';

const staff = { sale_status: 'pending_verification', payment_method: 'invoice', invoice_id: 'inv-1' };

// Unpaid staff invoice: not listed, shown as awaiting payment.
assert.equal(orderAwaitingPayment({ ...staff, invoice_payment_pending: false }), true);
assert.equal(orderNeedsVerification({ ...staff, invoice_payment_pending: false }), false);
assert.equal(orderNeedsVerification(staff), false);

// A payment waiting on the invoice puts the order back in the list.
assert.equal(orderAwaitingPayment({ ...staff, invoice_payment_pending: true }), false);
assert.equal(orderNeedsVerification({ ...staff, invoice_payment_pending: true }), true);

// Orders with their own proof are listed as before.
const own = { sale_status: 'pending_verification', payment_method: 'paynow', invoice_id: null, invoice_payment_pending: false };
assert.equal(isStaffInvoiceOrder(own), false);
assert.equal(orderNeedsVerification(own), true);

// Verified, rejected and cancelled orders are never listed or awaiting.
for (const s of ['verified', 'rejected', 'cancelled']) {
  assert.equal(orderNeedsVerification({ ...staff, sale_status: s }), false);
  assert.equal(orderAwaitingPayment({ ...staff, sale_status: s }), false);
}
console.log('guardsOrderPayment tests passed');
