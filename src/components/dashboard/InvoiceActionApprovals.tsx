import { loose } from "@/lib/legacyTypes";
import InvoiceAdjustmentDetails from './InvoiceAdjustmentDetails';
import { adjustmentRequestOrder, type CurrentAdjustmentInvoice } from '@/utils/invoiceAdjustmentComparison';
import { editItemMetadata } from '@/utils/invoiceEditLine';
import { StudentLink, InvoiceLink } from '@/components/common/approvals/ApprovalLinks';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Check, X, Loader2, FileText } from 'lucide-react';
import { getPendingActionRequests, approveActionRequest, rejectActionRequest, type InvoiceActionRequest } from '@/services/invoiceActionRequestService';
import { cancelInvoice } from '@/services/invoiceService';
import { refundLineItems } from '@/services/invoiceRefundService';
import { completeCreditRefundRequest, releaseCreditRefundHold } from '@/services/studentCreditService';

import { reviewOverpaymentCredit } from '@/services/schoolFeesSubmissionService';
import { formatDate } from '@/utils/dateFormat';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';
import { SignedImagePreview } from '@/components/common/SignedImagePreview';
import DeletionRefundDialog from '@/components/common/DeletionRefundDialog';
import { invoiceRefundChoiceLabel } from '@/utils/invoiceRefundChoice';

