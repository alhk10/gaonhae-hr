import { describe, expect, it } from 'vitest';
import { duplicatePaymentBadge } from './duplicatePaymentBadge';

describe('duplicatePaymentBadge', () => {
  it('names and links the invoice of the earlier payment', () => {
    const b = duplicatePaymentBadge('PAY-202612-0055', { invoiceId: 'inv-1', invoiceNumber: 'INV-202612-0212' });
    expect(b).toEqual({
      text: 'Possible duplicate – same transfer as PAY-202612-0055 on INV-202612-0212',
      tone: 'red', invoiceId: 'inv-1', invoiceNumber: 'INV-202612-0212',
    });
  });

  it('says the earlier payment was removed and links nothing', () => {
    const b = duplicatePaymentBadge('PAY-202612-0190', null);
    expect(b.text).toBe('Earlier payment PAY-202612-0190 was removed – no other payment uses this transfer');
    expect(b.tone).toBe('amber');
    expect(b.invoiceId).toBeNull();
  });

  it('stays a plain red badge while the earlier payment is being looked up', () => {
    const b = duplicatePaymentBadge('PAY-202612-0055', undefined);
    expect(b.text).toBe('Possible duplicate – same transfer as PAY-202612-0055');
    expect(b.tone).toBe('red');
    expect(b.invoiceId).toBeNull();
  });

  it('links nothing when no payment number was recorded', () => {
    const b = duplicatePaymentBadge(null, null);
    expect(b.text).toBe('Possible duplicate – same transfer as another payment');
    expect(b.invoiceId).toBeNull();
  });
});
