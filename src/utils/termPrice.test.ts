import { resolveTermPrice, termKey } from './termPrice';
let fail = 0;
const eq = (n: string, a: unknown, b: unknown) => { if (a !== b) { fail++; console.error('FAIL', n, a, b); } else console.log('ok', n); };
const rows = [
  { product_id: 'p', branch_id: null, from_year: 2027, from_term: 1, price: 45 },
  { product_id: 'p', branch_id: 'yishun', from_year: 2027, from_term: 2, price: 40 },
];
eq('old price before change term', resolveTermPrice(rows, 'p', 'balmoral', termKey(2026, 4)), null);
eq('new price at change term', resolveTermPrice(rows, 'p', 'balmoral', termKey(2027, 1)), 45);
eq('new price after change term', resolveTermPrice(rows, 'p', 'balmoral', termKey(2027, 3)), 45);
eq('all-branch price before branch change', resolveTermPrice(rows, 'p', 'yishun', termKey(2027, 1)), 45);
eq('branch change beats all-branch', resolveTermPrice(rows, 'p', 'yishun', termKey(2027, 2)), 40);
eq('term number read from name', termKey(2027, null, '2027 Term 3'), 20273);
if (fail) process.exit(1);
