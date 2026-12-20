import { describe, expect, it } from 'vitest';
import { scanOverpaymentDetails } from './scanOverpayment';
describe('server-allocated scan excess', () => {
 it('keeps Yik’s credit-first cash allocation and shows the extra transfer', () => {
  expect(scanOverpaymentDetails({ amount: 572.25, proof_scan_amount: 583.15, proof_scan_details: { shared_total: 572.25, overpayment_amount: 10.9, overpayment_status: 'pending' } })).toEqual({ excess: 10.9, scanned: 583.15, recorded: 572.25, allocated: 572.25, status: 'pending' });
 });
 it('does not report fully allocated sibling transfers as excess', () => {
  expect(scanOverpaymentDetails({ amount: 621.3, proof_scan_amount: 1242.6, proof_scan_details: { shared_total: 1242.6, overpayment_amount: 0 } })).toBeNull();
 });
 it('preserves the reviewed excess on a credited request', () => {
  expect(scanOverpaymentDetails({ amount: 572.25, proof_scan_amount: 583.15, proof_scan_details: { shared_total: 572.25, overpayment_amount: 10.9, overpayment_status: 'approved' } })?.status).toBe('approved');
 });
});
