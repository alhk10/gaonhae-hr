import { lineRefundGross, capRefund, lineRefundCredit, isLinkedDiscountRow } from './lineRefundAmount';
let fail = 0;
const t = (name: string, got: number, want: number) => { if (got !== want) { fail++; console.error('FAIL', name, got, want); } };
t('Jayden: GST-inclusive line with discount inside credits what was paid', lineRefundGross({ unitPrice: 66.25, quantity: 12, taxRate: 0.09, taxAmount: 68.85, totalAmount: 833.85, linkedDiscountTotal: -30 }), 833.85);
t('/hello line with S$20 discount inside', lineRefundGross({ unitPrice: 37.5, quantity: 12, taxRate: 9, taxAmount: 38.7, totalAmount: 450, customerLineTotal: 430 }), 468.7);
t('normal line adds GST on top', lineRefundGross({ unitPrice: 45, quantity: 1, taxRate: 9, taxAmount: 4.05, totalAmount: 45 }), 49.05);
t('never credits more than paid', capRefund(872.7, 833.85, 0), 833.85);
// INV-202612-0319: 12 x 46.25 = 555, linked discounts -40, saved customer total 515 (already net), GST 46.35 on top. Paid 561.35.
t('INV-0319: discount taken off once', lineRefundGross({ unitPrice: 46.25, quantity: 12, taxRate: 9, taxAmount: 46.35, totalAmount: 555, customerLineTotal: 515, linkedDiscountTotal: -40 }), 561.35);
// INV-202612-0432: 12 x 88.75 = 1065, linked -20, customer total 1045, GST 94.05. Class share of what was paid: 1139.05.
t('INV-0432: discount taken off once', lineRefundGross({ unitPrice: 88.75, quantity: 12, taxRate: 9, taxAmount: 94.05, totalAmount: 1065, customerLineTotal: 1045, linkedDiscountTotal: -20 }), 1139.05);
t('linked discounts without a saved customer total', lineRefundGross({ unitPrice: 46.25, quantity: 12, taxRate: 9, taxAmount: 46.35, totalAmount: 555, linkedDiscountTotal: -40 }), 561.35);
const rows = [
  { id: 'c', quantity: 12, unit_price: 46.25, tax_rate: 9, tax_amount: 46.35, total_amount: 555, metadata: { customer_line_total: 515 } },
  { id: 'd1', quantity: 1, total_amount: -10, metadata: { discount_for_item: 'c' } },
  { id: 'd2', quantity: 1, total_amount: -10, metadata: { discount_for_item: 'c' } },
  { id: 'd3', quantity: 1, total_amount: -20, metadata: { discount_for_item: 'c' } },
];
t('whole line with its discount rows', lineRefundCredit(rows[0], rows, 12), 561.35);
t('4 of 12 weeks', lineRefundCredit(rows[0], rows, 4), 187.12);
if (isLinkedDiscountRow(rows[0]) || !isLinkedDiscountRow(rows[1])) { fail++; console.error('FAIL discount row detection'); }
if (fail) throw new Error(`${fail} failed`);
console.log('all passed');
