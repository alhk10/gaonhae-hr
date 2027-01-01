/**
 * Wording and target of the "Possible duplicate" badge in Payment Verification.
 * `earlier` is the payment the same transfer was first used on:
 * undefined while it is being looked up, null when it is no longer on record.
 */
export interface EarlierPayment {
  invoiceId: string | null;
  invoiceNumber: string | null;
}

export interface DuplicateBadge {
  text: string;
  tone: 'red' | 'amber';
  /** Invoice to open when the badge is clicked, if any. */
  invoiceId: string | null;
  invoiceNumber: string | null;
}

export const duplicatePaymentBadge = (
  duplicateOf: string | null | undefined,
  earlier: EarlierPayment | null | undefined,
  /** The receipt itself shows another payment's ID. */
  paymentIdUsed = false,
): DuplicateBadge => {
  const ref = (duplicateOf || '').trim();
  const none = { invoiceId: null, invoiceNumber: null };
  if (!ref) return { text: 'Possible duplicate – same transfer as another payment', tone: 'red', ...none };
  if (earlier === null && !paymentIdUsed) {
    return { text: `Earlier payment ${ref} was removed – no other payment uses this transfer`, tone: 'amber', ...none };
  }
  const base = paymentIdUsed ? `Receipt belongs to ${ref}` : `Possible duplicate – same transfer as ${ref}`;
  if (!earlier || !earlier.invoiceId) return { text: base, tone: 'red', ...none };
  return {
    text: earlier.invoiceNumber ? `${base} on ${earlier.invoiceNumber}` : base,
    tone: 'red',
    invoiceId: earlier.invoiceId,
    invoiceNumber: earlier.invoiceNumber,
  };
};
