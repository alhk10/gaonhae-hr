import { lineRefundGross } from '@/utils/lineRefundAmount';
/**
 * Invoice Refund Service
 * Handles individual line-item refunds and refund approval requests
 */

import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/utils/logger';
import { logInvoiceChange } from './invoiceChangeLogService';
import { submitActionRequest } from './invoiceActionRequestService';

/**
 * Refund a single line item:
 * 1. Create student credit for item amount
 * 2. Deactivate entitlement
 * 3. Cancel enrollment
 * 4. Mark item metadata as refunded
 * 5. Recalculate invoice totals
 * 6. Log the change
 */
export const refundLineItem = async (
  invoiceItemId: string,
  reason: string,
  quantity?: number
): Promise<void> => {
  // 1. Get the item and parent invoice
  const { data: item, error: itemError } = await supabase
    .from('invoice_items')
    .select('id, invoice_id, product_id, quantity, unit_price, tax_rate, total_amount, tax_amount, description, metadata, products(name)')
    .eq('id', invoiceItemId)
    .single();

  if (itemError || !item) {
    throw new Error('Invoice item not found');
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from('invoices')
    .select('id, student_id, invoice_number, total_amount, tax_amount, subtotal, balance_due, amount_paid, refunded_amount')
    .eq('id', item.invoice_id)
    .single();

  if (invoiceError || !invoice) {
    throw new Error('Parent invoice not found');
  }

  // Guard: never refund more than the line's original quantity. Fully
  // refunded lines are blocked outright; partially refunded lines can be
  // refunded again only up to the remaining quantity.
  const itemQty = Math.max(1, Number((item as any).quantity) || 1);
  const prevRefundedQty = Number((item.metadata as any)?.refunded_quantity) || 0;
  if ((item.metadata as any)?.refunded === true || prevRefundedQty >= itemQty) {
    throw new Error('This item has already been refunded');
  }
  const remainingQty = itemQty - prevRefundedQty;
  const refundQty = Math.min(Math.max(1, Math.floor(quantity ?? remainingQty)), remainingQty);
  const isFullRefund = refundQty >= itemQty && prevRefundedQty === 0
    ? true
    : (prevRefundedQty + refundQty) >= itemQty;

  const productName = (item.products as any)?.name || item.description;
  // Prorate the line amounts by refunded quantity
  const round2q = (n: number) => Math.round(n * 100) / 100;
  // Early payment / sibling discount lines linked to this class line reduce what was actually paid.
  const { data: linkedDiscounts } = await supabase
    .from('invoice_items')
    .select('id, total_amount, metadata')
    .eq('invoice_id', item.invoice_id)
    .filter('metadata->>discount_for_item', 'eq', item.id);
  const activeDiscounts = (linkedDiscounts || []).filter((d: any) => (d.metadata as any)?.refunded !== true);
  const linkedDiscountTotal = activeDiscounts.reduce((s: number, d: any) => s + Number(d.total_amount || 0), 0);
  const lineGross = Number(item.total_amount || 0);
  const discountFactor = lineGross > 0 ? Math.max(0, (lineGross + linkedDiscountTotal) / lineGross) : 1;
  const gross = lineRefundGross({ unitPrice: Number((item as any).unit_price || 0), quantity: itemQty, taxRate: Number((item as any).tax_rate || 0), taxAmount: Number(item.tax_amount || 0), totalAmount: lineGross, customerLineTotal: (item.metadata as any)?.customer_line_total != null ? Number((item.metadata as any).customer_line_total) : null, linkedDiscountTotal });
  const refundAmount = round2q((gross / itemQty) * refundQty);
  const refundItemAmount = round2q(((item.total_amount * discountFactor) / itemQty) * refundQty);
  const refundTaxAmount = round2q((item.tax_amount / itemQty) * refundQty);

  // 2. Create student credit (positive = credit to student)
  const { error: creditError } = await supabase
    .from('student_credits')
    .insert({
      student_id: invoice.student_id,
      amount: refundAmount,
      type: 'item_refund',
      reference_id: invoiceItemId,
      description: `Refund for ${productName}${refundQty < itemQty ? ` (×${refundQty} of ${itemQty})` : ''} from Invoice #${invoice.invoice_number}`,
    });


  if (creditError) {
    logger.error('Error creating refund credit', creditError);
    throw new Error(`Failed to create refund credit: ${creditError.message}`);
  }

  // Mark linked discount lines refunded together with a full refund of their class line.
  if (isFullRefund) {
    for (const d of activeDiscounts as any[]) {
      await supabase.from('invoice_items').update({ metadata: { ...((d.metadata as any) || {}), refunded: true, refunded_at: new Date().toISOString() } }).eq('id', d.id);
    }
  }

  // 3. Deactivate entitlement linked to this item — only on a full refund;
  // a partial refund keeps the enrolment and entitlement active.
  if (isFullRefund) {
    await supabase
      .from('entitlements')
      .update({ is_active: false, notes: `Deactivated - item refunded: ${reason}` })
      .eq('source_id', invoiceItemId)
      .eq('source_type', 'invoice_item');

  }

  // 4b. Grading registration cleanup for grading-fee or lesson refunds
  // ----------------------------------------------------------------
  // Two scenarios are handled term-agnostically:
  //   A) The refunded item IS the grading fee (grading_registrations.invoice_item_id === item.id)
  //      → If a sibling lesson item on the same invoice is still active, keep
  //        the registration row but clear slot/invoice link and untick Ready
  //        (so the student remains visible as Source B in the grading list).
  //      → If no sibling lesson item is active, delete the registration when
  //        no result has been recorded yet.
  //   B) The refunded item is a LESSON item paired with a grading registration
  //      whose grading fee item lives on the same invoice
  //      → If the grading item has also been refunded (or doesn't exist),
  //        delete the registration when no result has been recorded.
  //      → Otherwise leave the registration intact (grading still paid).
  // Partial refunds skip this cleanup entirely — the enrolment stays active.
  if (isFullRefund) try {
    // Pull all sibling items on the same invoice, including refund metadata,
    // so we can decide whether the grading fee or lesson side is still active.
    const { data: siblingItems } = await supabase
      .from('invoice_items')
      .select('id, product_id, metadata, products(category_id, is_lesson, product_categories(name))')
      .eq('invoice_id', invoice.id);

    const itemsList = (siblingItems || []) as any[];
    const isItemRefunded = (it: any): boolean => {
      const md = (it?.metadata as Record<string, any>) || {};
      return md?.refunded === true;
    };
    const itemCategoryName = (it: any): string => (it?.products?.product_categories?.name || '').toLowerCase();
    const itemIsLesson = (it: any): boolean => !!it?.products?.is_lesson;

    const refundedItemRow = itemsList.find(i => i.id === invoiceItemId);
    const isGradingItem = refundedItemRow ? itemCategoryName(refundedItemRow) === 'grading' : false;
    const isLessonItem = refundedItemRow ? itemIsLesson(refundedItemRow) : false;

    // Scenario A: grading fee refunded
    if (isGradingItem) {
      const { data: regsByItem } = await supabase
        .from('grading_registrations')
        .select('id, term_id, result, grading_slot_id, invoice_item_id')
        .eq('invoice_item_id', invoiceItemId);

      for (const reg of regsByItem || []) {
        // Treat the just-refunded item as already refunded for the active-lesson check
        const lessonStillActive = itemsList.some(
          i => i.id !== invoiceItemId && itemIsLesson(i) && !isItemRefunded(i)
        );
        if (lessonStillActive) {
          await supabase
            .from('grading_registrations')
            .update({
              ready_for_grading: false,
              grading_slot_id: null,
              invoice_item_id: null,
            })
            .eq('id', reg.id);
        } else if (!reg.result) {
          await supabase
            .from('grading_registrations')
            .delete()
            .eq('id', reg.id);
        }
        // If result is set, leave the row alone (grading already happened).
      }
    }

    // Scenario B: lesson item refunded — find any registration linked to a
    // grading item on the same invoice, for the same student.
    if (isLessonItem) {
      const gradingItemIds = itemsList
        .filter(i => itemCategoryName(i) === 'grading')
        .map(i => i.id);

      if (gradingItemIds.length > 0) {
        const { data: linkedRegs } = await supabase
          .from('grading_registrations')
          .select('id, result, invoice_item_id')
          .eq('student_id', invoice.student_id)
          .in('invoice_item_id', gradingItemIds);

        for (const reg of linkedRegs || []) {
          const gradingItem = itemsList.find(i => i.id === reg.invoice_item_id);
          const gradingRefunded = gradingItem ? isItemRefunded(gradingItem) : true;
          // The just-refunded lesson is the only one on the invoice if no other
          // active lesson items remain.
          const anotherLessonActive = itemsList.some(
            i => i.id !== invoiceItemId && itemIsLesson(i) && !isItemRefunded(i)
          );
          if (!anotherLessonActive && gradingRefunded && !reg.result) {
            await supabase
              .from('grading_registrations')
              .delete()
              .eq('id', reg.id);
          }
          // Otherwise leave the registration alone — grading is still paid.
        }
      }
    }
  } catch (gradingCleanupError) {
    logger.error('Grading registration cleanup after refund failed (non-fatal)', gradingCleanupError);
  }

  // 5. Mark item metadata — track refunded quantity; only flag the line as
  // fully refunded once the whole quantity has been refunded.
  const existingMetadata = (item.metadata as Record<string, any>) || {};
  const newRefundedQty = prevRefundedQty + refundQty;
  await supabase
    .from('invoice_items')
    .update({
      metadata: {
        ...existingMetadata,
        refunded: isFullRefund,
        refunded_quantity: newRefundedQty,
        refund_reason: reason,
        refunded_at: new Date().toISOString(),
      },
    })
    .eq('id', invoiceItemId);

  // 6. Recalculate invoice totals — the refund returns the prorated amount
  // and its tax, so both the invoice total and what counts as paid come down.
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const { data: remainingItems } = await supabase
    .from('invoice_items')
    .select('id, metadata')
    .eq('invoice_id', invoice.id);
  const anyLeft = (remainingItems || []).some((r: any) => r.metadata?.refunded !== true);

  let newTotal = Math.max(0, round2(invoice.total_amount - refundAmount));
  // GST-inclusive lines carry tax_amount 0 — reduce invoice GST in proportion instead.
  let newTax = refundTaxAmount > 0
    ? Math.max(0, round2(invoice.tax_amount - refundTaxAmount))
    : (invoice.total_amount > 0 ? Math.max(0, round2(invoice.tax_amount * newTotal / invoice.total_amount)) : 0);
  let newSubtotal = Math.max(0, round2(invoice.subtotal - refundItemAmount));
  if (!anyLeft) { newTotal = 0; newTax = 0; newSubtotal = 0; }
  const newAmountPaid = Math.max(0, round2(Math.min(invoice.amount_paid, newTotal)));
  const newBalance = round2(newTotal - newAmountPaid);
  const newRefundedAmount = round2(Number((invoice as any).refunded_amount || 0) + refundAmount);

  await supabase
    .from('invoices')
    .update({
      total_amount: newTotal,
      tax_amount: newTax,
      subtotal: newSubtotal,
      amount_paid: newAmountPaid,
      balance_due: newBalance,
      refunded_amount: newRefundedAmount,
      ...(anyLeft ? {} : { status: 'cancelled' }),
      updated_at: new Date().toISOString(),
    })
    .eq('id', invoice.id);

  // 7. Log the change
  await logInvoiceChange({
    invoice_id: invoice.id,
    action: 'item_removed',
    changes: {
      action: 'item_refund',
      item_description: productName,
      refund_quantity: refundQty,
      refund_amount: refundAmount,
      reason,
    },
  });
};

/**
 * Refund several line items on the same invoice in one pass.
 * Each item goes through the full single-item refund logic so credits,
 * entitlements, enrolments, grading cleanup and invoice totals stay consistent.
 */
export const refundLineItems = async (
  invoiceItemIds: string[],
  reason: string,
  quantities?: Record<string, number>
): Promise<void> => {
  for (const itemId of invoiceItemIds) {
    await refundLineItem(itemId, reason, quantities?.[itemId]);
  }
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
  refunded_amount?: number;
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
