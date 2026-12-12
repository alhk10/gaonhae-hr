import { strict as assert } from 'node:assert';
import {
  inferInvoiceEditDiscount,
  invoiceEditTotals,
  recalcInvoiceEditLine,
  savedLineTaxInclusive,
  staffExclusiveLineAfterDiscounts,
} from './invoiceEditLine';

// INV-202612-0380: prepaid Term 1 class, membership and two linked discounts.
const prepaidClass = {
  quantity: 12,
  unit_price: 55,
  tax_amount: 57.60,
  total_amount: 660,
  metadata: { source: 'public_hello_chat', tax_inclusive: false, plan_discount: 20, term_id: 'term-1' },
};
const membership = {
  quantity: 1,
  unit_price: 40,
  tax_amount: 3.60,
  total_amount: 40,
  metadata: { source: 'public_hello_chat', tax_inclusive: false, plan_discount: 0 },
};
const early = { quantity: 1, unit_price: -10, tax_amount: 0, total_amount: -10, metadata: { discount_kind: 'early' } };
const early2027 = { quantity: 1, unit_price: -10, tax_amount: 0, total_amount: 0 - 10, metadata: { discount_kind: 'early_2027' } };

assert.equal(savedLineTaxInclusive(prepaidClass, false), false);
assert.equal(savedLineTaxInclusive(prepaidClass, true), false, 'saved line must not switch when later term data loads');
assert.deepEqual(inferInvoiceEditDiscount(prepaidClass, false), { discount_type: 'percentage', discount_value: 0 }, 'GST is not a class discount');
assert.deepEqual(inferInvoiceEditDiscount(membership, false), { discount_type: 'percentage', discount_value: 0 }, 'GST is not a membership discount');

const loadedClass = { ...prepaidClass, tax_inclusive: false, ...inferInvoiceEditDiscount(prepaidClass, false) };
const loadedMembership = { ...membership, tax_inclusive: false, ...inferInvoiceEditDiscount(membership, false) };
assert.deepEqual(invoiceEditTotals([loadedClass, loadedMembership, early, early2027], true), {
  subtotal: 680,
  tax: 61.2,
  total: 741.2,
}, 'merely opening Edit preserves the saved invoice total');

// Recalculating a line after term data loads must not subtract its GST.
assert.equal(recalcInvoiceEditLine(loadedClass, 9, true).total_amount, 660);
const editedMembership = recalcInvoiceEditLine({ ...loadedMembership, quantity: 2 }, 9, true);
assert.equal(editedMembership.total_amount, 80);
assert.equal(editedMembership.tax_amount, 7.20);
assert.deepEqual(invoiceEditTotals([loadedClass, editedMembership, early, early2027], true), {
  subtotal: 720,
  tax: 64.8,
  total: 784.8,
});

// Newer membership additions can be inclusive on an otherwise exclusive invoice.
const inclusiveMembership = {
  quantity: 1,
  unit_price: 40,
  tax_amount: 3.30,
  total_amount: 40,
  metadata: { source: 'public_hello_chat_membership', membership_tier: 'basic', gst_included: true },
};
assert.equal(savedLineTaxInclusive(inclusiveMembership, false), true);
assert.deepEqual(inferInvoiceEditDiscount(inclusiveMembership, true), { discount_type: 'percentage', discount_value: 0 });
const editedInclusive = recalcInvoiceEditLine({ ...inclusiveMembership, tax_inclusive: true, quantity: 2 }, 9, false);
assert.equal(editedInclusive.total_amount, 80);
assert.equal(editedInclusive.tax_amount, 6.61);

// Older saved lines without a flag are still recognised from their own amounts.
assert.equal(savedLineTaxInclusive({ quantity: 1, unit_price: 100, tax_amount: 8.26, total_amount: 100 }, false), true);
assert.equal(savedLineTaxInclusive({ quantity: 1, unit_price: 100, tax_amount: 9, total_amount: 109 }, true), false);

// INV-202612-0121: /hello adds two $10 early discounts to a staff-made line.
assert.deepEqual(staffExclusiveLineAfterDiscounts(12, 48.75, -20, 9), {
  gross: 585, net: 565, tax: 50.85, total: 635.85,
}, 'staff class line and header GST must use the same after-discount basis');
assert.equal(635.85 - 20, 615.85, 'line totals add up to the amount payable');
assert.deepEqual(staffExclusiveLineAfterDiscounts(12, 48.75, 0, 9), {
  gross: 585, net: 585, tax: 52.65, total: 637.65,
}, 'unpaid restoration returns the original line exactly');

// A staff line with its own 10% discount: $100 less $10, plus 9% GST = $98.10.
const discounted = recalcInvoiceEditLine({ quantity: 1, unit_price: 100, tax_amount: 0, total_amount: 0, metadata: {}, tax_inclusive: false, discount_type: 'percentage' as const, discount_value: 10 }, 9, false);
assert.equal(discounted.tax_amount, 8.1);
assert.equal(discounted.total_amount, 98.1, 'the saved line total includes its own discount');
assert.equal(Math.round(invoiceEditTotals([discounted], false).total * 100) / 100, discounted.total_amount, 'line total matches the invoice total');
const amountOff = recalcInvoiceEditLine({ quantity: 12, unit_price: 48.75, tax_amount: 0, total_amount: 0, metadata: {}, tax_inclusive: false, discount_type: 'amount' as const, discount_value: 20 }, 9, false);
assert.equal(amountOff.total_amount, 615.85, '585 less 20, plus GST');
assert.deepEqual(inferInvoiceEditDiscount(discounted, false), { discount_type: 'percentage', discount_value: 10 }, 'the discount is read back unchanged on the next edit');

console.log('invoiceEditLine tests passed');
