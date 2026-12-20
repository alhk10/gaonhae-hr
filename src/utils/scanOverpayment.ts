/** Trust the server's combined allocation, never treat the full shared proof as one invoice's payment. */
export function scanOverpaymentDetails(payment: unknown) {
  const p = payment as { amount?: number; proof_scan_amount?: number; proof_scan_details?: Record<string, unknown> } | null;
  const details = p?.proof_scan_details;
  const excess = Number(details?.['overpayment_amount'] ?? 0);
  if (!Number.isFinite(excess) || excess <= 0) return null;
  return {
    excess,
    scanned: Number(p?.proof_scan_amount ?? 0),
    recorded: Number(p?.amount ?? 0),
    allocated: Number(details?.['shared_total'] ?? p?.amount ?? 0),
    status: String(details?.['overpayment_status'] || 'needs review'),
  };
}
