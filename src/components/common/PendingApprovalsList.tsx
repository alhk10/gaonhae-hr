import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/utils/dateFormat';
import { toast } from 'sonner';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';
import DeletionRefundDialog from '@/components/common/DeletionRefundDialog';

/** Pending credit refunds + invoice deletions. Renders only for the all-branch password (RPC refuses others). */
const PendingApprovalsList: React.FC<{ hideWhenEmpty?: boolean }> = ({ hideWhenEmpty }) => {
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
      return data as { refunds: any[]; deletions: any[]; edits?: any[]; item_refunds?: any[]; discounts?: any[] };
    },
  });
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
    if (error) { toast.error(error.message); return; }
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
  const name = (r: any) => r.student_id && r.student_name
    ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setProfileId(r.student_id)}>{r.student_name}</button>
    : (r.student_name || '');

  if (hideWhenEmpty && !isError && total === 0) return null;
  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base flex items-center gap-2">
          Waiting for approval {total > 0 && <Badge variant="destructive">{total}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {total === 0 && <p className="text-sm text-muted-foreground">Nothing waiting for approval.</p>}
        {discounts.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words">
                <Badge variant="outline" className="mr-1">Invoice discount</Badge>{name(r)}
                {r.branch_name ? ` · ${r.branch_name}` : ''} · Total ${Number(r.total || 0).toFixed(2)} · <span className="text-destructive">Discount ${Number(r.discount || 0).toFixed(2)}</span>
              </div>
              <div className="text-xs text-muted-foreground break-words">
                {r.items ? `${r.items} · ` : ''}{r.reason ? `${r.reason} · ` : ''}by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}
              </div>
            </div>
            {otherActions('discount', r)}
          </div>
        ))}
        {itemRefunds.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words">
                <Badge variant="outline" className="mr-1">Item refund</Badge>
                {r.invoice_id && r.invoice_number
                  ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button>
                  : (r.invoice_number || '')}
                {r.student_name ? <> · {name(r)}</> : null}
              </div>
              <div className="text-xs text-muted-foreground break-words">
                {r.items ? `${r.items} · ` : ''}{r.reason ? `${r.reason} · ` : ''}by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}
              </div>
            </div>
            {otherActions('item_refund', r)}
          </div>
        ))}
        {edits.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words">
                <Badge variant="outline" className="mr-1">Edit invoice</Badge>
                {r.invoice_id && r.invoice_number
                  ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button>
                  : (r.invoice_number || '')}
                {r.student_name ? <> · {name(r)}</> : null}
                {r.new_total != null ? <> · ${Number(r.old_total || 0).toFixed(2)} → ${Number(r.new_total).toFixed(2)}</> : null}
              </div>
              <div className="text-xs text-muted-foreground break-words">
                {r.item_count ? `${r.item_count} line${r.item_count === 1 ? '' : 's'} · ` : ''}{r.note ? `${r.note} · ` : ''}by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}
              </div>
            </div>
            <div className="flex gap-1 shrink-0">
              <Button size="sm" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideEdit(r, true)}>Approve</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy === r.id} onClick={() => decideEdit(r, false)}>Reject</Button>
            </div>
          </div>
        ))}
        {refunds.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words"><Badge variant="outline" className="mr-1">Credit refund</Badge>{name(r)} · ${Number(r.amount || 0).toFixed(2)}</div>
              <div className="text-xs text-muted-foreground break-words">{r.reason ? `${r.reason} · ` : ''}by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</div>
            </div>
            {actions('refund', r)}
          </div>
        ))}
        {deletions.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words">
                <Badge variant="outline" className="mr-1">Delete invoice</Badge>
                {r.invoice_id && r.invoice_number
                  ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button>
                  : (r.invoice_number || 'Invoice already removed')}
                {r.student_name ? <> · {name(r)}</> : null}{r.total != null ? ` · $${Number(r.total).toFixed(2)}` : ''}
              </div>
              <div className="text-xs text-muted-foreground break-words">{[r.branch_name, r.reason].filter(Boolean).join(' · ')}{r.branch_name || r.reason ? ' · ' : ''}by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</div>
            </div>
            {actions('deletion', r)}
          </div>
        ))}
      </CardContent>
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} />
      <DeletionRefundDialog open={!!refundAsk} invoiceNumber={refundAsk?.r.invoice_number} paid={refundAsk?.paid ?? 0} busy={!!busy}
        onCancel={() => setRefundAsk(null)} onConfirm={(refund) => refundAsk && runDeletion(refundAsk.r, true, refund)} />
      <InvoiceDetailDialog invoiceId={invoiceView?.id ?? null} invoiceNumber={invoiceView?.number ?? null} open={!!invoiceView} onOpenChange={(o) => !o && setInvoiceView(null)} />
    </Card>
  );
};

export default PendingApprovalsList;
