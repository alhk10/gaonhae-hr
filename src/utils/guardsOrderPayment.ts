/** Uniforms & Guards orders billed on a staff invoice follow that invoice's payments. */
export interface OrderPaymentState {
  sale_status?: string | null | undefined;
  payment_method?: string | null | undefined;
  invoice_id?: string | null | undefined;
  invoice_payment_pending?: boolean | null | undefined;
}

const pending = (s?: string | null) => (s || '').toLowerCase().replace(/_/g, ' ') === 'pending verification';

/** True for an order created from a staff invoice (no payment proof of its own). */
export const isStaffInvoiceOrder = (r: OrderPaymentState) => r.payment_method === 'invoice' && !!r.invoice_id;

/** Unpaid staff invoice: there is no payment to verify yet. */
export const orderAwaitingPayment = (r: OrderPaymentState) =>
  pending(r.sale_status) && isStaffInvoiceOrder(r) && !r.invoice_payment_pending;

/** Listed under "Payments to verify" only when a payment is really waiting to be checked. */
export const orderNeedsVerification = (r: OrderPaymentState) => pending(r.sale_status) && !orderAwaitingPayment(r);
