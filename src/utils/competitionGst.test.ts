import { competitionGstTotals } from './competitionGst';

const equal = (actual: unknown, expected: unknown, rule: string) => {
  const a = JSON.stringify(actual); const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${rule}: expected ${e}, got ${a}`);
};

equal(competitionGstTotals(100, 0.09, true).totalAmount, 100, 'SG inclusive: S$100 charged exactly');
equal(competitionGstTotals(50, 0.1, true).totalAmount, 50, 'AU inclusive: A$50 charged exactly');
equal(competitionGstTotals(100, 0.09, false), { gstAmount: 9, totalAmount: 109 }, 'SG exclusive: 9% added on top');
console.log('competitionGst ok');
