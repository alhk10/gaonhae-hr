/**
 * Invoice Refund Service
 * Handles individual line-item refunds and refund approval requests
 */

import { supabase } from '@/integrations/supabase/client';
import { submitActionRequest } from './invoiceActionRequestService';

/**
 * Refund invoice lines as student credit (superadmin only).
 * Runs entirely in the database (`admin_refund_line_items` → `_refund_line_item`):
 * credit, entitlement, grading clean-up, membership, invoice totals and the
 * change log succeed or fail together. Discount rows follow their class line
 * and are skipped when listed beside it.
 */
export const refundLineItems = async (
  invoiceItemIds: string[],
  reason: string,
  quantities?: Record<string, number>
): Promise<number> => {
  const { data, error } = await (supabase as any).rpc('admin_refund_line_items', {
    p_item_ids: invoiceItemIds,
    p_reason: reason,
    p_quantities: quantities || {},
  });
  if (error) throw new Error(error.message);
  return Number(data || 0);
};

/** Refund a single line item (optionally part of its quantity). */
export const refundLineItem = async (
  invoiceItemId: string,
  reason: string,
  quantity?: number
): Promise<void> => {
  await refundLineItems([invoiceItemId], reason, quantity ? { [invoiceItemId]: quantity } : undefined);
};


/**
 * Submit a line-item refund request for superadmin approval
 */
export const submitRefundRequest = async (
  invoiceId: string,
  invoiceItemIds: string | string[],
  reason: string,
  invoiceNumber: string,
  studentName: string,
  requestedByEmail: string,
  quantities?: Record<string, number>
): Promise<void> => {
  const ids = Array.isArray(invoiceItemIds) ? invoiceItemIds : [invoiceItemIds];
  if (ids.length === 0) throw new Error('Select the class line instead. Its discounts are refunded with it.');
  await submitActionRequest(
    invoiceId,
    'item_refund' as any,
    { item_id: ids[0], item_ids: ids, reason, quantities: quantities || {} },
    invoiceNumber,
    studentName,
    requestedByEmail
  );
};


// ---------------------------------------------------------------------------
// Public (/access) refund support
//
// The /access tabs are public pages, so they cannot read `invoices` or insert
// into `invoice_action_requests` directly. These helpers go through
// SECURITY DEFINER RPCs instead. Approval by a superadmin is still required.
// ---------------------------------------------------------------------------

export interface PublicRefundInvoice {
  id: string;
  invoice_number: string;
  status: string;
  total_amount: number;
  student_name: string | null;
  refunded_amount?: number | undefined;
  items: Array<{
    id: string;
    product_name: string | null;
    description: string | null;
    quantity: number;
    unit_price: number;
    total_amount: number;
    tax_amount: number;
    metadata: any;
  }>;
}

export const getPublicInvoiceForRefund = async (
  invoiceId: string
): Promise<PublicRefundInvoice | null> => {
  const { data, error } = await supabase.rpc('get_public_invoice_detail' as any, {
    p_invoice_id: invoiceId,
  });
  if (error) throw error;
  return (data as PublicRefundInvoice) ?? null;
};

export const submitPublicRefundRequest = async (
  invoiceId: string,
  invoiceItemIds: string[],
  reason: string,
  requestedBy?: string,
  quantities?: Record<string, number>
): Promise<void> => {
  const { error } = await supabase.rpc('submit_public_refund_request' as any, {
    p_invoice_id: invoiceId,
    p_item_ids: invoiceItemIds,
    p_reason: reason,
    p_requested_by: requestedBy || null,
    p_quantities: quantities || {},
  });
  if (error) throw error;
};
