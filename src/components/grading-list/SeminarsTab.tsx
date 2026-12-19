/**
 * Seminars tab embedded in /access.
 * Multi-event: filter by seminar event + branch, manage events via settings.
 * Mirrors the Competitions tab pattern.
 */
import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { XCircle, CheckCircle, Trash2, RotateCw, Pencil, Upload, Settings, Undo2 } from 'lucide-react';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import EditSeminarSubmissionDialog from '@/components/grading-list/EditSeminarSubmissionDialog';
import SeminarEventsSettingsDialog from '@/components/grading-list/SeminarEventsSettingsDialog';
import StudentProfileDialog from './StudentProfileDialog';
import StudentNameButton from './StudentNameButton';
import InvoiceNumberButton from './InvoiceNumberButton';
import InvoiceDetailDialog from './InvoiceDetailDialog';
import SubmissionFlagBadges, { useSubmissionFlags } from './SubmissionFlagBadges';
import StatusBadge from './StatusBadge';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { SignedImage } from '@/components/common/SignedMedia';
import {
  getPublicSeminarList,
  getPublicSeminarEvents,
  rejectSeminarSubmission,
  verifySeminarSubmission,
  createSeminarInvoice,
  adminReplaceSeminarSubmissionProof,
  type PublicSeminarListRow,
} from '@/services/seminarPaymentSubmissionService';
import { useAuth } from '@/contexts/AuthContext';
import { tryAutoImport } from '@/utils/submissionAutoImport';



interface Props {
  branchFilter: string;
  /** When set, the branch is fixed and the selector is disabled */
  lockedBranch?: string | undefined;
  canEdit?: boolean | undefined;
  canDelete?: boolean | undefined;
  /** Bump to re-apply drill filters (branch + pending only) */
  drillNonce?: number | undefined;
  drillPendingOnly?: boolean | undefined;
  onRequestDelete?: ((id: string, studentName: string) => void) | undefined;
}

