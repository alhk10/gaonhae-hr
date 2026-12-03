import { taxInclusiveFor } from './taxMode';

const equal = (a: unknown, e: unknown, rule: string) => { if (a !== e) throw new Error(`${rule}: expected ${e}, got ${a}`); };

equal(taxInclusiveFor('Australia', '2026-10-05'), true, 'AU always GST included');
equal(taxInclusiveFor('Singapore', '2027-01-02'), true, 'SG 2027 Term 1 GST included');
equal(taxInclusiveFor('Singapore', '2027-04-03'), true, 'SG later terms GST included');
if (new Date().toISOString().slice(0, 10) < '2027-01-02') {
  equal(taxInclusiveFor('Singapore', '2026-10-05'), false, 'SG 2026 Term 4 adds GST on top');
}
console.log('taxMode tests passed');
