/**
 * Invoice Deletion Approvals Component
 */

import { StudentLink, InvoiceLink } from '@/components/common/approvals/ApprovalLinks';
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, FileText, AlertCircle, Eye } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDate } from '@/utils/dateFormat';
import {
  getPendingInvoiceDeletionRequests,
  approveInvoiceDeletionRequest,
  rejectInvoiceDeletionRequest,
  getDeletionPaidAmount,
  type InvoiceDeletionRequest
} from '@/services/invoiceDeletionRequestService';
import { formatCurrency } from '@/utils/currencyUtils';
import InvoiceDialog from '@/components/sales/InvoiceDialog';
import DeletionRefundDialog from '@/components/common/DeletionRefundDialog';
import { invoiceRefundChoiceLabel } from '@/utils/invoiceRefundChoice';

const InvoiceDeletionApprovals: React.FC = () => {
  const queryClient = useQueryClient();
  const [viewInvoiceId, setViewInvoiceId] = useState<string | null>(null);
  const [refundAsk, setRefundAsk] = useState<{ id: string; number?: string | undefined; paid: number; requestedChoice?: string | null | undefined } | null>(null);

  const { data: requests = [], isLoading, error } = useQuery({
    queryKey: ['pending-invoice-deletion-requests'],
    queryFn: getPendingInvoiceDeletionRequests,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, refund }: { id: string; refund: boolean }) => approveInvoiceDeletionRequest(id, refund),
    onSuccess: (_d, v) => {
      setRefundAsk(null);
      toast.success(v.refund ? 'Invoice deleted — payments refunded as credit' : 'Invoice deleted without refund');
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-deletion-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-deletion-count'] });
    },
    onError: (error: Error) => { toast.error(`Failed to approve: ${error.message}`); }
  });

  const rejectMutation = useMutation({
    mutationFn: rejectInvoiceDeletionRequest,
    onSuccess: () => {
      toast.success('Deletion request rejected');
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-deletion-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-invoice-deletion-count'] });
    },
    onError: (error: Error) => { toast.error(`Failed to reject: ${error.message}`); }
  });

  const handleApprove = async (requestId: string) => {
    let paid = 0;
    try { paid = await getDeletionPaidAmount(requestId); } catch (e: any) { toast.error(e.message); return; }
    if (paid > 0) {
      const req = requests.find((r) => r.id === requestId);
      setRefundAsk({ id: requestId, number: req?.invoice_number, paid, requestedChoice: req?.requested_refund_choice ?? null });
      return;
    }
    if (confirm('Are you sure you want to approve this invoice deletion? This action cannot be undone.')) {
      approveMutation.mutate({ id: requestId, refund: true });
    }
  };

  const handleReject = (requestId: string) => {
    if (confirm('Are you sure you want to reject this deletion request?')) {
      rejectMutation.mutate(requestId);
    }
  };
  if (error) {
    return (
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <FileText className="w-4 h-4 text-destructive" />
            Invoice Deletion Requests
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="w-4 h-4" /><span>Failed to load deletion requests</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <FileText className="w-4 h-4 text-destructive" />
            Invoice Deletion
            {requests.length > 0 && (
              <Badge variant="destructive" className="text-xs">{requests.length}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-4 text-muted-foreground text-sm">
              <p>No pending invoice deletion requests</p>
            </div>
          ) : (
            <>
              {/* Mobile card layout */}
              <div className="space-y-2 md:hidden">
                {requests.map((request) => (
                  <div key={request.id} className="p-2.5 border rounded-lg bg-card space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <InvoiceLink invoiceId={request.invoice_id} invoiceNumber={request.invoice_number} className="font-medium text-sm" />
                        {request.student_name && <span className="text-xs text-muted-foreground ml-1">· <StudentLink name={request.student_name} studentId={request.student_id} invoiceId={request.invoice_id} /></span>}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => request.invoice_id && setViewInvoiceId(request.invoice_id)}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-green-600" onClick={() => handleApprove(request.id)} disabled={approveMutation.isPending || rejectMutation.isPending}>
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleReject(request.id)} disabled={approveMutation.isPending || rejectMutation.isPending}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {request.total_amount ? <span className="font-medium">{formatCurrency(request.total_amount)}</span> : null}
                      {' · '}{request.requested_by_email || 'Unknown'} · {formatDate(request.created_at)}
                    </div>
                    {request.reason && <p className="text-xs text-muted-foreground truncate">{request.reason}</p>}
                    <p className="text-xs"><span className="text-muted-foreground">Staff choice: </span><span className="font-medium">{invoiceRefundChoiceLabel(request.requested_refund_choice)}</span></p>
                    {request.paid_amount != null && <p className="text-xs text-muted-foreground">Paid {formatCurrency(request.paid_amount)}</p>}
                  </div>
                ))}
              </div>

              {/* Desktop table layout */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Invoice #</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Requested By</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requests.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell className="font-medium"><InvoiceLink invoiceId={request.invoice_id} invoiceNumber={request.invoice_number} /></TableCell>
                        <TableCell><StudentLink name={request.student_name || 'Name not recorded'} studentId={request.student_id} invoiceId={request.invoice_id} /></TableCell>
                        <TableCell className="font-medium">
                          {request.total_amount ? formatCurrency(request.total_amount) : '-'}
                          {request.paid_amount != null && <div className="text-xs font-normal text-muted-foreground">Paid {formatCurrency(request.paid_amount)}</div>}
                        </TableCell>
                        <TableCell><div className="text-sm">{request.requested_by_email || 'Unknown'}</div></TableCell>
                        <TableCell><div className="text-sm text-muted-foreground">{formatDate(request.created_at)}</div></TableCell>
                        <TableCell>
                          <div className="text-sm text-muted-foreground max-w-[200px] truncate">{request.reason || '-'}</div>
                          <div className="text-xs"><span className="text-muted-foreground">Staff choice: </span><span className="font-medium">{invoiceRefundChoiceLabel(request.requested_refund_choice)}</span></div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => request.invoice_id && setViewInvoiceId(request.invoice_id)}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50" onClick={() => handleApprove(request.id)} disabled={approveMutation.isPending || rejectMutation.isPending}><Check className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleReject(request.id)} disabled={approveMutation.isPending || rejectMutation.isPending}><X className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {viewInvoiceId && (
        <InvoiceDialog
          mode="view"
          invoiceId={viewInvoiceId}
          open={!!viewInvoiceId}
          onOpenChange={(open) => !open && setViewInvoiceId(null)}
        />
      )}
      <DeletionRefundDialog open={!!refundAsk} invoiceNumber={refundAsk?.number} paid={refundAsk?.paid ?? 0} busy={approveMutation.isPending}
        requestedChoice={refundAsk?.requestedChoice ?? null}
        onCancel={() => setRefundAsk(null)} onConfirm={(refund) => refundAsk && approveMutation.mutate({ id: refundAsk.id, refund })} />
    </>
  );
};

export default InvoiceDeletionApprovals;
