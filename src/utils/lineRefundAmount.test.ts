import { lineRefundGross, capRefund } from './lineRefundAmount';
let fail = 0;
const t = (name: string, got: number, want: number) => { if (got !== want) { fail++; console.error('FAIL', name, got, want); } };
t('Jayden: GST-inclusive line with discount inside credits what was paid', lineRefundGross({ unitPrice: 66.25, quantity: 12, taxRate: 0.09, taxAmount: 68.85, totalAmount: 833.85, linkedDiscountTotal: -30 }), 833.85);
t('/hello line with S$20 discount inside', lineRefundGross({ unitPrice: 37.5, quantity: 12, taxRate: 9, taxAmount: 38.7, totalAmount: 450, customerLineTotal: 430 }), 468.7);
t('normal line adds GST on top', lineRefundGross({ unitPrice: 45, quantity: 1, taxRate: 9, taxAmount: 4.05, totalAmount: 45 }), 49.05);
t('never credits more than paid', capRefund(872.7, 833.85, 0), 833.85);
if (fail) throw new Error(`${fail} failed`);
console.log('all passed');
