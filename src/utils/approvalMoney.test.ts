import { strict as assert } from 'node:assert';
import { approvalMoneyItems, rowAmountLabel } from './approvalMoney';

const find = (items: { label: string; value: string }[], label: string) => items.find((i) => i.label === label)?.value;

// An order with no payment never shows "Paid": only its amount.
const unpaid = approvalMoneyItems({ amount: 30 });
assert.equal(find(unpaid, 'Amount'), 'S$30.00');
assert.equal(find(unpaid, 'Paid'), undefined);

// Part-paid invoice (EMMA): amount, invoice total, money received and what is still owed.
const part = approvalMoneyItems({ amount: 30, invoiceTotal: 30, paid: 10, balanceDue: 20 });
assert.deepEqual(part.map((i) => `${i.label} ${i.value}`), ['Amount S$30.00', 'Invoice total S$30.00', 'Paid S$10.00', 'Balance due S$20.00']);

// An order on a larger invoice (JVUS): the order amount is not the invoice total, and nothing is paid.
const big = approvalMoneyItems({ amount: 152.6, invoiceTotal: 773.9, paid: 0, balanceDue: 773.9 });
assert.equal(find(big, 'Paid'), 'S$0.00');
assert.equal(find(big, 'Balance due'), 'S$773.90');

// A screenshot is compared with the amount stated, not with payments recorded.
assert.equal(rowAmountLabel(true), 'Amount stated');
assert.equal(rowAmountLabel(false), 'Amount');
const stated = approvalMoneyItems({ amount: 49.05, amountLabel: rowAmountLabel(true), scanned: 49.05, paid: 0 });
assert.equal(find(stated, 'Amount stated'), 'S$49.05');
assert.equal(find(stated, 'Difference'), 'Matched');
assert.equal(find(approvalMoneyItems({ amount: 50, scanned: 40 }), 'Difference'), 'Short S$10.00');

// Callers that pass a real paid total keep their figures and comparison.
const real = approvalMoneyItems({ currency: 'A$', invoiceTotal: 100, paid: 100, scanned: 110 });
assert.equal(find(real, 'Paid'), 'A$100.00');
assert.equal(find(real, 'Difference'), 'Over A$10.00');
console.log('approvalMoney tests passed');
