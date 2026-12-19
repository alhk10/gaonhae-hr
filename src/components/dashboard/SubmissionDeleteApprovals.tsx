/**
 * Transaction delete requests raised from the public /access lists
 * (school fees, grading, competitions, seminars, uniforms & guards).
 * Only superadmins can approve; approving runs the full deletion.
 * Also shows correction requests parents raised from the public forms
 * for already-verified submissions.
 */
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, Trash2, AlertCircle, Pencil } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDateTime } from '@/utils/dateFormat';
import { formatCurrency } from '@/utils/currencyUtils';
import {
  getPendingSubmissionDeletionRequests,
  getSubmissionDeletionRequestContext,
  type SubmissionDeleteSource,
  approveSubmissionDeletionRequest,
  rejectSubmissionDeletionRequest,
  SOURCE_LABELS,
} from '@/services/submissionDeletionRequestService';
import { StudentLink, InvoiceLink } from '@/components/common/approvals/ApprovalLinks';
import { submissionDeletionDetailLines } from '@/utils/submissionDeletionDetails';
import {
  getPendingSubmissionEditRequests,
  approveSubmissionEditRequest,
  rejectSubmissionEditRequest,
  getSubmissionEditRequestContext,
  type SubmissionEditRequest,
  type SubmissionEditRequestContext,
} from '@/services/publicDuplicateSubmissionService';
import { supabase } from '@/integrations/supabase/client';
import { correctionChanges, isNoteOnly } from '@/utils/correctionChanges';

const fmtVal = (field: string, v: string | number | null) =>
  v == null || v === '' ? '(empty)' : field === 'amount' ? formatCurrency(Number(v)) : String(v);

