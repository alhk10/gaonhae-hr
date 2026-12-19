export type InvoiceRefundChoice = 'credit' | 'none';

export function normalizeInvoiceRefundChoice(value: unknown): InvoiceRefundChoice | null {
  return value === 'credit' || value === 'none' ? value : null;
}

export function invoiceRefundChoiceLabel(value: unknown): string {
  const choice = normalizeInvoiceRefundChoice(value);
  if (choice === 'credit') return 'Refund as student credits';
  if (choice === 'none') return 'Cancel & no refund';
  return 'Not recorded';
}

/** Older requests have no staff choice, so their original credit default remains. */
export function approvalRefundChoice(requested: unknown): InvoiceRefundChoice {
  return normalizeInvoiceRefundChoice(requested) ?? 'credit';
}

export function invoiceRefundChoiceIsOverride(requested: unknown, reviewed: InvoiceRefundChoice): boolean {
  const original = normalizeInvoiceRefundChoice(requested);
  return original !== null && original !== reviewed;
}

export function invoiceRefundChoiceBoolean(choice: InvoiceRefundChoice): boolean {
  return choice === 'credit';
}
