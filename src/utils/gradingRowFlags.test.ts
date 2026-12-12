import { describe, expect, it } from 'vitest';
import { gradingRowFlags } from './gradingRowFlags';

describe('gradingRowFlags', () => {
  it('marks a second charge for the same belt step as a possible duplicate, not an extra line', () => {
    const f = gradingRowFlags({ source: 'invoice', duplicate_of: 'INV-202612-0372', invoice_status: 'paid', payment_pending: true });
    expect(f.duplicateOf).toBe('INV-202612-0372');
    expect(f.extraLine).toBe(false);
    expect(f.paymentPending).toBe(true);
  });

  it('marks an unjoined paid line with no earlier charge as an extra grading line', () => {
    const f = gradingRowFlags({ source: 'invoice', duplicate_of: null, invoice_status: 'verified' });
    expect(f).toEqual({ duplicateOf: null, extraLine: true, paymentPending: false, balance: null });
  });

  it('shows the balance only for a partially paid invoice', () => {
    expect(gradingRowFlags({ source: 'registration', invoice_status: 'partially_paid', balance_due: 0.8 }).balance).toBe(0.8);
    expect(gradingRowFlags({ source: 'registration', invoice_status: 'verified', balance_due: 0 }).balance).toBeNull();
    expect(gradingRowFlags({ source: 'registration', invoice_status: 'draft', balance_due: 512.3 }).balance).toBeNull();
  });

  it('does not flag a normal joined entry', () => {
    expect(gradingRowFlags({ source: 'registration', invoice_status: 'verified', payment_pending: false }))
      .toEqual({ duplicateOf: null, extraLine: false, paymentPending: false, balance: null });
  });
});