const invoiceBadge = (status: string | null, balance: number | null) => {
  const st = (status || '').toLowerCase();
  if (balance != null && Number(balance) <= 0.004 && ['paid', 'verified'].includes(st))
    return { label: 'Paid', cls: 'bg-green-100 text-green-800 border-green-200' };
  if (st.includes('partial')) return { label: 'Partially paid', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
  if (st === 'paid' || st === 'verified') return { label: 'Paid', cls: 'bg-green-100 text-green-800 border-green-200' };
  if (st === 'cancelled') return { label: 'Cancelled', cls: 'bg-muted text-muted-foreground' };
  return { label: 'Unpaid', cls: 'bg-red-100 text-red-800 border-red-200' };
};

const SubmissionDeleteApprovalsCard: React.FC = () => {
  const qc = useQueryClient();

  const { data: requests = [], isLoading, error } = useQuery({
    queryKey: ['pending-submission-deletion-requests'],
    queryFn: getPendingSubmissionDeletionRequests,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const requestIds = requests.map((r) => r.id);
  const { data: contexts = [], isLoading: contextLoading, error: contextError } = useQuery({
    queryKey: ['pending-submission-deletion-requests', 'context', requestIds],
    queryFn: () => getSubmissionDeletionRequestContext(requestIds),
    enabled: requestIds.length > 0,
    staleTime: 30_000,
  });
  const contextById = new Map(contexts.map((c) => [c.request_id, c]));

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['pending-submission-deletion-requests'] });
    qc.invalidateQueries({ queryKey: ['pending-submission-deletion-count'] });
    qc.invalidateQueries({ queryKey: ['submission-flags'] });
  };

  const approve = useMutation({
    mutationFn: approveSubmissionDeletionRequest,
    onSuccess: () => { toast.success('Record deleted'); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: (id: string) => rejectSubmissionDeletionRequest(id),
    onSuccess: () => { toast.success('Delete request rejected'); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (error) {
    return (
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-destructive" /> Transaction Delete Requests
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="w-4 h-4" /><span>Failed to load delete requests</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!isLoading && requests.length === 0) return null;

  return (
    <Card>
      <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
        <CardTitle className="text-sm sm:text-base flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-destructive" />
          Transaction Delete Requests
          {requests.length > 0 && (
            <Badge variant="destructive" className="text-[10px]">{requests.length}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6 space-y-2">
        {isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          requests.map((r) => {
            const ctx = contextById.get(r.id);
            const badge = ctx?.invoice_id ? invoiceBadge(ctx.invoice_status, ctx.invoice_balance) : null;
            const detailLines = submissionDeletionDetailLines(r.source, ctx?.details);
            return (
              <div key={r.id} className="rounded border p-2 space-y-1 text-xs" data-testid={`deletion-request-${r.id}`}>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="outline" className="text-[10px]">{SOURCE_LABELS[r.source]}</Badge>
                  <StudentLink
                    name={r.student_name || 'Unnamed'}
                    studentId={ctx?.student_id}
                    invoiceId={ctx?.invoice_id}
                    className="font-medium"
                  />
                  {r.reference_number && (
                    <span className="font-mono text-muted-foreground">{r.reference_number}</span>
                  )}
                  {r.amount != null && <span className="text-muted-foreground">{formatCurrency(r.amount)}</span>}
                </div>
                {contextLoading ? (
                  <div className="text-muted-foreground">Loading transaction details…</div>
                ) : contextError ? (
                  <div className="text-amber-700">Transaction details could not be loaded.</div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                      <span>Invoice:</span>
                      {ctx?.invoice_id ? (
                        <InvoiceLink invoiceId={ctx.invoice_id} invoiceNumber={ctx.invoice_number} />
                      ) : (
                        <span>No linked invoice</span>
                      )}
                      {badge && <Badge variant="outline" className={`text-[10px] ${badge.cls}`}>{badge.label}</Badge>}
                    </div>
                    {ctx?.invoice_id && (
                      <div className="text-muted-foreground">
                        Invoice total {formatCurrency(Number(ctx.invoice_total || 0))}
                        {' · '}Paid {formatCurrency(Number(ctx.invoice_paid || 0))}
                        {' · '}Balance {formatCurrency(Number(ctx.invoice_balance || 0))}
                      </div>
                    )}
                    {ctx?.branch_name && <div className="text-muted-foreground">Branch: {ctx.branch_name}</div>}
                    {detailLines.map((line, index) => (
                      <div key={`${index}-${line}`} className="text-muted-foreground break-words">{line}</div>
                    ))}
                  </>
                )}
                <div className="text-muted-foreground">
                  Reason: {r.reason || '—'}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Requested {formatDateTime(r.created_at)}
                  {r.requested_by ? ` by ${r.requested_by}` : ''}
                </div>
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    disabled={approve.isPending}
                    onClick={() => {
                      if (confirm('Approve and permanently delete this record?')) approve.mutate(r.id);
                    }}
                  >
                    <Check className="w-3 h-3 mr-1" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={reject.isPending}
                    onClick={() => reject.mutate(r.id)}
                  >
                    <X className="w-3 h-3 mr-1" /> Reject
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
};

const accessPw = () => sessionStorage.getItem('access_pw_v1') || '';
const accessDecide = async (id: string, approve: boolean) => {
  const { error } = await (supabase as any).rpc('access_submission_edit_decide', { p_password: accessPw(), p_id: id, p_approve: approve, p_note: null });
  if (error) throw new Error(error.message);
};

/** mode "access": same card for the all-branch /access password (the database refuses other passwords). */
export const SubmissionEditApprovals: React.FC<{ mode?: 'superadmin' | 'access' | undefined }> = ({ mode = 'superadmin' }) => {
  const qc = useQueryClient();
  const access = mode === 'access';

  const { data: adminRequests = [], isLoading: adminLoading } = useQuery({
    queryKey: ['pending-submission-edit-requests'],
    queryFn: getPendingSubmissionEditRequests,
    enabled: !access,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  // /access gets the requests and their live details in one password-checked request.
  const { data: accessData } = useQuery({
    queryKey: ['access-submission-edit-approvals'],
    enabled: access,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_submission_edit_approvals', { p_password: accessPw() });
      if (error) throw error;
      return data as { requests: SubmissionEditRequest[]; contexts: SubmissionEditRequestContext[] };
    },
  });
  const requests = access ? accessData?.requests ?? [] : adminRequests;
  const isLoading = access ? false : adminLoading;

  const ids = requests.map((r) => r.id);
  const { data: adminContexts = [], isLoading: adminContextLoading, error: contextError } = useQuery({
    queryKey: ['pending-submission-edit-requests', 'context', ids],
    queryFn: () => getSubmissionEditRequestContext(ids),
    enabled: !access && ids.length > 0,
    staleTime: 30_000,
  });
  const contexts = access ? accessData?.contexts ?? [] : adminContexts;
  const contextLoading = access ? false : adminContextLoading;
  const ctxById = new Map(contexts.map((c) => [c.request_id, c]));

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['pending-submission-edit-requests'] });
    qc.invalidateQueries({ queryKey: ['access-submission-edit-approvals'] });
    qc.invalidateQueries({ queryKey: ['submission-flags'] });
  };

  const approve = useMutation({
    mutationFn: (id: string) => (access ? accessDecide(id, true) : approveSubmissionEditRequest(id)),
    onSuccess: () => { toast.success('Correction applied'); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: (id: string) => (access ? accessDecide(id, false) : rejectSubmissionEditRequest(id)),
    onSuccess: () => { toast.success('Correction request rejected'); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!isLoading && requests.length === 0) return null;

  return (
    <Card>
      <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
        <CardTitle className="text-sm sm:text-base flex items-center gap-2">
          <Pencil className="w-4 h-4 text-amber-600" />
          Submission Correction Requests
          {requests.length > 0 && (
            <Badge variant="destructive" className="text-[10px]">{requests.length}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6 space-y-2">
        {isLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          requests.map((r) => (
            <div key={r.id} className="rounded border p-2 space-y-1 text-xs" data-testid={`correction-request-${r.id}`}>
              <div className="flex flex-wrap items-center gap-1">
                <Badge variant="outline" className="text-[10px]">{(SOURCE_LABELS as Record<string, string>)[r.source] ?? r.source}</Badge>
                {(() => {
                  const ctx = ctxById.get(r.id);
                  return (
                    <StudentLink
                      name={r.student_name || 'Unnamed'}
                      studentId={ctx?.student_id}
                      invoiceId={ctx?.invoice_id}
                      className="font-medium"
                    />
                  );
                })()}
                {r.reference_number && (
                  <span className="font-mono text-muted-foreground">{r.reference_number}</span>
                )}
                {r.amount != null && <span className="text-muted-foreground">{formatCurrency(r.amount)}</span>}
              </div>
              {(() => {
                const ctx = ctxById.get(r.id);
                const changes = correctionChanges(r.proposed_changes, ctx);
                const noteOnly = isNoteOnly(changes);
                const b = ctx?.invoice_number ? invoiceBadge(ctx.invoice_status, ctx.invoice_balance) : null;
                const detailSource = (r.source === 'school_fees_hello' ? 'school_fees' : r.source) as SubmissionDeleteSource;
                const detailLines = submissionDeletionDetailLines(detailSource, ctx?.details);
                return (
                  <>
                    <div className="space-y-0.5">
                      <div className="font-medium">What will change if approved:</div>
                      {noteOnly ? (
                        <Badge variant="outline" className="text-[10px] bg-muted">No changes – note only</Badge>
                      ) : (
                        changes.filter((c) => !c.same).map((c) => (
                          <div key={c.field} className="text-muted-foreground">
                            {c.label}: {fmtVal(c.field, c.from)} → <span className="font-medium text-foreground">{fmtVal(c.field, c.to)}</span>
                          </div>
                        ))
                      )}
                    </div>
                    {contextLoading ? (
                      <div className="text-muted-foreground">Loading transaction details…</div>
                    ) : contextError ? (
                      <div className="text-amber-700">Transaction details could not be loaded. Approval is still available.</div>
                    ) : !ctx ? (
                      <div className="text-amber-700">Current transaction details are unavailable. Approval is still available.</div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                          <span>Invoice:</span>
                          {ctx.invoice_id && ctx.invoice_number ? (
                            <>
                              <InvoiceLink invoiceId={ctx.invoice_id} invoiceNumber={ctx.invoice_number} />
                              {b && <Badge variant="outline" className={`text-[10px] ${b.cls}`}>{b.label}</Badge>}
                            </>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">No invoice yet</Badge>
                          )}
                        </div>
                        {ctx.invoice_id && ctx.invoice_number && (
                          <div className="text-muted-foreground">
                            Total {formatCurrency(Number(ctx.invoice_total ?? 0))} · Paid {formatCurrency(Number(ctx.invoice_paid ?? 0))} · Due {formatCurrency(Number(ctx.invoice_balance ?? 0))} · {ctx.payment_count ?? 0} payment{ctx.payment_count === 1 ? '' : 's'}
                          </div>
                        )}
                        {ctx.branch_name && <div className="text-muted-foreground">Branch: {ctx.branch_name}</div>}
                        {detailLines.map((line, index) => (
                          <div key={`${index}-${line}`} className="text-muted-foreground break-words">{line}</div>
                        ))}
                      </>
                    )}
                  </>
                );
              })()}
              <div className="text-[11px] text-muted-foreground">
                Requested {formatDateTime(r.created_at)}
                {r.requested_by ? ` by ${r.requested_by}` : ''}
                {r.reason ? ` — ${r.reason}` : ''}
              </div>
              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  disabled={approve.isPending}
                  onClick={() => {
                    const noteOnly = isNoteOnly(correctionChanges(r.proposed_changes, ctxById.get(r.id)));
                    const msg = noteOnly
                      ? 'Nothing will be changed. Close this note?'
                      : 'Approve and apply these changes to the submission?';
                    if (confirm(msg)) approve.mutate(r.id);
                  }}
                >
                  <Check className="w-3 h-3 mr-1" />
                  {isNoteOnly(correctionChanges(r.proposed_changes, ctxById.get(r.id))) ? 'Close (note only)' : 'Approve'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={reject.isPending}
                  onClick={() => reject.mutate(r.id)}
                >
                  <X className="w-3 h-3 mr-1" /> Reject
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
};

const SubmissionDeleteApprovals: React.FC = () => (
  <>
    <SubmissionDeleteApprovalsCard />
    <SubmissionEditApprovals />
  </>
);

export default SubmissionDeleteApprovals;