const InvoiceActionApprovals: React.FC = () => {
  const queryClient = useQueryClient();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<InvoiceActionRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [viewInvoice, setViewInvoice] = useState<{ id: string; number: string } | null>(null);
  const [cancellationApproval, setCancellationApproval] = useState<{ request: InvoiceActionRequest; paid: number } | null>(null);

  const { data: requests = [] } = useQuery({
    queryKey: ['pending-invoice-action-requests'],
    queryFn: getPendingActionRequests,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const invoiceIds = React.useMemo(() => [...new Set(requests.map((r) => r.invoice_id).filter(Boolean))], [requests]);

  const adjustmentIds = React.useMemo(() => [...new Set(requests.filter(r => r.action_type === 'adjustment').map(r => r.invoice_id))].sort(), [requests]);
  const comparisonQuery = useQuery({
    queryKey: ['action-approval-comparisons', adjustmentIds, requests.map(r => r.id)],
    enabled: adjustmentIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('invoices')
        .select('id, branch_id, subtotal, tax_amount, discount_amount, total_amount, amount_paid, balance_due, invoice_items(*)')
        .in('id', adjustmentIds);
      if (error) throw error;
      const branchIds = [...new Set((data || []).map(i => i.branch_id).filter(Boolean))];
      const termIds = [...new Set(requests.filter(r => r.action_type === 'adjustment').flatMap(r => [
        ...(r.request_data?.originalItems || []), ...(r.request_data?.editItems || []),
      ]).map(i => i.metadata?.term_id).filter(Boolean))] as string[];
      const [branches, terms] = await Promise.all([
        branchIds.length ? supabase.from('branches').select('id, currency').in('id', loose(branchIds)) : Promise.resolve({ data: [], error: null }),
        termIds.length ? supabase.from('term_calendars').select('id, name').in('id', termIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (branches.error) throw branches.error;
      if (terms.error) throw terms.error;
      const currencies = new Map((branches.data || []).map(b => [b.id, b.currency]));
      const termNames = Object.fromEntries((terms.data || []).map(t => [t.id, t.name]));
      return new Map<string, CurrentAdjustmentInvoice>((data || []).map((i: any) => [i.id, { ...i, currency: currencies.get(i.branch_id), items: i.invoice_items, termNames }]));
    },
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
  const renderAdjustment = (request: InvoiceActionRequest) => request.action_type === 'adjustment' ? (
    <InvoiceAdjustmentDetails data={request.request_data || {}} current={comparisonQuery.data?.get(request.invoice_id)}
      loading={comparisonQuery.isLoading} error={comparisonQuery.isError} onRetry={() => comparisonQuery.refetch()}
      order={adjustmentRequestOrder(request, requests)} createdAt={request.created_at} />
  ) : null;

  const { data: paymentsByInvoice = new Map<string, any[]>() } = useQuery({
    queryKey: ['action-approval-payments', invoiceIds],
    enabled: invoiceIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('invoice_id, proof_of_payment_url, extra_proofs, payment_method, amount, payment_date, verification_status')
        .in('invoice_id', invoiceIds);
      const map = new Map<string, any[]>();
      (data || []).forEach((p: any) => {
        const arr = map.get(p.invoice_id) || [];
        arr.push(p);
        map.set(p.invoice_id, arr);
      });
      return map;
    },
    staleTime: 30 * 1000,
  });

  const renderProofs = (invoiceId: string) => {
    const list = paymentsByInvoice.get(invoiceId) || [];
    const urls: string[] = [];
    list.forEach((p: any) => {
      if (p.proof_of_payment_url) urls.push(p.proof_of_payment_url);
      const extras = Array.isArray(p.extra_proofs) ? p.extra_proofs : [];
      extras.forEach((e: any) => { const u = typeof e === 'string' ? e : e?.url; if (u) urls.push(u); });
    });
    if (urls.length === 0) {
      return <span className="text-[10px] text-muted-foreground">No proof</span>;
    }
    return (
      <div className="flex flex-wrap gap-1.5">
        {urls.map((u, i) => (
          <SignedImagePreview key={i} src={u} label="Payment proof" thumbClassName="h-14 w-14 object-cover rounded border hover:opacity-80" />
        ))}
      </div>
    );
  };

  // Look up the descriptions of every line item referenced by pending refund
  // requests, so multi-item refunds show the full list instead of just a count.
  const refundItemIds = React.useMemo(() => {
    const ids = new Set<string>();
    for (const r of requests) {
      if (r.action_type !== 'item_refund') continue;
      const rd = r.request_data as any;
      const list: string[] = Array.isArray(rd?.item_ids) && rd.item_ids.length > 0
        ? rd.item_ids
        : rd?.item_id ? [rd.item_id] : [];
      list.forEach((id) => ids.add(id));
    }
    return [...ids];
  }, [requests]);

  const { data: itemDescriptions = new Map<string, string>() } = useQuery({
    queryKey: ['refund-item-descriptions', refundItemIds],
    enabled: refundItemIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from('invoice_items')
        .select('id, description, products(name)')
        .in('id', refundItemIds);
      const map = new Map<string, string>();
      (data || []).forEach((it: any) => map.set(it.id, it.products?.name || it.description || 'Item'));
      return map;
    },
    staleTime: 5 * 60 * 1000,
  });

  const getRefundItemNames = (request: InvoiceActionRequest): string[] => {
    const rd = request.request_data as any;
    const ids: string[] = Array.isArray(rd?.item_ids) && rd.item_ids.length > 0
      ? rd.item_ids
      : rd?.item_id ? [rd.item_id] : [];
    return ids.map((id) => itemDescriptions.get(id) || 'Item');
  };

  if (requests.length === 0) return null;

  const renderCancellationChoice = (request: InvoiceActionRequest) => request.action_type === 'cancellation' ? (
    <p className="text-xs"><span className="text-muted-foreground">Staff choice: </span><span className="font-medium">{invoiceRefundChoiceLabel((request.request_data as any)?.requested_refund_choice)}</span></p>
  ) : null;

  const getActionLabel = (actionType: string) => {
    switch (actionType) {
      case 'cancellation': return 'Cancel';
      case 'item_refund': return 'Item Refund';
      case 'credit_refund': return 'Credit Refund';
      case 'overpayment_credit': return 'Overpayment → Credit';
      case 'adjustment': return 'Adjust';
      case 'payment_amount': return 'Payment Amount';
      default: return actionType;
    }
  };

  const getActionVariant = (actionType: string): 'destructive' | 'outline' | 'secondary' => {
    switch (actionType) {
      case 'cancellation': return 'destructive';
      case 'item_refund': return 'secondary';
      default: return 'outline';
    }
  };

  const handleApprove = async (request: InvoiceActionRequest, cancellationRefund?: boolean) => {
    if (request.action_type === 'cancellation' && cancellationRefund === undefined) {
      const paid = (paymentsByInvoice.get(request.invoice_id) || [])
        .filter((p) => p.payment_method !== 'credit' && p.verification_status !== 'rejected')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      setCancellationApproval({ request, paid });
      return;
    }
    try {
      setProcessingId(request.id);
      if (request.action_type === 'overpayment_credit') {
        const { data: { user } } = await supabase.auth.getUser();
        await reviewOverpaymentCredit(request.id, true, user?.email || 'superadmin');
        toast.success(`$${Number((request.request_data as any)?.amount || 0).toFixed(2)} added to student credits`);
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
        queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
        return;
      }
      if (request.action_type === 'payment_amount') {
        const { error } = await (supabase as any).rpc('approve_scanned_payment_amount', { p_request_id: request.id });
        if (error) throw error;
        toast.success('Payment amount updated');
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
        queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
        return;
      }
      if (request.action_type === 'cancellation') {
        await cancelInvoice(request.invoice_id, {
          refund: cancellationRefund ?? true,
          reason: String((request.request_data as any)?.reason || ''),
        });
      } else if (request.action_type === 'adjustment') {
        const requestData = request.request_data as any;
        const requestedItems: any[] = Array.isArray(requestData?.editItems) ? requestData.editItems : [];
        const requestedTotals = requestData?.editTotals;
        if (requestData?.note && requestedItems.length === 0) {
          // Described change from a password-only /access login: superadmin applies it
          // via the invoice editor, approval just closes the request.
          await approveActionRequest(request.id);
          toast.success('Edit request closed. Apply the described change in the invoice editor.');
          queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
          queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
          queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
          return;
        }
        if (!requestedTotals || requestedItems.length === 0) throw new Error('Adjustment details are incomplete');

        const { data: existingItems, error: existingError } = await supabase
          .from('invoice_items')
          .select('id')
          .eq('invoice_id', request.invoice_id);
        if (existingError) throw existingError;
        const requestedExistingIds = new Set(requestedItems.filter((item) => !item.isNew).map((item) => item.id));
        const removedIds = (existingItems || []).map((item) => item.id).filter((id) => !requestedExistingIds.has(id));
        if (removedIds.length > 0) {
          const { error } = await supabase.from('invoice_items').delete().in('id', removedIds);
          if (error) throw error;
        }

        for (const item of requestedItems.filter((entry) => !entry.isNew)) {
          const { error } = await supabase.from('invoice_items').update({
            product_id: item.product_id,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_rate: item.tax_rate,
            tax_amount: item.tax_amount,
            total_amount: item.total_amount,
            size_variant: item.size_variant || null,
            metadata: editItemMetadata(item),
            updated_at: new Date().toISOString(),
          }).eq('id', item.id).eq('invoice_id', request.invoice_id);
          if (error) throw error;
        }

        const newItems = requestedItems.filter((entry) => entry.isNew && entry.product_id).map((item) => ({
          invoice_id: request.invoice_id,
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
          tax_amount: item.tax_amount,
          total_amount: item.total_amount,
          size_variant: item.size_variant || null,
          metadata: editItemMetadata(item),
        }));
        if (newItems.length > 0) {
          const { error } = await supabase.from('invoice_items').insert(newItems);
          if (error) throw error;
        }

        const { error: invoiceError } = await supabase.from('invoices').update({
          subtotal: Number(requestedTotals.subtotal || 0),
          tax_amount: Number(requestedTotals.tax || 0),
          total_amount: Number(requestedTotals.total || 0),
          balance_due: Number(requestedTotals.balanceDue || 0),
          updated_at: new Date().toISOString(),
        }).eq('id', request.invoice_id);
        if (invoiceError) throw invoiceError;
        // Status always follows the balance after an approved edit.
        { const { error } = await (supabase as any).rpc('admin_recalc_invoice', { p_invoice_id: request.invoice_id }); if (error) throw error; }

        if (requestData?.convertOverpaymentToCredit) {
          const { data: { user } } = await supabase.auth.getUser();
          const { error } = await supabase.rpc('convert_invoice_edit_overpayment_to_credit', {
            p_invoice_id: request.invoice_id,
            p_actor: (user?.email || null)!,
          });
          if (error) throw error;
        }
      } else if (request.action_type === 'item_refund') {
        const requestData = request.request_data as any;
        const ids: string[] = Array.isArray(requestData?.item_ids) && requestData.item_ids.length > 0
          ? requestData.item_ids
          : requestData?.item_id ? [requestData.item_id] : [];
        if (ids.length > 0) {
          await refundLineItems(ids, requestData?.reason || 'Approved refund', requestData?.quantities || undefined);
        }
      } else if (request.action_type === 'credit_refund') {
        await completeCreditRefundRequest(request.request_data as any, request.requested_by_email || undefined);
      }
      await approveActionRequest(
        request.id,
        request.action_type === 'cancellation'
          ? { ...(request.request_data || {}), reviewed_refund_choice: cancellationRefund === false ? 'none' : 'credit' }
          : undefined,
      );
      if (request.action_type === 'cancellation') setCancellationApproval(null);
      const successMsg = request.action_type === 'cancellation'
        ? cancellationRefund === false ? 'Invoice cancelled without refund' : 'Invoice cancelled & refunded'
        : request.action_type === 'item_refund'
        ? 'Line item refunded'
        : request.action_type === 'credit_refund'
        ? 'Credit refund issued'
        : 'Adjustment approved';
      toast.success(`${successMsg} successfully`);
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
      queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
    } catch (error: any) {
      const msg = String(error?.message || '');
      if (/already (been )?(refunded|cancelled)|not found/i.test(msg)) {
        // The change was already made by another request — close this one quietly.
        await supabase.from('invoice_action_requests')
          .update({ status: 'superseded', reviewed_at: new Date().toISOString(), reviewed_by: 'system: duplicate' } as any)
          .eq('id', request.id);
        toast.info('Already done by an earlier request — removed from the list');
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
        queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
        queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
        return;
      }
      toast.error(`Failed to approve: ${msg}`);
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectClick = (request: InvoiceActionRequest) => {
    setSelectedRequest(request);
    setRejectionReason('');
    setRejectDialogOpen(true);
  };

  const handleReject = async () => {
    if (!selectedRequest) return;
    try {
      setProcessingId(selectedRequest.id);
      if (selectedRequest.action_type === 'credit_refund') {
        await releaseCreditRefundHold(selectedRequest.request_data as any);
      }
      if (selectedRequest.action_type === 'overpayment_credit') {
        const { data: { user } } = await supabase.auth.getUser();
        await reviewOverpaymentCredit(selectedRequest.id, false, user?.email || 'superadmin', rejectionReason);
      } else {
        await rejectActionRequest(selectedRequest.id, rejectionReason);
      }
      toast.success('Request rejected');
      setRejectDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] });
      queryClient.invalidateQueries({ queryKey: ['action-approval-comparisons'] });
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-action-count'] });
    } catch (error: any) {
      toast.error(`Failed to reject: ${error.message}`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4 pb-2">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Invoice Action Approvals
            <Badge variant="destructive" className="text-xs">{requests.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
          {/* Mobile card layout */}
          <div className="space-y-2 md:hidden">
            {requests.map((request) => (
              <div key={request.id} className="p-2.5 border rounded-lg bg-card space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant={getActionVariant(request.action_type)} className="text-[10px] shrink-0">
                      {getActionLabel(request.action_type)}
                    </Badge>
                    <button type="button" className="font-medium text-sm text-primary hover:underline truncate text-left" onClick={() => setViewInvoice({ id: request.invoice_id, number: request.invoice_number! })}>{request.invoice_number}</button>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" aria-label={`Approve ${request.invoice_number}`} onClick={() => handleApprove(request)} disabled={processingId === request.id}>
                      {processingId === request.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5 text-green-600" />}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive" aria-label={`Reject ${request.invoice_number}`} onClick={() => handleRejectClick(request)} disabled={processingId === request.id}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  <StudentLink name={request.student_name} invoiceId={request.invoice_id} /> · {request.requested_by_email} · {formatDate(new Date(request.created_at))}
                </div>
                <div className="pt-1">{renderProofs(request.invoice_id)}</div>
                {renderAdjustment(request)}
                {renderCancellationChoice(request)}
                {request.action_type === 'item_refund' && (
                  <>
                    <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                      {getRefundItemNames(request).map((name, i) => (
                        <li key={i}>{name}</li>
                      ))}
                    </ul>
                    {(request.request_data as any)?.note && (
                      <div className="text-xs text-muted-foreground whitespace-pre-wrap break-words">Requested change: {(request.request_data as any).note}</div>
                    )}
                    {(request.request_data as any)?.reason && (
                      <div className="text-xs text-muted-foreground truncate">Reason: {(request.request_data as any).reason}</div>
                    )}
                    {Array.isArray((request.request_data as any)?.editItems) && (
                      <AdjustmentDiff data={request.request_data as any} />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>

          {/* Desktop table layout */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Requested By</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell>
                      <Badge variant={getActionVariant(request.action_type)}>
                        {getActionLabel(request.action_type)}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">
                      <button type="button" className="text-primary hover:underline" onClick={() => setViewInvoice({ id: request.invoice_id, number: request.invoice_number! })}>{request.invoice_number}</button>
                      <div className="mt-1">{renderProofs(request.invoice_id)}</div>
                      {renderAdjustment(request)}
                      {renderCancellationChoice(request)}
                      {request.action_type === 'item_refund' && (
                        <ul className="text-xs text-muted-foreground font-normal list-disc pl-4 mt-0.5 space-y-0.5">
                          {getRefundItemNames(request).map((name, i) => (
                            <li key={i}>{name}</li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                    <TableCell><StudentLink name={request.student_name} invoiceId={request.invoice_id} /></TableCell>
                    <TableCell className="text-muted-foreground text-sm">{request.requested_by_email}</TableCell>
                    <TableCell className="text-sm">{formatDate(new Date(request.created_at))}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="default" aria-label={`Approve ${request.invoice_number}`} onClick={() => handleApprove(request)} disabled={processingId === request.id}>
                          {processingId === request.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="destructive" aria-label={`Reject ${request.invoice_number}`} onClick={() => handleRejectClick(request)} disabled={processingId === request.id}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <DeletionRefundDialog
        open={!!cancellationApproval}
        operation="cancellation"
        invoiceNumber={cancellationApproval?.request.invoice_number}
        paid={cancellationApproval?.paid ?? 0}
        requestedChoice={(cancellationApproval?.request.request_data as any)?.requested_refund_choice ?? null}
        busy={processingId === cancellationApproval?.request.id}
        onCancel={() => { if (!processingId) setCancellationApproval(null); }}
        onConfirm={(refund) => { if (cancellationApproval) void handleApprove(cancellationApproval.request, refund); }}
      />

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Request</DialogTitle>
            <DialogDescription>Provide a reason for rejecting this {selectedRequest?.action_type === 'item_refund' ? 'item refund' : selectedRequest?.action_type} request.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Reason</Label>
            <Textarea value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} placeholder="Enter rejection reason..." rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={processingId !== null}>
              {processingId && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {viewInvoice && (
        <InvoiceDetailDialog invoiceId={viewInvoice.id} invoiceNumber={viewInvoice.number} open={!!viewInvoice} onOpenChange={(o) => { if (!o) setViewInvoice(null); }} />
      )}
    </>
  );
};

export default InvoiceActionApprovals;

const money = (n: any) => `$${Number(n || 0).toFixed(2)}`;
/** Line-by-line view of a proposed invoice edit: added, removed and changed lines, with each line's remark. */
const AdjustmentDiff: React.FC<{ data: any }> = ({ data }) => {
  const orig: any[] = Array.isArray(data.originalItems) ? data.originalItems : [];
  const next: any[] = data.editItems || [];
  const origById = new Map(orig.map(o => [o.id, o]));
  const keptIds = new Set(next.filter(i => !i.isNew).map(i => i.id));
  const rows: Array<{ kind: 'added' | 'removed' | 'changed' | 'same'; label: string; before?: string | undefined; after?: string | undefined; remark?: string | undefined }> = [];
  for (const i of next) {
    const after = `${i.quantity} × ${money(i.unit_price)}${i.size_variant ? ` (${i.size_variant})` : ''} = ${money(i.total_amount)}`;
    const o = !i.isNew ? origById.get(i.id) : null;
    if (!o) { rows.push({ kind: orig.length ? 'added' : 'same', label: i.description, after, remark: i.remark }); continue; }
    const before = `${o.quantity} × ${money(o.unit_price)}${o.size_variant ? ` (${o.size_variant})` : ''} = ${money(o.total_amount)}`;
    const changed = o.product_id !== i.product_id || o.description !== i.description || before !== after;
    rows.push({ kind: changed ? 'changed' : 'same', label: changed && o.description !== i.description ? `${o.description} → ${i.description}` : i.description, before: changed ? before : undefined, after, remark: i.remark });
  }
  for (const o of orig) if (!keptIds.has(o.id)) rows.push({ kind: 'removed', label: o.description, before: `${o.quantity} × ${money(o.unit_price)} = ${money(o.total_amount)}` });
  const cls = { added: 'bg-primary/10', removed: 'bg-destructive/10 line-through text-destructive', changed: 'bg-accent', same: '' } as const;
  return (
    <div className="mt-1 overflow-x-auto rounded border">
      <table className="w-full text-[11px]">
        <thead className="bg-muted"><tr><th className="px-1.5 py-1 text-left">Item</th><th className="px-1.5 py-1 text-left">Change</th><th className="px-1.5 py-1 text-left">Remark</th></tr></thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={idx} className={`border-t ${cls[r.kind]}`}>
              <td className="px-1.5 py-1 break-words">{r.kind !== 'same' && <span className="mr-1 font-semibold uppercase text-[9px]">{r.kind}</span>}{r.label}</td>
              <td className="px-1.5 py-1 whitespace-nowrap">{r.before && r.after ? <>{r.before} → <b>{r.after}</b></> : (r.after || r.before)}</td>
              <td className="px-1.5 py-1 break-words text-muted-foreground">{r.remark || '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end gap-3 border-t px-1.5 py-1 text-[11px]">
        {data.originalTotal != null && <span>Old total {money(data.originalTotal)}</span>}
        <span className="font-semibold">New total {money(data.editTotals?.total)}</span>
      </div>
    </div>
  );
};

