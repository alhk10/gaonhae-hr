import { supabase } from '@/integrations/supabase/client';

export interface PaynowReference {
  reference: string;
  uen: string;
  name: string;
}

const call = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await (supabase as any).rpc(fn, args);
  if (error) throw error;
  return data ?? null;
};

/** Payment ID for one checkout. The same checkout always gets the same ID; null when the branch has no PayNow UEN. */
export const reservePaymentReference = (clientRef: string, branchId: string): Promise<PaynowReference | null> =>
  call('reserve_payment_reference', { p_client_ref: clientRef, p_branch_id: branchId });

/** Payment ID and balance for an unpaid Singapore invoice; null when nothing is due or PayNow is not set up. */
export const reserveInvoicePaymentReference = (invoiceId: string): Promise<(PaynowReference & { amount: number }) | null> =>
  call('reserve_invoice_payment_reference', { p_invoice_id: invoiceId });

/** Pending rows whose receipt shows another payment's ID, keyed by submission, payment and invoice id. */
export const getHeldReceipts = async (): Promise<Record<string, string>> => {
  let password = '';
  try { password = sessionStorage.getItem('access_pw_v1') || ''; } catch { /* storage is off */ }
  if (!password) return {};
  return (await call('access_held_receipts', { p_password: password })) ?? {};
};