const SeminarsTab: React.FC<Props> = ({ branchFilter, lockedBranch, canEdit, canDelete, drillNonce, drillPendingOnly, onRequestDelete }) => {
  const { data: flags } = useSubmissionFlags('seminar');
  const qc = useQueryClient();
  const { user } = useAuth();
  const verifiedBy = user?.employeeId || user?.email || 'system';
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [localBranchFilter, setLocalBranchFilter] = useState<string>(lockedBranch || 'all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rejectRow, setRejectRow] = useState<PublicSeminarListRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundInvoiceId, setRefundInvoiceId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; title: string; submissionId?: string | undefined; branchId?: string | undefined } | null>(null);
  const [previewRotation, setPreviewRotation] = useState(0);
  const [reuploadBusy, setReuploadBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceView, setInvoiceView] = useState<{ id: string; number?: string | null | undefined } | null>(null);

  // Apply filters coming from the Summary tab drill-through
  useEffect(() => {
    setLocalBranchFilter(lockedBranch || branchFilter || 'all');
    if (drillPendingOnly) {
      setStatusFilter('pending');
      setEventFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchFilter, drillNonce, drillPendingOnly]);

  const { data: events = [] } = useQuery({
    queryKey: ['public-seminar-events'],
    queryFn: getPublicSeminarEvents,
    staleTime: 60 * 1000,
  });

  // NOTE: the RPC filters on branch **id**; we hold branch **names** here, so
  // fetch all branches and filter client-side.
  const { data: allRows = [], isLoading } = useQuery({
    queryKey: ['public-seminar-list', statusFilter, eventFilter],
    queryFn: () => getPublicSeminarList(
      null,
      statusFilter === 'all' ? null : statusFilter,
      eventFilter === 'all' ? null : eventFilter,
    ),
  });

  const branchOptions = React.useMemo(() => {
    const set = new Set<string>();
    (allRows as PublicSeminarListRow[]).forEach((r) => { if (r.branch_name) set.add(r.branch_name); });
    return Array.from(set).sort();
  }, [allRows]);

  const rows = React.useMemo(
    () => (allRows as PublicSeminarListRow[]).filter(
      (r) => localBranchFilter === 'all' || (r.branch_name || '') === localBranchFilter,
    ),
    [allRows, localBranchFilter],
  );


  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['public-seminar-list'] });
    qc.invalidateQueries({ queryKey: ['pending-seminar-submissions'] });
    qc.invalidateQueries({ queryKey: ['pending-seminar-submissions-count'] });
  };

  const handleVerify = async (row: PublicSeminarListRow) => {
    setBusyId(row.submission_id);
    try {
      await verifySeminarSubmission(row.submission_id, verifiedBy);
      toast.success('Marked as verified');
      const auto = await tryAutoImport(() => createSeminarInvoice(row.submission_id, verifiedBy));
      if (auto.imported) toast.success('Imported as invoice');
      else if (auto.error) toast.error(`Verified, but import failed: ${auto.error}`);
      invalidate();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to verify');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectRow) return;
    setBusy(true);
    try {
      await rejectSeminarSubmission(rejectRow.submission_id, rejectReason.trim(), verifiedBy);
      toast.success('Rejected');
      setRejectRow(null);
      setRejectReason('');
      invalidate();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to reject');
    } finally {
      setBusy(false);
    }
  };


  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const Thumb: React.FC<{ url: string | null; title: string; submissionId?: string | undefined; branchId?: string | null | undefined }> = ({ url, title, submissionId, branchId }) => {
    if (!url) return <span className="text-xs text-muted-foreground">—</span>;
    return (
      <button
        type="button"
        onClick={() => { setPreview({ url, title, submissionId, branchId: branchId || undefined }); setPreviewRotation(0); }}
        className="block"
        title="Click to view"
      >
        <SignedImage
          src={url}
          className="h-10 w-10 object-cover rounded border cursor-pointer hover:opacity-80"
          alt={title}
          fallback={<span className="text-xs text-muted-foreground">…</span>}
        />
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold mr-auto">Seminars</h2>
        <Select value={eventFilter} onValueChange={setEventFilter}>
          <SelectTrigger className="w-full sm:w-[200px] h-8 text-xs">
            <SelectValue placeholder="All seminars" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All seminars</SelectItem>
            {events.map((ev) => (
              <SelectItem key={ev.id} value={ev.id}>
                {ev.name}{ev.is_active ? '' : ' (inactive)'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={localBranchFilter} onValueChange={setLocalBranchFilter} disabled={!!lockedBranch}>
          <SelectTrigger className="w-full sm:w-[180px] h-8 text-xs">
            <SelectValue placeholder="All branches" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All branches</SelectItem>
            {branchOptions.map((b) => (
              <SelectItem key={b} value={b}>{b}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
          <SelectTrigger className="w-full sm:w-[160px] h-8 text-xs">
            <SelectValue placeholder="Sale status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending">Pending verification</SelectItem>
            <SelectItem value="paid">Paid &amp; Verified</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        {canEdit && (
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setSettingsOpen(true)}>
            <Settings className="h-3.5 w-3.5 mr-1" /> Events
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="text-sm text-muted-foreground">No seminar bookings yet.</div>
      ) : (
        <div className="access-list-shell overflow-x-auto">
          <Table className="access-list-table">
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 px-2 text-[11px]">Branch</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Student</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Belt</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Seminar</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Package</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Status</TableHead>
                <TableHead className="h-7 px-2 text-[11px] text-right">Amount</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Proof</TableHead>
                <TableHead className="h-7 px-2 text-[11px]">Actions</TableHead>
                {canDelete && <TableHead className="h-7 px-2 text-[11px] w-8" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.submission_id}>
                  <TableCell data-label="Branch" data-field="branch" className="text-xs px-2 py-1">{r.branch_name || '—'}</TableCell>
                  <TableCell data-label="Student" data-field="student" className="text-xs px-2 py-1 font-medium">
                    <StudentNameButton name={r.student_name} studentId={r.matched_student_id} onOpen={setProfileId} />
                    <SubmissionFlagBadges flag={flags?.[r.submission_id]} />
                    {r.matched_invoice_id && (
                      <div className="text-[10px]">
                        <InvoiceNumberButton
                          invoiceId={r.matched_invoice_id}
                          invoiceNumber={r.invoice_number}
                          onOpen={(id, num) => setInvoiceView({ id, number: num })}
                        />
                      </div>
                    )}
                  </TableCell>
                  <TableCell data-label="Belt" data-field="belt" className="text-xs px-2 py-1">{r.current_belt || '—'}</TableCell>
                  <TableCell data-label="Seminar" data-field="details" className="text-xs px-2 py-1 max-w-[200px]">{r.event_name || '—'}</TableCell>
                  <TableCell data-label="Package" data-field="package" className="text-xs px-2 py-1 max-w-[260px]">{r.package_label}</TableCell>
                  <TableCell data-label="Status" data-field="status" className="px-2 py-1">
                    <StatusBadge status={r.invoice_status || r.status || r.paid_status} />
                  </TableCell>
                  <TableCell data-label="Amount" data-field="amount" className="text-xs px-2 py-1 text-right">
                    ${Number(r.amount).toFixed(2)}
                    {Number(r.discount_amount) > 0 && (
                      <div className="text-[10px] text-green-700">
                        -${Number(r.discount_amount).toFixed(2)} disc.
                      </div>
                    )}
                  </TableCell>
                  <TableCell data-label="Proof" data-field="proof" className="px-2 py-1">
                    <Thumb url={r.proof_url} title={`${r.student_name} — Payment Proof`} submissionId={r.submission_id} branchId={r.branch_id} />
                  </TableCell>
                  <TableCell data-label="Actions" data-field="actions" className="px-2 py-1">
                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingId(r.submission_id)}
                          className="text-blue-600 hover:text-blue-800"
                          title="Edit submission"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {r.paid_status === 'pending' && canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleVerify(r)}
                            disabled={busyId === r.submission_id}
                            className="text-green-600 hover:text-green-800 disabled:opacity-50"
                            title="Verify"
                          >
                            <CheckCircle className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectRow(r)}
                            className="text-red-600 hover:text-red-800"
                            title="Reject"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </>
                      )}
                      {r.matched_invoice_id && (
                        <button
                          type="button"
                          onClick={() => setRefundInvoiceId(r.matched_invoice_id)}
                          className="text-orange-600 hover:text-orange-800"
                          title="Refund as credit"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!canEdit && r.paid_status !== 'pending' && !r.matched_invoice_id && (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  </TableCell>

                  {canDelete && (
                    <TableCell data-label="Actions" data-field="actions" className="px-2 py-1">
                      {onRequestDelete && (
                        <button
                          type="button"
                          onClick={() => onRequestDelete(r.submission_id, r.student_name)}
                          className="text-red-600 hover:text-red-800"
                          title="Delete row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}




      <RefundAsCreditDialog
        publicMode
        invoiceId={refundInvoiceId}
        open={!!refundInvoiceId}
        onOpenChange={(o) => { if (!o) setRefundInvoiceId(null); }}
        onRefunded={() => qc.invalidateQueries({ queryKey: ['public-seminar-list'] })}
      />

      {/* Reject dialog */}
      <Dialog open={!!rejectRow} onOpenChange={(o) => { if (!o) { setRejectRow(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reject booking?</DialogTitle>
            <DialogDescription>{rejectRow?.student_name}</DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectRow(null); setRejectReason(''); }}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={busy}>
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proof preview */}
      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { setPreview(null); setPreviewRotation(0); } }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle className="text-sm">{preview?.title}</DialogTitle>
            <div className="flex items-center gap-1">
              {preview?.submissionId && preview.branchId && (
                <>
                  <input
                    id="seminar-proof-reupload-input"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !preview?.submissionId || !preview?.branchId) return;
                      setReuploadBusy(true);
                      try {
                        const newUrl = await adminReplaceSeminarSubmissionProof(
                          preview.submissionId,
                          file,
                          preview.branchId,
                        );
                        toast.success('Payment proof replaced');
                        setPreview((p) => (p ? { ...p, url: newUrl } : p));
                        setPreviewRotation(0);
                        invalidate();
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to reupload payment proof');
                      } finally {
                        setReuploadBusy(false);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={reuploadBusy}
                    onClick={() => document.getElementById('seminar-proof-reupload-input')?.click()}
                    title="Reupload payment proof"
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    {reuploadBusy ? 'Uploading…' : 'Reupload'}
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPreviewRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
              >
                <RotateCw className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          {preview && (
            <div className="flex items-center justify-center overflow-hidden">
              <SignedImage
                src={preview.url}
                className="max-w-full max-h-[80vh] h-auto object-contain rounded transition-transform"
                alt={preview.title}
                style={{ transform: `rotate(${previewRotation}deg)` }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <EditSeminarSubmissionDialog
        submissionId={editingId}
        onClose={() => setEditingId(null)}
        onSaved={invalidate}
      />

      <SeminarEventsSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />

      <StudentProfileDialog
        studentId={profileId}
        open={!!profileId}
        onOpenChange={(o) => !o && setProfileId(null)}
      />
      <InvoiceDetailDialog
        invoiceId={invoiceView?.id ?? null}
        invoiceNumber={invoiceView?.number ?? null}
        open={!!invoiceView}
        onOpenChange={(o) => !o && setInvoiceView(null)}
      />
    </div>
  );
};

export default SeminarsTab;
