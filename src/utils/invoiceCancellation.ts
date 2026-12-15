export interface InvoiceCancellationRefundDecision {
  releaseHeldCredit: boolean;
  creditAmount: number;
  totalRefunded: number;
  amountRetained: number;
}

/** Refund outcomes for a cancelled invoice; no-refund returns neither money nor credit. */
export function invoiceCancellationRefundDecision(
  refund: boolean,
  totalPaid: number,
  hasStudent: boolean,
): InvoiceCancellationRefundDecision {
  const paid = Math.max(0, Math.round((Number(totalPaid) || 0) * 100) / 100);
  return {
    releaseHeldCredit: refund,
    creditAmount: refund && hasStudent ? paid : 0,
    totalRefunded: refund ? paid : 0,
    amountRetained: refund ? 0 : paid,
  };
}
