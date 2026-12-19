/** Flags shown on /access Grading rows; values come from `get_public_grading_list`. */
export interface GradingRowFlagInput {
  source: string;
  duplicate_of?: string | null | undefined;
  payment_pending?: boolean | null | undefined;
  balance_due?: number | null | undefined;
  invoice_status?: string | null | undefined;
}

export interface GradingRowFlags {
  /** Invoice number of the earlier charge for the same student and belt step. */
  duplicateOf: string | null;
  /** A paid grading line with no entry of its own that is not a duplicate (extra step or no slot). */
  extraLine: boolean;
  /** Invoice shows paid but a payment is still waiting for staff verification. */
  paymentPending: boolean;
  /** Remaining balance on a partially paid invoice, otherwise null. */
  balance: number | null;
}

export const gradingRowFlags = (r: GradingRowFlagInput): GradingRowFlags => {
  const duplicateOf = (r.duplicate_of || '').trim() || null;
  const status = (r.invoice_status || '').toLowerCase();
  const bal = Math.round(Number(r.balance_due || 0) * 100) / 100;
  return {
    duplicateOf,
    extraLine: (r.source === 'invoice' || r.source === 'hello') && !duplicateOf,
    paymentPending: r.payment_pending === true && status !== 'verified',
    balance: status === 'partially_paid' && bal > 0 ? bal : null,
  };
};
