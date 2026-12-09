import { taxInclusiveFor } from './taxMode';

const equal = (a: unknown, e: unknown, rule: string) => { if (a !== e) throw new Error(`${rule}: expected ${e}, got ${a}`); };

equal(taxInclusiveFor('Australia', '2026-10-05'), true, 'AU always GST included');
equal(taxInclusiveFor('Singapore', '2027-01-02', '2027-01-01'), true, 'SG 2027 Term 1 GST included from 1 Jan 2027');
equal(taxInclusiveFor('Singapore', '2027-01-02', '2026-12-31'), false, 'SG 2027 Term 1 prepaid by 31/12/2026 keeps GST on top');
equal(taxInclusiveFor('Singapore', '2027-04-03', '2026-12-20'), true, 'SG 2027 Term 2 not locked');
equal(taxInclusiveFor('Singapore', '2027-04-03', '2027-01-05'), true, 'SG later terms GST included');
if (new Date().toISOString().slice(0, 10) < '2027-01-02') {
  equal(taxInclusiveFor('Singapore', '2026-10-05'), false, 'SG 2026 Term 4 adds GST on top');
}
console.log('taxMode tests passed');
