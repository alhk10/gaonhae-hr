/**
 * School Fees tab embedded in /access.
 * Lists school-fee payments submitted through the public /hello chat and lets
 * unlocked staff verify, reject or delete a submission (with its auto invoice).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PdfPagesPreview from '@/components/common/PdfPagesPreview';
import InvoiceDialog from '@/components/sales/InvoiceDialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, XCircle, Trash2, Loader2, AlertTriangle, FileText, UserPlus, Settings, Undo2, Upload, Pencil, ImagePlus, Coins } from 'lucide-react';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import StatusBadge from './StatusBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { SignedImage } from '@/components/common/SignedMedia';
import { formatDateTime } from '@/utils/dateFormat';
import { formatCurrency } from '@/utils/currencyUtils';
import { formatBranchCurrency } from '@/utils/branchCurrency';
import { useAuth } from '@/contexts/AuthContext';
import {
  getSchoolFeesList,
  verifySchoolFeesSubmission,
  rejectSchoolFeesSubmission,
  getSchoolFeesDeleteContext,
  deleteSchoolFeesSubmission,
  getSchoolFeesStudentMatches,
  matchSchoolFeesSubmission,
  getSchoolFeesInvoiceDetail,
  adminReplaceSchoolFeesProof,
  type SchoolFeesRow,
} from '@/services/schoolFeesSubmissionService';
import { getInvoicePDFBlob } from '@/utils/invoicePDFGenerator';
import { getPublicInvoiceFull } from '@/services/publicInvoiceService';
import SchoolFeeProductSettingsDialog from '@/components/grading-list/SchoolFeeProductSettingsDialog';
import InvoicePaymentsList from './InvoicePaymentsList';
import { SchoolFeesEditDialog, SchoolFeesExtraProofDialog, SchoolFeesOverpayDialog, schoolFeesPaidDiff } from './SchoolFeesRowDialogs';
import StudentProfileDialog from './StudentProfileDialog';
import StudentNameButton from './StudentNameButton';
import SubmissionFlagBadges, { useSubmissionFlags } from './SubmissionFlagBadges';
import { recordMatchEvent, rememberMatch } from '@/services/submissionMatchHistoryService';
import { rememberSchoolFeesContact } from '@/services/studentContactService';
import { useIsSuperadminUser } from '@/hooks/useIsSuperadminUser';
import { submitSubmissionDeletionRequest } from '@/services/submissionDeletionRequestService';


interface Props {
  branchFilter: string;
  /** When set, the branch is fixed by a branch password */
  lockedBranch?: string | undefined;
  canEdit?: boolean | undefined;
  canDelete?: boolean | undefined;
  /** Bump to re-apply drill filters from the Summary tab */
  drillNonce?: number | undefined;
  drillPendingOnly?: boolean | undefined;
}


const itemsSummary = (row: SchoolFeesRow) =>
  (row.items || [])
    .filter((i) => !i.category || i.category === 'Classes')
    .map((i) => {
      const name = i.product_name || 'Item';
      const term = i.term_name ? ` — ${i.term_name}` : '';
      const qty = i.qty && i.qty > 1 ? ` ×${i.qty}` : '';
      return `${name}${term}${qty}`;
    })
    .join(', ');

const methodLabel = (m?: string | null) =>
  m === 'bank_transfer' ? 'Bank transfer' : m === 'paynow' ? 'PayNow' : (m || '—');

