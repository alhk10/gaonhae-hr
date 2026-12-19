export interface SharedAllocation {
  invoice_id: string;
  invoice_number: string;
  amount: number;
}

export interface SharedTransferPayment {
  invoice_id?: string | undefined;
  payment_method?: string | undefined;
  amount?: number | undefined;
  notes?: string | null | undefined;
  proof_scan_amount?: number | null | undefined;
  proof_scan_details?: {
    group_size?: number | undefined;
    group_total?: number | undefined;
    shared_allocations?: SharedAllocation[] | undefined;
  } | null | undefined;
}

const money = (value: number) => Number(value || 0).toFixed(2);
const prefixFor = (currency?: string) => currency?.toUpperCase() === 'AUD' || currency === 'A$' ? 'A$' : 'S$';
const transferLabel = (method?: string) => method === 'paynow' ? 'PayNow transfer' : method === 'bank_transfer' ? 'bank transfer' : 'transfer';

/** The concise staff-facing note; internal session notes are never displayed. */
export const sharedTransferNote = (payment: SharedTransferPayment, currency?: string): string | null => {
  const saved = String(payment.notes || '').split('\n').find((line) => /^Shared .+ transfer .+ applied to this invoice;/.test(line));
  if (saved) return saved;

  const allocations = payment.proof_scan_details?.shared_allocations || [];
  if (allocations.length < 2) return null;
  const own = allocations.find((row) => row.invoice_id === payment.invoice_id);
  if (!own) return 'Shared transfer: this payment is allocated across multiple invoices.';
  const prefix = prefixFor(currency);
  const total = Number(payment.proof_scan_amount ?? payment.proof_scan_details?.group_total ?? allocations.reduce((sum, row) => sum + Number(row.amount), 0));
  const others = allocations
    .filter((row) => row.invoice_id !== own.invoice_id)
    .map((row) => `${prefix}${money(Number(row.amount))} also applied to ${row.invoice_number}`)
    .join('; ');
  return `Shared ${transferLabel(payment.payment_method)} ${prefix}${money(total)}: ${prefix}${money(Number(own.amount))} applied to this invoice; ${others}.`;
};

export const isSharedTransferPayment = (payment: SharedTransferPayment): boolean => {
  if (String(payment.notes || '').split('\n').some((line) => /^Shared .+ transfer .+ applied to this invoice;/.test(line))) return true;
  return Number(payment.proof_scan_details?.group_size || 0) > 1 || (payment.proof_scan_details?.shared_allocations?.length || 0) > 1;
};

/** A fresh rescan may discover sharing before the invoice has been reloaded. */
export const canApplyScannedPaymentAmount = (payment: SharedTransferPayment, rescanShared = false): boolean => (
  !rescanShared && !isSharedTransferPayment(payment)
);
