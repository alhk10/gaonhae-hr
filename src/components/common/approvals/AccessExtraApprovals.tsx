/**
 * Withdrawal and payment-deletion approvals for the all-branch /access password,
 * so Hp97533488 has the same control as superadmin. Hidden for branch passwords
 * (the RPC refuses them) and when nothing is waiting.
 */
import MergeRequestDetails, { MergeResultSummary } from './MergeRequestDetails';
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { ApprovalLinksProvider, StudentLink, InvoiceLink } from './ApprovalLinks';
import ApprovalMoney from './ApprovalMoney';

const pw = () => sessionStorage.getItem('access_pw_v1') || '';

export type AccessApprovalKind =
  | 'withdrawals' | 'payment_deletions' | 'leave' | 'claims' | 'grading' | 'submissions' | 'transfers' | 'merges' | 'booking_edits' | 'orders';

interface Props {
  /** Show only these request kinds (one card per group in Approval Requests); all kinds when omitted. */
  kinds?: AccessApprovalKind[] | undefined;
  title?: string | undefined;
  /** Reports every waiting request of every kind, for the Approval Requests total. */
  onCount?: ((n: number) => void) | undefined;
}

const AccessExtraApprovals: React.FC<Props> = ({ kinds, title, onCount }) => {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | number | null>(null);
  const { data } = useQuery({
    queryKey: ['access-extra-approvals'],
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_extra_approvals', { p_password: pw() });
      if (error) return null;
      const { data: staff } = await (supabase as any).rpc('access_staff_approvals', { p_password: pw() });
      const { data: del } = await (supabase as any).rpc('access_deletion_approvals', { p_password: pw() });
      const { data: ops } = await (supabase as any).rpc('access_ops_approvals', { p_password: pw() });
      const { data: ops2 } = await (supabase as any).rpc('access_ops2_approvals', { p_password: pw() });
      return { ...(data as any), booking_edits: ops2?.booking_edits || [], orders: ops2?.orders || [], transfers: ops?.transfers || [], merges: ops?.merges || [], leave: staff?.leave || [], claims: staff?.claims || [], grading: del?.grading || [], submissions: del?.submissions || [] } as Record<string, any[]>;
    },
    staleTime: 30_000,
  });
  const waiting = data ? Object.values(data).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { onCount?.(waiting); }, [waiting]);
  if (!data) return null;
  const pick = (kind: AccessApprovalKind) => (!kinds || kinds.includes(kind) ? data[kind] || [] : []);
  const w = pick('withdrawals'), d = pick('payment_deletions'), lv = pick('leave'), cl = pick('claims');
  const gd = pick('grading'), sd = pick('submissions'), tr = pick('transfers'), mg = pick('merges'), be = pick('booking_edits'), po = pick('orders');
  const total = w.length + d.length + lv.length + cl.length + gd.length + sd.length + tr.length + mg.length + be.length + po.length;
  if (!total) return null;

  const decide = async (fn: string, id: string | number, approve: boolean, withReason: boolean) => {
    let reason: string | null = null;
    if (!approve && withReason) { reason = window.prompt('Reason for rejecting?') ?? null; if (reason === null) return; }
    if (approve && !window.confirm('Approve this request?')) return;
    setBusy(id);
    const args: any = { p_password: pw(), p_id: id, p_approve: approve };
    if (withReason) args.p_reason = reason;
    const { data: result, error } = await (supabase as any).rpc(fn, args);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    if (approve && fn === 'access_merge_decide') toast.success(`Students merged. ${MergeResultSummary(result)}`, { duration: 12000 });
    else toast.success(approve ? 'Approved' : 'Rejected');
    qc.invalidateQueries();
  };

  const Buttons = ({ fn, id, withReason }: { fn: string; id: string | number; withReason: boolean }) => (
    <div className="flex gap-1 shrink-0">
      <Button size="sm" className="h-7 text-xs" disabled={busy === id} onClick={() => decide(fn, id, true, withReason)}>Approve</Button>
      <Button size="sm" variant="outline" className="h-7 text-xs text-destructive" disabled={busy === id} onClick={() => decide(fn, id, false, withReason)}>Reject</Button>
    </div>
  );

  return (
    <ApprovalLinksProvider>
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-base flex items-center gap-2">
            {title || 'Superadmin approvals'} <Badge variant="destructive">{total}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {w.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">Withdrawal</Badge>
                  <StudentLink name={r.student_name} studentId={r.student_id} className="font-medium" />
                  {r.branch_name && <span className="text-xs text-muted-foreground">{r.branch_name}</span>}
                </div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Withdraw student (status → withdrawn)</p>
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_withdrawal_decide" id={r.id} withReason />
            </div>
          ))}
          {d.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">Payment deletion</Badge>
                  <StudentLink name={r.student_name} studentId={r.student_id} className="font-medium" />
                  <InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} className="text-xs" />
                </div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Delete payment {r.payment_number || ''} ({String(r.payment_method || '').replace('_', ' ')}){r.reason ? ` — ${r.reason}` : ''}</p>
                <ApprovalMoney requested={r.amount} requestedLabel="Payment" invoiceTotal={r.invoice_total} paid={r.amount_paid} balanceDue={r.balance_due} />
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_payment_deletion_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {lv.map((r) => (
            <div key={`l${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Leave</Badge><span className="font-medium">{r.employee}</span></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>{r.type} leave {formatDate(r.start_date)} – {formatDate(r.end_date)} ({r.days} day{r.days === 1 ? '' : 's'}){r.reason ? ` — ${r.reason}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">{formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_leave_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {cl.map((r) => (
            <div key={`c${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Claim</Badge><span className="font-medium">{r.employee}</span></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>{r.type} claim{r.description ? ` — ${r.description}` : ''}</p>
                <ApprovalMoney requested={r.amount} requestedLabel="Claim" />
                <p className="text-[11px] text-muted-foreground">{formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_claim_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {gd.map((r) => (
            <div key={`g${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Grading deletion</Badge><StudentLink name={r.student_name} studentId={r.student_id} className="font-medium" /></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Remove grading registration{r.slot ? ` (${r.slot})` : ''}{r.reason ? ` — ${r.reason}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_grading_deletion_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {sd.map((r) => (
            <div key={`s${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Submission deletion</Badge><StudentLink name={r.student_name} studentId={r.student_id} className="font-medium" />
                  {r.invoice_id && <InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} className="text-xs" />}</div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Delete {String(r.source).replace('_', ' ')} submission{r.reference_number ? ` (ref ${r.reference_number})` : ''}{r.reason ? ` — ${r.reason}` : ''}</p>
                <ApprovalMoney requested={r.amount} requestedLabel="Submitted" />
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_submission_deletion_decide" id={r.id} withReason />
            </div>
          ))}
          {tr.map((r) => (
            <div key={`t${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Stock transfer</Badge><span className="font-medium">{r.product}{r.size_variant ? ` (${r.size_variant})` : ''}</span></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Move {r.quantity} from {r.from_branch || '—'} to {r.to_branch || '—'}{r.reason ? ` — ${r.reason}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_transfer_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {mg.map((r) => (
            <div key={`m${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Student merge</Badge><StudentLink name={r.keep_name} studentId={r.keep_id} className="font-medium" /></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Keep {r.keep_name || 'record'}, merge in and remove {r.drop_count} duplicate{r.drop_count === 1 ? '' : 's'}{r.drop_names ? ` (${r.drop_names})` : ''}</p>
                <MergeRequestDetails snapshot={r.snapshot} keepId={r.keep_id} />
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_merge_decide" id={r.id} withReason />
            </div>
          ))}
          {be.map((r) => (
            <div key={`b${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Booking change</Badge><span className="font-medium">{r.employee || 'Staff'}</span>{r.branch && <span className="text-xs text-muted-foreground">{r.branch}</span>}</div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>{r.request_type === 'cancel' ? 'Cancel' : r.request_type === 'swap' ? `Swap to ${r.new_employee || '—'} for` : `Move to ${r.new_branch || '—'} for`} booking on {r.date ? formatDate(r.date) : '—'}{r.reason ? ` — ${r.reason}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_booking_edit_decide" id={r.id} withReason={false} />
            </div>
          ))}
          {po.map((r) => (
            <div key={`o${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Purchase order</Badge><span className="font-medium">{r.product}{r.size_variant ? ` (${r.size_variant})` : ''}</span><span className="text-xs text-muted-foreground">{r.order_number}</span></div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Receive {r.quantity} into {r.location || '—'} at {Number(r.unit_cost || 0).toFixed(2)} each{r.notes ? ` — ${r.notes}` : ''}</p>
                <ApprovalMoney requested={r.total_cost} requestedLabel="Order total" />
                <p className="text-[11px] text-muted-foreground">by {r.requested_by || 'staff'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Buttons fn="access_inventory_order_decide" id={r.id} withReason />
            </div>
          ))}
        </CardContent>
      </Card>
    </ApprovalLinksProvider>
  );
};

export default AccessExtraApprovals;