const SchoolFeesTab: React.FC<Props> = ({ branchFilter, canEdit, canDelete, drillNonce, drillPendingOnly }) => {
  const qc = useQueryClient();
  const { data: feeFlags } = useSubmissionFlags('school_fees');
  const { user } = useAuth();
  const actor = user?.employeeId || user?.email || 'admin';

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_verification' | 'verified' | 'rejected'>('all');
  useEffect(() => {
    if (drillPendingOnly) setStatusFilter('pending_verification');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillNonce, drillPendingOnly]);
  const [search, setSearch] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [proofRow, setProofRow] = useState<SchoolFeesRow | null>(null);
  const [invoiceRow, setInvoiceRow] = useState<SchoolFeesRow | null>(null);
  const [refundInvoiceId, setRefundInvoiceId] = useState<string | null>(null);
  const [invoiceEditOpen, setInvoiceEditOpen] = useState(false);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{ balance: number; currency: string }>({ balance: 0, currency: 'S$' });
  const [invoiceRefresh, setInvoiceRefresh] = useState(0);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [rejectRow, setRejectRow] = useState<SchoolFeesRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteRow, setDeleteRow] = useState<SchoolFeesRow | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const { isSuperadmin: isSuperadminUser, email: superadminEmail } = useIsSuperadminUser();
  const [matchRow, setMatchRow] = useState<SchoolFeesRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [proofReuploadBusy, setProofReuploadBusy] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<SchoolFeesRow | null>(null);
  const [extraProofRow, setExtraProofRow] = useState<SchoolFeesRow | null>(null);
  const [overpayRow, setOverpayRow] = useState<SchoolFeesRow | null>(null);
  const refreshList = () => qc.invalidateQueries({ queryKey: ['school-fees-list'] });
  const rowExtras = (row: SchoolFeesRow) => {
    const diff = schoolFeesPaidDiff(row);
    const scanned = !!row.proof_url && row.scan_amount != null;
    // No amount read from the screenshot, or screenshots don't add up to the amount due
    const mismatch = !!row.proof_url && (row.scan_amount == null ? ((row.extra_proofs?.length || 0) === 0 && row.status === 'pending_verification') || (diff != null && Math.round(Math.abs(diff) * 100) > 0) : diff != null && Math.round(Math.abs(diff) * 100) > 0);
    return { diff, scanned, mismatch, short: diff != null && diff < -0.01, over: diff != null && diff > 0.01 };
  };

  // Build the invoice PDF for the selected row and preview it inline
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (!invoiceRow) {
      setInvoiceUrl(null);
      setInvoiceError(null);
      return;
    }
    setInvoiceLoading(true);
    setInvoiceError(null);
    (async () => {
      try {
        const detail = invoiceRow.source === 'hello' && invoiceRow.invoice_id
          ? await getPublicInvoiceFull(invoiceRow.invoice_id)
          : await getSchoolFeesInvoiceDetail(invoiceRow.id);
        if (!detail) throw new Error('No invoice found for this payment');
        if (!cancelled) {
          setPreviewInvoiceId(detail.id || invoiceRow.invoice_id || null);
          const d: any = detail;
          const country = String(d.country || d.branch_country || d.branch?.country || '').toLowerCase();
          setPreviewMeta({ balance: Math.max(0, Number(d.balance_due ?? 0)), currency: country.startsWith('au') ? 'A$' : 'S$' });
        }
        const blob = await getInvoicePDFBlob(detail);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setInvoiceUrl(objectUrl);
      } catch (e: any) {
        if (!cancelled) setInvoiceError(e?.message || 'Could not load invoice');
      } finally {
        if (!cancelled) setInvoiceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [invoiceRow, invoiceRefresh]);


  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['school-fees-list', statusFilter],
    queryFn: () => getSchoolFeesList(null, statusFilter === 'all' ? null : statusFilter),
    staleTime: 30 * 1000,
  });

  const { data: deleteCtx, isLoading: ctxLoading } = useQuery({
    queryKey: ['school-fees-delete-context', deleteRow?.id],
    queryFn: () => getSchoolFeesDeleteContext(deleteRow!.id),
    enabled: !!deleteRow,
    staleTime: 0,
  });

  const { data: matches = [], isLoading: matchesLoading } = useQuery({
    queryKey: ['school-fees-student-matches', matchRow?.id],
    queryFn: () => getSchoolFeesStudentMatches(matchRow!.id),
    enabled: !!matchRow,
    staleTime: 0,
  });


  const [sortBy, setSortBy] = useState<'invoice' | 'payment'>(() => (localStorage.getItem('school_fees_sort_v2') === 'invoice' ? 'invoice' : 'payment'));
  const toggleSort = () => setSortBy((v) => { const n = v === 'invoice' ? 'payment' : 'invoice'; localStorage.setItem('school_fees_sort_v2', n); return n; });
  const paymentIds = useMemo(() => Array.from(new Set((rows as SchoolFeesRow[]).map((r: any) => r.payment_id).filter(Boolean))) as string[], [rows]);
  const { data: paidAtMap = {} } = useQuery({
    queryKey: ['school-fees-payment-dates', paymentIds.join(',')],
    enabled: sortBy === 'payment' && paymentIds.length > 0,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_school_fee_payment_dates', { p_ids: paymentIds });
      if (error) throw error;
      return Object.fromEntries((data || []).map((d: any) => [d.id, d.paid_at])) as Record<string, string>;
    },
  });
  const rowDate = (r: any): string | null => sortBy === 'invoice'
    ? r.created_at
    : (r.payment_id ? paidAtMap[r.payment_id] || null : (r.source === 'submission' ? r.created_at : null));

  const filtered = useMemo(() => {
    let res = rows as SchoolFeesRow[];
    if (branchFilter !== 'all') res = res.filter((r) => (r.branch_name || '—') === branchFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      res = res.filter((r) =>
        `${r.student_name || ''} ${r.contact_name || ''} ${r.contact_email || ''} ${r.reference_number || ''}`
          .toLowerCase()
          .includes(q),
      );
    }
    const t = (r: any) => { const d = rowDate(r); return d ? new Date(d).getTime() : -Infinity; };
    return [...res].sort((a, b) => t(b) - t(a));
  }, [rows, branchFilter, search, sortBy, paidAtMap]);


  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['school-fees-list'] });
  };

  const handleVerify = async (row: SchoolFeesRow) => {
    setBusy(true);
    try {
      await verifySchoolFeesSubmission(row.id, actor);
      toast.success('Payment verified');
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not verify payment');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectRow) return;
    setBusy(true);
    try {
      await rejectSchoolFeesSubmission(rejectRow.id, rejectReason.trim(), actor);
      toast.success('Payment rejected');
      setRejectRow(null);
      setRejectReason('');
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not reject payment');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteRow) return;
    setBusy(true);
    try {
      if (!isSuperadminUser) {
        await submitSubmissionDeletionRequest({
          source: 'school_fees',
          recordId: deleteRow.id,
          studentName: deleteRow.student_name,
          referenceNumber: (deleteRow as any).reference_number ?? null,
          amount: (deleteRow as any).amount ?? null,
          reason: deleteReason.trim(),
          requestedBy: superadminEmail || actor,
        });
        toast.success('Delete request sent for superadmin approval');
        setDeleteRow(null);
        setDeleteReason('');
        qc.invalidateQueries({ queryKey: ['submission-flags'] });
        return;
      }
      await deleteSchoolFeesSubmission(deleteRow.id, actor);
      toast.success('Submission deleted');
      setDeleteRow(null);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not delete submission');
    } finally {
      setBusy(false);
    }
  };

  const handleMatch = async (studentId: string) => {
    if (!matchRow) return;
    setBusy(true);
    try {
      await matchSchoolFeesSubmission(matchRow.id, studentId, actor);
      await rememberSchoolFeesContact(matchRow.id, studentId);
      await recordMatchEvent({
        scope: 'school-fees',
        submissionId: matchRow.id,
        studentId,
        method: 'manual',
        actor,
      });
      // Remember the pick so the same person matches automatically next time.
      await rememberMatch({
        subject: {
          name: matchRow.contact_name || null,
          dateOfBirth: matchRow.contact_dob || null,
          email: matchRow.contact_email || null,
        },
        preferredStudentId: studentId,
        actor,
      });
      toast.success('Student linked and invoice created');
      setMatchRow(null);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not link student');
    } finally {
      setBusy(false);
    }
  };

  const isPdf = (url?: string | null) => !!url && url.toLowerCase().includes('.pdf');



  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="text-lg font-semibold mr-auto">School Fees</h2>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student"
          className="h-8 w-full sm:w-[180px] text-xs"
        />
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
          <SelectTrigger className="h-8 w-full sm:w-[170px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending_verification">Pending verification</SelectItem>
            <SelectItem value="verified">Paid &amp; Verified</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={toggleSort}>
          Sort: {sortBy === 'invoice' ? 'Invoice date' : 'Payment date'}
        </Button>
        {canEdit && (
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            title="Class availability & pricing"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="h-4 w-4" />
          </Button>
        )}
      </div>

      <SchoolFeeProductSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        actor={actor}
      />


      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading payments…
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-10 text-center">
          No school fee payments found.
        </p>
      ) : (
        <div className="access-list-shell overflow-x-auto">
          <Table className="access-list-table">
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Date</TableHead>
                <TableHead className="text-xs">Student</TableHead>
                <TableHead className="text-xs">Branch</TableHead>
                <TableHead className="text-xs">Items</TableHead>
                <TableHead className="text-xs text-right">Amount</TableHead>
                <TableHead className="text-xs">Method</TableHead>
                <TableHead className="text-xs">Proof</TableHead>
                <TableHead className="text-xs">Invoice</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-xs text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell data-label="Date" data-field="date" className="text-xs whitespace-nowrap">{formatDateTime(rowDate(row), '—')}</TableCell>
                  <TableCell data-label="Student" data-field="student" className="text-xs font-medium">
                    <StudentNameButton
                      name={row.student_name || row.contact_name || '—'}
                      studentId={row.student_id}
                      onOpen={setProfileId}
                    />
                    <SubmissionFlagBadges flag={feeFlags?.[row.id]} />
                    {!row.student_id && (
                      <div className="space-y-0.5">
                        <Badge variant="outline" className="text-[10px] bg-orange-100 text-orange-800 border-orange-200">
                          Unmatched
                        </Badge>
                        {row.contact_email && (
                          <div className="text-[10px] text-muted-foreground break-all">{row.contact_email}</div>
                        )}
                        {row.contact_dob && (
                          <div className="text-[10px] text-muted-foreground">DOB {row.contact_dob}</div>
                        )}
                      </div>
                    )}
                  </TableCell>

                  <TableCell data-label="Branch" data-field="branch" className="text-xs">
                    {row.branch_name || '—'}
                    {(row as any).origin && (
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        {(row as any).origin === 'hello' ? 'Hello' : (row as any).origin === 'auto' ? 'Auto' : 'Manual'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell data-label="Items" data-field="details" className="text-xs max-w-[220px]">
                    <span className="line-clamp-2 break-words">{itemsSummary(row) || '—'}</span>
                  </TableCell>
                  <TableCell data-label="Amount" data-field="amount" className="text-xs text-right whitespace-nowrap">
                    {formatBranchCurrency(Number(row.amount || 0), row.branch_id || row.branch_name)}
                    {(() => {
                      const x = rowExtras(row);
                      if (!x.mismatch) return null;
                      return (
                        <div className="mt-0.5 flex flex-col items-end gap-0.5">
                          <Badge variant="outline" className="text-[10px] bg-amber-100 text-amber-800 border-amber-200">
                            {x.diff == null ? 'Amount not read' : x.over ? `Overpaid ${formatCurrency(x.diff)}` : `Short ${formatCurrency(-x.diff)}`}
                          </Badge>
                          {row.overpayment_request_status && (
                            <span className="text-[10px] text-muted-foreground">Credit {row.overpayment_request_status}</span>
                          )}
                        </div>
                      );
                    })()}
                  </TableCell>
                  <TableCell data-label="Method" data-field="method" className="text-xs whitespace-nowrap">{methodLabel(row.payment_method)}</TableCell>
                  <TableCell data-label="Proof" data-field="proof">
                    {row.proof_url ? (
                      <button
                        type="button"
                        onClick={() => setProofRow(row)}
                        className="block"
                        title="View proof"
                      >
                        {isPdf(row.proof_url) ? (
                          <FileText className="h-6 w-6 text-muted-foreground" />
                        ) : (
                          <SignedImage
                            src={row.proof_url}
                            alt="Payment proof"
                            className="h-8 w-8 object-cover rounded border"
                          />
                        )}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                    {(row.extra_proofs?.length || 0) > 0 && (
                      <span className="text-[10px] text-muted-foreground">+{row.extra_proofs!.length}</span>
                    )}
                  </TableCell>
                  <TableCell data-label="Invoice" data-field="invoice" className="text-xs font-mono whitespace-nowrap">
                    {row.invoice_id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInvoiceRow(row)}
                          className="text-primary underline underline-offset-2 hover:opacity-80"
                          title="View invoice"
                        >
                          {row.invoice_number || 'View'}
                        </button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px] text-orange-600"
                          onClick={() => setRefundInvoiceId(row.invoice_id)}
                          title="Refund as credit"
                        >
                          <Undo2 className="h-3 w-3 mr-1" />Refund
                        </Button>
                      </div>
                    ) : (
                      '—'
                    )}
                  </TableCell>

                  <TableCell data-label="Status" data-field="status">
                    <StatusBadge status={row.invoice_status || row.status} className="text-[10px]" />
                  </TableCell>
                  {(canEdit || canDelete) && row.source === 'hello' && (
                    <TableCell data-label="Actions" data-field="actions" className="text-right text-[10px] text-muted-foreground whitespace-nowrap">
                      {canEdit && (
                        <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit" disabled={busy} onClick={() => setEditRow(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && rowExtras(row).mismatch && !rowExtras(row).over && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-amber-600" title="Add 2nd payment screenshot" onClick={() => setExtraProofRow(row)}>
                          <ImagePlus className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && rowExtras(row).over && !row.overpayment_request_status && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-emerald-600" title="Request overpayment as credit" disabled={!row.student_id} onClick={() => setOverpayRow(row)}>
                          <Coins className="h-4 w-4" />
                        </Button>
                      )}
                      <div>{row.status === 'pending_verification' ? 'Check on dashboard' : 'Paid via /hello'}</div>
                    </TableCell>
                  )}
                  {(canEdit || canDelete) && row.source !== 'hello' && (
                    <TableCell data-label="Actions" data-field="actions" className="text-right whitespace-nowrap">
                      {canEdit && (
                        <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit" disabled={busy} onClick={() => setEditRow(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && rowExtras(row).mismatch && !rowExtras(row).over && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-amber-600" title="Add 2nd payment screenshot" onClick={() => setExtraProofRow(row)}>
                          <ImagePlus className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && rowExtras(row).over && !row.overpayment_request_status && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-emerald-600" title="Request overpayment as credit" disabled={!row.student_id} onClick={() => setOverpayRow(row)}>
                          <Coins className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && !row.student_id && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-blue-600"
                          title="Link to student"
                          disabled={busy}
                          onClick={() => setMatchRow(row)}
                        >
                          <UserPlus className="h-4 w-4" />
                        </Button>
                      )}

                      {canEdit && row.status !== 'verified' && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-green-600"
                          title="Verify"
                          disabled={busy}
                          onClick={() => handleVerify(row)}
                        >
                          <CheckCircle className="h-4 w-4" />
                        </Button>
                      )}
                      {canEdit && row.status !== 'rejected' && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-amber-600"
                          title="Reject"
                          disabled={busy}
                          onClick={() => { setRejectRow(row); setRejectReason(''); }}
                        >
                          <XCircle className="h-4 w-4" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          title="Delete"
                          disabled={busy}
                          onClick={() => setDeleteRow(row)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <SchoolFeesEditDialog row={editRow} onClose={() => setEditRow(null)} onDone={refreshList} actor={actor} />
      <SchoolFeesExtraProofDialog row={extraProofRow} onClose={() => setExtraProofRow(null)} onDone={refreshList} />
      <SchoolFeesOverpayDialog row={overpayRow} onClose={() => setOverpayRow(null)} onDone={refreshList} actor={actor} />
      <RefundAsCreditDialog
        publicMode
        invoiceId={refundInvoiceId}
        open={!!refundInvoiceId}
        onOpenChange={(o) => { if (!o) setRefundInvoiceId(null); }}
        onRefunded={() => qc.invalidateQueries({ queryKey: ['school-fees-list'] })}
      />

      {/* Paid invoice preview */}
      <Dialog open={!!invoiceRow} onOpenChange={(o) => !o && setInvoiceRow(null)}>
        <DialogContent className="max-w-[95vw] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              Invoice {invoiceRow?.invoice_number || ''}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {invoiceRow?.student_name || invoiceRow?.contact_name || '—'} —{' '}
              {formatCurrency(Number(invoiceRow?.amount || 0))}
              {invoiceRow?.invoice_status ? ` · ${invoiceRow.invoice_status}` : ''}
            </DialogDescription>
          </DialogHeader>
          {invoiceLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Generating invoice…
            </div>
          ) : invoiceError ? (
            <p className="py-10 text-center text-xs text-destructive">{invoiceError}</p>
          ) : invoiceUrl ? (
            <PdfPagesPreview url={invoiceUrl} />
          ) : null}
          {previewInvoiceId && invoiceUrl && (
            <InvoicePaymentsList invoiceId={previewInvoiceId} signedIn={!!isSuperadminUser} reloadKey={invoiceRefresh}
              balance={previewMeta.balance} currency={previewMeta.currency} />
          )}
          <DialogFooter className="gap-2">
            {canEdit && previewInvoiceId && invoiceUrl && (
              <Button variant="outline" size="sm" className="text-xs" onClick={() => setInvoiceEditOpen(true)}>
                <Pencil className="mr-1 h-3 w-3" /> Edit
              </Button>
            )}
            {invoiceUrl && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => window.open(invoiceUrl, '_blank')}
                >
                  Open / Print
                </Button>
                <Button
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = invoiceUrl;
                    a.download = `${invoiceRow?.invoice_number || 'invoice'}.pdf`;
                    a.click();
                  }}
                >
                  Download
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {invoiceEditOpen && previewInvoiceId && (
        <InvoiceDialog mode="edit" invoiceId={previewInvoiceId} open={invoiceEditOpen}
          onOpenChange={setInvoiceEditOpen}
          onInvoiceUpdated={() => { setInvoiceRefresh(k => k + 1); refreshList(); }} />
      )}

      {/* Proof preview */}

      <Dialog open={!!proofRow} onOpenChange={(o) => !o && setProofRow(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <div>
              <DialogTitle className="text-base">Payment proof</DialogTitle>
              <DialogDescription className="text-xs">
                {proofRow?.student_name} — {formatCurrency(Number(proofRow?.amount || 0))}
              </DialogDescription>
            </div>
            {proofRow && (
              <>
                <input
                  id="school-fees-proof-reupload-input"
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file || !proofRow) return;
                    setProofReuploadBusy(true);
                    try {
                      const newUrl = await adminReplaceSchoolFeesProof(proofRow.id, file, proofRow.branch_id);
                      toast.success('Payment proof replaced');
                      setProofRow({ ...proofRow, proof_url: newUrl });
                      qc.invalidateQueries({ queryKey: ['school-fees-list'] });
                    } catch (err: any) {
                      toast.error(err?.message || 'Failed to reupload payment proof');
                    } finally {
                      setProofReuploadBusy(false);
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={proofReuploadBusy}
                  onClick={() => document.getElementById('school-fees-proof-reupload-input')?.click()}
                  title="Reupload payment proof"
                >
                  <Upload className="h-4 w-4 mr-1" />
                  {proofReuploadBusy ? 'Uploading…' : 'Reupload'}
                </Button>
              </>
            )}
          </DialogHeader>
          {proofRow?.proof_url && (
            isPdf(proofRow.proof_url) ? (
              <a
                href={proofRow.proof_url}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary underline"
              >
                Open PDF proof
              </a>
            ) : (
              <SignedImage
                src={proofRow.proof_url}
                alt="Payment proof"
                className="w-full max-h-[70vh] object-contain rounded border"
              />
            )
          )}
          {proofRow && (proofRow.scan_amount != null || (proofRow.extra_proofs?.length || 0) > 0) && (
            <div className="text-xs text-muted-foreground">
              First screenshot: {proofRow.scan_amount != null ? formatCurrency(proofRow.scan_amount) : 'amount not read'}
            </div>
          )}
          {(proofRow?.extra_proofs || []).map((p, i) => (
            <div key={i} className="space-y-1">
              <div className="text-xs text-muted-foreground">
                Screenshot {i + 2}: {p.amount != null ? formatCurrency(Number(p.amount)) : 'no amount entered'}
              </div>
              <SignedImage src={p.url} alt={`Payment proof ${i + 2}`} className="w-full max-h-[50vh] object-contain rounded border" />
            </div>
          ))}
          {proofRow && proofRow.paid_total != null && (
            <div className="text-xs font-medium">
              Total from screenshots {formatCurrency(proofRow.paid_total)} · due {formatCurrency(Number(proofRow.amount || 0))}
            </div>
          )}
          {proofRow && canEdit && rowExtras(proofRow).mismatch && !rowExtras(proofRow).over && (
            <Button size="sm" variant="outline" className="text-xs" onClick={() => { setExtraProofRow(proofRow); setProofRow(null); }}>
              <ImagePlus className="h-4 w-4 mr-1" />Add 2nd screenshot
            </Button>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject */}
      <Dialog open={!!rejectRow} onOpenChange={(o) => !o && setRejectRow(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Reject payment?</DialogTitle>
            <DialogDescription className="text-xs">
              {rejectRow?.student_name} — the linked invoice will be set back to unpaid.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason (optional)"
            className="text-xs"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectRow(null)} disabled={busy}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={busy}>
              {busy ? 'Rejecting…' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <Dialog open={!!deleteRow} onOpenChange={(o) => !o && setDeleteRow(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Delete school fee payment?</DialogTitle>
            <DialogDescription className="text-xs">
              {deleteRow?.student_name || 'This row'} —{' '}
              {isSuperadminUser ? 'this cannot be undone.' : 'a superadmin has to approve before it is removed.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            {ctxLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Checking links…
              </div>
            ) : deleteCtx?.invoice_number ? (
              <div className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 p-2 text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div>
                    Linked invoice{' '}
                    <span className="font-mono font-medium">{deleteCtx.invoice_number}</span>
                  </div>
                  <div className="text-[11px]">
                    The invoice ({deleteCtx.invoice_items} line item
                    {deleteCtx.invoice_items === 1 ? '' : 's'}) and {deleteCtx.payments} payment
                    {deleteCtx.payments === 1 ? '' : 's'} created by /hello will also be deleted.
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-muted-foreground">No linked invoice was found for this row.</div>
            )}
          </div>
          {!isSuperadminUser && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium">Reason for deleting</div>
              <Textarea
                rows={2}
                className="text-xs"
                placeholder="e.g. duplicate submission"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeleteRow(null); setDeleteReason(''); }} disabled={busy}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={busy || ctxLoading || (!isSuperadminUser && deleteReason.trim().length < 3)}
            >
              {busy
                ? (isSuperadminUser ? 'Deleting…' : 'Sending…')
                : (isSuperadminUser ? 'Delete' : 'Request deletion')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Match to student */}
      <Dialog open={!!matchRow} onOpenChange={(o) => !o && setMatchRow(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Link payment to a student</DialogTitle>
            <DialogDescription className="text-xs">
              {matchRow?.contact_name || '—'}
              {matchRow?.contact_email ? ` · ${matchRow.contact_email}` : ''}
              {matchRow?.contact_dob ? ` · DOB ${matchRow.contact_dob}` : ''}
            </DialogDescription>
          </DialogHeader>
          {matchesLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-6 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" /> Finding matches…
            </div>
          ) : matches.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No likely student matches found.
            </p>
          ) : (
            <div className="max-h-[50vh] overflow-y-auto divide-y">
              {matches.map((m) => (
                <div key={m.student_id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{m.full_name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {[m.student_number, m.email, m.branch_id, m.current_belt].filter(Boolean).join(' · ')}
                    </div>
                    {m.reason && <div className="text-[10px] text-blue-700">{m.reason}</div>}
                  </div>
                  <Button
                    size="sm"
                    className="h-7 text-xs"
                    disabled={busy}
                    onClick={() => handleMatch(m.student_id)}
                  >
                    Link
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <StudentProfileDialog
        studentId={profileId}
        open={!!profileId}
        onOpenChange={(o) => !o && setProfileId(null)}
      />
    </div>

  );
};

export default SchoolFeesTab;
