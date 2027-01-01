import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ApprovalMoney from './approvals/ApprovalMoney';
import { formatDateTime } from '@/utils/dateFormat';
import { toast } from 'sonner';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';
import DeletionRefundDialog from '@/components/common/DeletionRefundDialog';
import { invoiceRefundChoiceLabel } from '@/utils/invoiceRefundChoice';

/** Pending credit refunds + invoice deletions. Renders only for the all-branch password (RPC refuses others). */
const PendingApprovalsList: React.FC<{ hideWhenEmpty?: boolean | undefined; onCount?: ((n: number) => void) | undefined }> = ({ hideWhenEmpty, onCount }) => {
  const qc = useQueryClient();
  const [profileId, setProfileId] = React.useState<string | null>(null);
  const [invoiceView, setInvoiceView] = React.useState<{ id: string; number: string } | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [refundAsk, setRefundAsk] = React.useState<{ r: any; paid: number } | null>(null);
  const pw = () => sessionStorage.getItem('access_pw_v1') || '';
  const { data, isError } = useQuery({
    queryKey: ['access-pending-approvals'],
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_pending_approvals', { p_password: pw() });
      if (error) throw error;
      return data as { refunds: any[]; deletions: any[]; edits?: any[] | undefined; item_refunds?: any[] | undefined; discounts?: any[] | undefined };
    },
  });
  const waiting = data ? ['refunds', 'deletions', 'edits', 'item_refunds', 'discounts'].reduce((n, k) => n + ((data as any)[k]?.length || 0), 0) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { onCount?.(waiting); }, [waiting]);
  if (isError || !data) return null;
  const refunds = data.refunds || [];
  const deletions = data.deletions || [];
  const edits = data.edits || [];
  const itemRefunds = data.item_refunds || [];
  const discounts = data.discounts || [];
  const total = refunds.length + deletions.length + edits.length + itemRefunds.length + discounts.length;

  const decideOther = async (kind: 'discount' | 'item_refund', r: any, approve: boolean) => {
    let reason: string | null = null;
    if (approve) {
      const msg = kind === 'discount'
        ? `Approve the discount for ${r.student_name || 'this student'}? The invoice will be created.`
        : `Approve the item refund on ${r.invoice_number || 'this invoice'}? The amount becomes student credit.`;
      if (!window.confirm(msg)) return;
    } else {
      reason = window.prompt('Reason for rejecting?');
      if (reason === null) return;
    }
    setBusy(r.id);
    const fn = kind === 'discount' ? 'access_invoice_discount_decide' : 'access_invoice_item_refund_decide';
    const { data: res, error } = await (supabase as any).rpc(fn, { p_password: pw(), p_id: r.id, p_approve: approve, p_reason: reason });
    setBusy(null);
    if (error) {
      toast.error(`${approve ? 'Could not approve' : 'Could not reject'}${r.invoice_number ? ` ${r.invoice_number}` : ''}`, { description: `${error.message}. Nothing was changed.`, duration: 20000, closeButton: true });
      return;
    }
    toast.success(!approve ? 'Rejected'
      : kind === 'discount' ? `Approved${res?.invoice_number ? ` · ${res.invoice_number} created` : ''}`
      : `Refunded $${Number(res?.refunded || 0).toFixed(2)} as credit`);
    qc.invalidateQueries({ queryKey: ['access-pending-approvals'] });
  };
  const otherActions = (kind: 'discount' | 'item_refund', r: any) => (
    <div className="flex gap-1 shrink-0">
      <Button size="sm" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideOther(kind, r, true)}>Approve</Button>
      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideOther(kind, r, false)}>Reject</Button>
    </div>
  );

  const decideEdit = async (r: any, approve: boolean) => {
    let reason: string | null = null;
    if (approve) {
      if (!window.confirm(`Approve the edit to invoice ${r.invoice_number || ''}? The requested changes will be applied.`)) return;
    } else {
      reason = window.prompt('Reason for rejecting this edit?');
      if (reason === null) return;
    }
    setBusy(r.id);
    const { data: res, error } = await (supabase as any).rpc('access_invoice_edit_decide', { p_password: pw(), p_id: r.id, p_approve: approve, p_reason: reason });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(!approve ? 'Rejected' : res === 'note' ? 'Closed. Apply the described change in the invoice editor.' : 'Edit approved and applied');
    qc.invalidateQueries({ queryKey: ['access-pending-approvals'] });
  };

  const runDeletion = async (r: any, approve: boolean, refund: boolean) => {
    setBusy(r.id);
    const { error } = await (supabase as any).rpc('access_invoice_deletion_decide', { p_password: pw(), p_id: r.id, p_approve: approve, p_refund: refund });
    setBusy(null);
    setRefundAsk(null);
    if (error) { toast.error(error.message); return; }
    toast.success(approve ? (refund ? 'Deleted — payments refunded as credit' : 'Deleted without refund') : 'Rejected');
    qc.invalidateQueries({ queryKey: ['access-pending-approvals'] });
  };

  const decide = async (kind: 'refund' | 'deletion', r: any, approve: boolean) => {
    if (kind === 'deletion' && approve && r.invoice_id) {
      const { data: paid, error } = await (supabase as any).rpc('invoice_deletion_paid_amount', { p_id: r.id, p_password: pw() });
      if (error) { toast.error(error.message); return; }
      if (Number(paid) > 0) { setRefundAsk({ r, paid: Number(paid) }); return; }
    }
    const what = kind === 'refund'
      ? `${approve ? 'Approve' : 'Reject'} the $${Number(r.amount || 0).toFixed(2)} credit refund for ${r.student_name || 'this student'}?`
      : `${approve ? 'Approve deleting' : 'Reject deleting'} invoice ${r.invoice_number || ''}?${approve ? ' This permanently removes the invoice and its payments.' : ''}`;
    if (!window.confirm(what)) return;
    setBusy(r.id);
    const { error } = kind === 'refund'
      ? await (supabase as any).rpc('access_credit_refund_decide', { p_password: pw(), p_id: r.id, p_approve: approve })
      : await (supabase as any).rpc('access_invoice_deletion_decide', { p_password: pw(), p_id: r.id, p_approve: approve });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(approve ? 'Approved' : 'Rejected');
    qc.invalidateQueries({ queryKey: ['access-pending-approvals'] });
  };

  const actions = (kind: 'refund' | 'deletion', r: any) => (
    <div className="flex gap-1 shrink-0">
      <Button size="sm" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decide(kind, r, true)}>Approve</Button>
      <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decide(kind, r, false)}>Reject</Button>
    </div>
  );
  const money = (v: any) => `$${Number(v || 0).toFixed(2)}`;
  const Row = ({ type, r, request, moneyLine, actions: act }: { type: string; r: any; request: string; moneyLine: React.ReactNode; actions: React.ReactNode }) => (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2 font-medium break-words">
          <Badge variant="outline" className="text-[10px]">{type}</Badge>
          {r.student_name ? name(r) : <span className="text-muted-foreground">Name not recorded</span>}
          {r.invoice_id && r.invoice_number
            ? <button type="button" className="text-xs text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button>
            : r.invoice_number ? <span className="text-xs">{r.invoice_number}</span> : null}
          {r.branch_name && <span className="text-xs font-normal text-muted-foreground">{r.branch_name}</span>}
        </div>
        <p className="text-[11px] break-words"><span className="text-muted-foreground">Request </span>{request}</p>
        {moneyLine}
        <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
      </div>
      {act}
    </div>
  );
  const name = (r: any) => r.student_id && r.student_name
    ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setProfileId(r.student_id)}>{r.student_name}</button>
    : (r.student_name || '');

  if (hideWhenEmpty && !isError && total === 0) return null;
  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base flex items-center gap-2">
          Invoice requests {total > 0 && <Badge variant="destructive">{total}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {total === 0 && <p className="text-sm text-muted-foreground">Nothing waiting for approval.</p>}
        {discounts.map((r) => (
          <Row key={r.id} type="Invoice discount" r={r}
            request={`Approve a ${money(r.discount)} discount${r.items ? ` on ${r.items}` : ''}${r.reason ? ` — ${r.reason}` : ''}`}
            moneyLine={<ApprovalMoney invoiceTotal={r.total} requested={r.discount} requestedLabel="Discount" />}
            actions={otherActions('discount', r)} />
        ))}
        {itemRefunds.map((r) => (
          <Row key={r.id} type="Item refund" r={r}
            request={`Refund ${r.items || 'item'} as student credit${r.reason ? ` — ${r.reason}` : ''}`}
            moneyLine={r.amount != null ? <ApprovalMoney requested={r.amount} requestedLabel="Refund" /> : null}
            actions={otherActions('item_refund', r)} />
        ))}
        {edits.map((r) => (
          <Row key={r.id} type="Edit invoice" r={r}
            request={`Apply changes to ${r.item_count || 0} line${r.item_count === 1 ? '' : 's'}${r.note ? ` — ${r.note}` : ''}`}
            moneyLine={r.new_total != null ? <p className="text-[11px]"><span className="text-muted-foreground">Total </span>{money(r.old_total)} → <b>{money(r.new_total)}</b></p> : null}
            actions={<div className="flex gap-1 shrink-0">
              <Button size="sm" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideEdit(r, true)}>Approve</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideEdit(r, false)}>Reject</Button>
            </div>} />
        ))}
        {refunds.map((r) => (
          <Row key={r.id} type="Credit refund" r={r}
            request={`Pay out ${money(r.amount)} of student credit${r.reason ? ` — ${r.reason}` : ''}`}
            moneyLine={<ApprovalMoney requested={r.amount} requestedLabel="Refund" />}
            actions={actions('refund', r)} />
        ))}
        {deletions.map((r) => (
          <Row key={r.id} type="Delete invoice" r={r}
            request={`Delete invoice${r.reason ? ` — ${r.reason}` : ''}`}
            moneyLine={<>
              <ApprovalMoney invoiceTotal={r.total} paid={r.paid} />
              <p className="text-[11px]"><span className="text-muted-foreground">Staff choice </span><span className="font-medium">{invoiceRefundChoiceLabel(r.requested_refund_choice)}</span></p>
            </>}
            actions={actions('deletion', r)} />
        ))}
      </CardContent>
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} />
      <DeletionRefundDialog open={!!refundAsk} invoiceNumber={refundAsk?.r.invoice_number} paid={refundAsk?.paid ?? 0} busy={!!busy}
        requestedChoice={refundAsk?.r.requested_refund_choice ?? null}
        onCancel={() => setRefundAsk(null)} onConfirm={(refund) => refundAsk && runDeletion(refundAsk.r, true, refund)} />
      <InvoiceDetailDialog invoiceId={invoiceView?.id ?? null} invoiceNumber={invoiceView?.number ?? null} open={!!invoiceView} onOpenChange={(o) => !o && setInvoiceView(null)} />
    </Card>
  );
};

export default PendingApprovalsList;
