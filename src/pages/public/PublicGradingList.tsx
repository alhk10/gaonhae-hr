import { cardsForStudents, downloadStudentCard } from '@/services/progressCardService';
/**
 * Public grading list page (no auth).
 * Mounted at /access.
 *
 * Hidden admin edit mode: discrete lock icon top-right; password unlocks inline
 * delete/update-slot, plus amount + proof columns for submission rows.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { runAccessDailyRefresh } from '@/utils/accessDailyRefresh';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import PublicScorecardInline from '@/components/grading/PublicScorecardInlineRow';
import { DEFAULT_SCORECARD_LABELS } from '@/constants/scorecardLabels';
import GradingScoreSettingsDialog, { BranchScoreSettings as SlotScoreSettings } from '@/components/grading/GradingScoreSettingsDialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Lock, Unlock, Trash2, Pencil, Download, CheckCircle, XCircle, Award, AlertTriangle, RotateCw, Settings, PenLine, FileText, IdCard, Printer, Upload, Undo2, CalendarIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import AttendanceTab from '@/components/attendance/AttendanceTab';
import AccessNoticesTab from '@/components/access/AccessNoticesTab';
import LessonPlanTab from '@/components/lessonPlan/LessonPlanTab';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import StatusBadge, { normalizeStatus } from '@/components/grading-list/StatusBadge';
import { getPublicStudentDirectory } from '@/services/studentDirectoryService';
import { classColorVar, classColorTint } from '@/utils/attendanceWeek';

const shortBeltChange = (from?: string | null, to?: string | null) => {
  if (!from) return to ? `→ ${to}` : '—';
  if (!to) return from;
  const a = from.match(/^(.*?)(\d+)$/); const b = to.match(/^(.*?)(\d+)$/);
  if (a && b && a[1] === b[1]) return `${from} → ${b[2]}`;
  return `${from} → ${to}`;
};
import { generateCompetitionPrintPDF, generateCompetitionPaymentReportPDF } from '@/utils/competitionPrintPDFGenerator';
import CompetitionEventsSettingsDialog from '@/components/grading-list/CompetitionEventsSettingsDialog';
import GradingEventsSettingsDialog from '@/components/grading-list/GradingEventsSettingsDialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import PublicGuardsPurchaseList from './PublicGuardsPurchaseList';
import DeleteRowConfirmDialog from '@/components/grading-list/DeleteRowConfirmDialog';
import AiDocumentTab from '@/components/grading-list/AiDocumentTab';
import SeminarsTab from '@/components/grading-list/SeminarsTab';
import SummaryTab from '@/components/grading-list/SummaryTab';
import SchoolFeesTab from '@/components/grading-list/SchoolFeesTab';
import MembershipTab from '@/components/grading-list/MembershipTab';
import StudentsTab from '@/components/grading-list/StudentsTab';
import StudioRentalTab from '@/components/grading-list/StudioRentalTab';
import ExternalInvoicesTab from '@/components/grading-list/ExternalInvoicesTab';
import FinanceTab from '@/components/grading-list/FinanceTab';
import ReportTab from '@/components/grading-list/ReportTab';
import PasswordManagerTab from '@/components/grading-list/PasswordManagerTab';
import FaqTab from '@/components/grading-list/FaqTab';
import InfoSheetBranchDialog from '@/components/grading-list/InfoSheetBranchDialog';

import EditCompetitionSubmissionDialog from '@/components/grading-list/EditCompetitionSubmissionDialog';
import {
  getPublicCompetitionList,
  adminDeleteCompetitionSubmission,
  getCompetitionSubmissionDeleteContext,
  updateCompetitionPoomsae,
  updateCompetitionSchedule,
  verifyCompetitionSubmission,
  importCompetitionSubmission,
  rejectCompetitionSubmission,
  adminReplaceCompetitionSubmissionFile,
  setCompetitionRegistered,
  type PublicCompetitionListRow,


} from '@/services/competitionPaymentSubmissionService';
import {
  downloadGradingCertificatePDF,
  generateBulkGradingCertificatesPDFAsync,
  type GradingCertificateInput,
} from '@/utils/gradingCertificatePDFGenerator';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import { useIsSuperadminUser } from '@/hooks/useIsSuperadminUser';
import { submitSubmissionDeletionRequest } from '@/services/submissionDeletionRequestService';
import { formatDate, formatDateTime, toISODate } from '@/utils/dateFormat';
import { formatCurrency } from '@/utils/currencyUtils';
import { gradingRowFlags } from '@/utils/gradingRowFlags';
import { SignedImage } from '@/components/common/SignedMedia';
import { resolveStorageUrl } from '@/utils/storageUrl';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { getBranches } from '@/services/settingsService';
import { convertTailwindColorToHex } from '@/utils/colorUtils';
import {
  getPublicGradingList,
  getPublicGradingDates,
  getPublicGradingSlotsByDate,
  staffSlotLabel,
  getPublicBranches,
  adminUpdateGradingSubmissionSlot,
  adminUpdateGradingSubmissionBranch,
  adminUpdateGradingSubmissionDisplayName,
  adminUpdateGradingSubmissionResult,
  adminDeleteGradingSubmission,
  adminDeleteGradingRegistration,
  getGradingRowDeleteContext,
  adminUpdateGradingResult,
  adminUpdateGradingRemark,
  adminUpdateGradingSubmissionRemark,
  getGradingMedicalMoves,
  adminUpdateGradingRegistrationSlot,
  adminUpdateGradingRegistrationBranch,
  adminUpdateGradingRegistrationStudent,
  adminSearchStudentsForGrading,
  adminCreateStudentForGrading,
  adminUpdateGradingRegistrationDisplayName,
  adminUpdateStudentCertificateName,
  verifyGradingSubmission,
  convertDuplicateGradingToCredit,
  importGradingSubmission,
  rejectGradingSubmission,
  adminReplaceGradingSubmissionProof,
  type PublicGradingListRow,
  type PublicGradingSlotByDate,
} from '@/services/gradingPaymentSubmissionService';
import { getNextBeltLevel, BELT_LEVELS_ARRAY } from '@/constants/beltLevels';
import GradingCardUploadDialog from '@/components/grading-list/GradingCardUploadDialog';
import { tryAutoImport } from '@/utils/submissionAutoImport';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import StudentNameButton from '@/components/grading-list/StudentNameButton';
import InvoiceNumberButton from '@/components/grading-list/InvoiceNumberButton';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';
import SubmissionFlagBadges, { useSubmissionFlags } from '@/components/grading-list/SubmissionFlagBadges';

import { REMARK_OPTIONS, remarkOptionsFor, medicalMoveLabel, medicalMoveToast } from '@/utils/gradingRemarks';

const isWithinResultWindow = (gradingDate: string | null | undefined): boolean => {
  if (!gradingDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const g = new Date(gradingDate + 'T00:00:00');
  if (Number.isNaN(g.getTime())) return false;
  const end = new Date(g);
  end.setDate(end.getDate() + 30);
  return today >= g && today <= end;
};


// Passwords and their branches are checked server-side via access_unlock (managed in the Passwords tab).
const LOCKED_BRANCH_KEY = 'guards_list_locked_branch_v1';
const ALLOWED_BRANCHES_KEY = 'guards_list_allowed_branches_v1';
const readAllowedBranches = (): string[] => {
  try {
    const raw = sessionStorage.getItem(ALLOWED_BRANCHES_KEY);
    if (raw) return JSON.parse(raw);
    const one = sessionStorage.getItem(LOCKED_BRANCH_KEY);
    return one ? [one] : [];
  } catch { return []; }
};

const isPdfUrl = (url?: string | null) => /\.pdf(\?|$)/i.test(url || '');


const isMorleyRow = (r: PublicGradingListRow) => (r.branch_name || '').trim().toLowerCase() === 'morley';
const PublicGradingList: React.FC = () => {
  useEffect(() => {
    runAccessDailyRefresh();
    const onVis = () => { if (document.visibilityState === 'visible') runAccessDailyRefresh(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const qc = useQueryClient();
  const { user } = useAuth();
  const verifiedBy = user?.employeeId || user?.email || 'system';
  const [activeTab, setActiveTab] = useState<string>('summary');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [gradingEventsOpen, setGradingEventsOpen] = useState(false);
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [drill, setDrill] = useState<{ intent: 'pending' | 'uncollected'; nonce: number } | null>(null);
  const [studentDrill, setStudentDrill] = useState<{ filter: string; branchId?: string; nonce: number } | null>(null);
  const [refundInvoiceId, setRefundInvoiceId] = useState<string | null>(null);
  const [selectedCerts, setSelectedCerts] = useState<Set<string>>(new Set());
  const [unlockLevel, setUnlockLevel] = useState<'none' | 'standard'>(() => {
    try {
      const lvl = sessionStorage.getItem('guards_list_unlock_level_v1');
      // Old sessions without a saved password must unlock once more via the normal screen.
      if (!sessionStorage.getItem('access_pw_v1')) {
        ['guards_list_unlocked_v1', 'guards_list_unlock_level_v1', 'guards_list_all_branch_v1'].forEach(k => sessionStorage.removeItem(k));
        return 'none';
      }
      if (lvl === 'standard' || lvl === 'full') return 'standard';
    } catch {}
    return 'none';
  });
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [allowedBranchIds, setAllowedBranchIds] = useState<string[]>(() => readAllowedBranches());
  const [lockedBranchId, setLockedBranchId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(LOCKED_BRANCH_KEY) || null;
    } catch {}
    return null;
  });
  // True only when unlocked with the all-branch password (Hp97533488);
  // gates the grading report (Summary PDF) button.
  // View-only attendance password: only the Attendance tab (read-only) + Report.
  const [viewOnly, setViewOnly] = useState<boolean>(() => {
    try { return sessionStorage.getItem('access_view_only_v1') === '1'; } catch { return false; }
  });
  const [isAllBranch, setIsAllBranch] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('guards_list_all_branch_v1') === '1';
    } catch {}
    return false;
  });
  const editMode = unlockLevel !== 'none';
  // Deletions are never immediate from /access: they are sent to the
  // superadmin dashboard for approval (superadmins keep the direct path).
  const canDelete = editMode;
  const { isSuperadmin: isSuperadminUser, email: superadminEmail } = useIsSuperadminUser();
  const { data: gradingFlags } = useSubmissionFlags('grading');
  const [pwInput, setPwInput] = useState('');

  const [slotEditRow, setSlotEditRow] = useState<PublicGradingListRow | null>(null);
  const [slotChoice, setSlotChoice] = useState<string>('');
  type PendingDelete =
    | { kind: 'grading'; source: 'submission' | 'registration'; id: string; studentName: string }
    | { kind: 'competition'; id: string; studentName: string }
    | { kind: 'guards'; id: string; studentName: string }
    | { kind: 'seminar'; id: string; studentName: string };
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxRotation, setLightboxRotation] = useState(0);
  const [lightboxCtx, setLightboxCtx] = useState<{ submissionId: string; branchId: string } | null>(null);
  const [lightboxReuploadBusy, setLightboxReuploadBusy] = useState(false);
  const [editProofBusy, setEditProofBusy] = useState(false);
  const [rejectRow, setRejectRow] = useState<PublicGradingListRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Row edit dialog (registrations + submissions)
  const [editRow, setEditRow] = useState<PublicGradingListRow | null>(null);
  const [editForm, setEditForm] = useState<{
    display_name: string;
    certificate_name: string;
    branch_id: string;
    slot_id: string;
    result: string;
    remark: string;
  }>({ display_name: '', certificate_name: '', branch_id: '', slot_id: '', result: '', remark: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  // Move a registration onto a different student
  const [studentSearch, setStudentSearch] = useState('');
  const [pickedStudent, setPickedStudent] = useState<{ id: string; label: string } | null>(null);
  const [showCreateStudent, setShowCreateStudent] = useState(false);
  const [newStudent, setNewStudent] = useState({ first_name: '', last_name: '', branch_id: '', date_of_birth: '', email: '', current_belt: '' });
  const [creatingStudent, setCreatingStudent] = useState(false);

  const { data: studentResults = [] } = useQuery({
    queryKey: ['grading-list-student-search', studentSearch],
    queryFn: () => adminSearchStudentsForGrading(studentSearch),
    enabled: !!editRow && studentSearch.trim().length >= 2,
  });

  // Mass edit dialog
  const [massEditOpen, setMassEditOpen] = useState(false);
  const [massForm, setMassForm] = useState<{
    changeResult: boolean; result: string;
    changeSlot: boolean; slot_id: string;
    changeBranch: boolean; branch_id: string;
    changeRemark: boolean; remark: string;
  }>({ changeResult: false, result: '', changeSlot: false, slot_id: '', changeBranch: false, branch_id: '', changeRemark: false, remark: '' });
  const [savingMass, setSavingMass] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceView, setInvoiceView] = useState<{ id: string; number?: string | null } | null>(null);


  // All grading dates on record (past + future) — independent of the row query
  // so historical gradings can be selected and loaded on demand.
  const { data: allDates = [] } = useQuery({
    queryKey: ['public-grading-dates'],
    queryFn: getPublicGradingDates,
    staleTime: 5 * 60 * 1000,
  });

  const dateOptions = useMemo(
    () => allDates.map((d) => d.grading_date),
    [allDates],
  );

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['public-grading-list', dateFilter],
    queryFn: () => (
      dateFilter === 'all'
        ? getPublicGradingList({})
        : getPublicGradingList({ from: dateFilter, to: dateFilter })
    ),
    staleTime: 30 * 1000,
  });

  // Shares the list's key prefix, so every list refresh also refreshes these labels.
  const { data: medicalMoves = [] } = useQuery({
    queryKey: ['public-grading-list', 'medical-moves'],
    queryFn: getGradingMedicalMoves,
    staleTime: 30 * 1000,
  });
  const medicalMoveFor = (r: PublicGradingListRow) => medicalMoves.find((m) => (
    r.registration_id ? m.registration_id === r.registration_id : !!r.submission_id && m.submission_id === r.submission_id
  ));

  const { data: studentDir = [] } = useQuery({
    queryKey: ['public-student-directory', 'grading-tab'],
    queryFn: () => getPublicStudentDirectory({}),
    staleTime: 60 * 1000,
  });
  const studentDirMap = useMemo(() => new Map(studentDir.map((d) => [d.id, d])), [studentDir]);
  const canOverrideResults = isAllBranch || isSuperadminUser;
  const resultEditableFor = (d: string | null | undefined) => canOverrideResults || isWithinResultWindow(d);
  const gradingSlotIds = useMemo(() => [...new Set((rows as any[]).map((r) => r.slot_id).filter(Boolean))].sort(), [rows]);
  const [scoreSettingsOpen, setScoreSettingsOpen] = useState(false);
  const { data: slotScoreSettings = {} } = useQuery({
    queryKey: ['grading-branch-score-settings'],
    queryFn: async () => {
      const { data, error } = await (supabase.from as any)('grading_branch_score_settings')
        .select('branch_id, extra_fields, hide_body_metrics, print_scorecard');
      if (error) throw error;
      const m: Record<string, SlotScoreSettings> = {};
      for (const r of data || []) m[r.branch_id] = { extra_fields: r.extra_fields || [], hide_body_metrics: !!r.hide_body_metrics, print_scorecard: r.print_scorecard !== false };
      return m;
    },
  });
  const { data: termStatusRows = [] } = useQuery({
    queryKey: ['grading-term-status', gradingSlotIds],
    enabled: gradingSlotIds.length > 0,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_grading_term_status', { p_slot_ids: gradingSlotIds });
      if (error) throw error;
      return (data || []) as { slot_id: string; student_id: string; term_label: string | null; term_status: string | null; term_balance: number | null; ready: boolean }[];
    },
    staleTime: 30 * 1000,
  });
  const gradingStudentIds = useMemo(() => [...new Set((rows as any[]).map((r) => r.student_id).filter(Boolean))].sort() as string[], [rows]);
  const { data: gradingCards } = useQuery({ queryKey: ['progress-cards-students', gradingStudentIds], queryFn: () => cardsForStudents(gradingStudentIds), enabled: gradingStudentIds.length > 0, retry: false });
  const cardOf = (studentId?: string | null, termLabel?: string | null) => {
    const list = (gradingCards?.cards || []).filter((c) => c.student_id === studentId);
    return list.find((c) => termLabel && c.term_label && termLabel.includes(c.term_label)) || list[0];
  };
  const termStatusMap = useMemo(() => new Map(termStatusRows.map((t) => [`${t.slot_id}:${t.student_id}`, t])), [termStatusRows]);

  // Default to the nearest upcoming grading date (else the most recent past one)
  useEffect(() => {
    if (dateFilter !== 'all' || dateOptions.length === 0) return;
    const today = toISODate(new Date());
    const upcoming = [...dateOptions].filter((d) => d >= today).sort();
    setDateFilter(upcoming[0] || dateOptions[0]);
  }, [dateOptions, dateFilter]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) set.add(r.branch_name || '—');
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    let res = dateFilter === 'all' ? rows : rows.filter((r) => r.grading_date === dateFilter);
    if (branchFilter !== 'all') res = res.filter((r) => (r.branch_name || '—') === branchFilter);
    return res;
  }, [rows, dateFilter, branchFilter]);

  /** Pending submissions that duplicate an existing paid entry for the same student + slot. */
  const duplicateOf = useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of rows) {
      if (r.source !== 'submission' || r.paid_status !== 'pending verification' || !r.submission_id || !r.student_id || !r.slot_id) continue;
      const other = rows.find((o) => o !== r && o.student_id === r.student_id && o.slot_id === r.slot_id
        && (o.source !== 'submission' || o.paid_status !== 'pending verification'));
      if (other) m[r.submission_id] = other.invoice_number || 'existing entry';
    }
    return m;
  }, [rows]);

  const handleDuplicateToCredit = async (row: PublicGradingListRow) => {
    if (!row.submission_id) return;
    if (!window.confirm(`Turn this duplicate payment of $${Number(row.amount || 0).toFixed(2)} into student credit for ${row.student_name}? The duplicate will be marked rejected.`)) return;
    setBusyId(row.submission_id);
    try {
      const amt = await convertDuplicateGradingToCredit(row.submission_id, verifiedBy);
      toast.success(`$${amt.toFixed(2)} added as student credit`);
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['pending-grading-submission-meta'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to convert to credit');
    } finally {
      setBusyId(null);
    }
  };

  const groups = useMemo(() => {
    const map = new Map<string, { header: PublicGradingListRow; items: PublicGradingListRow[] }>();
    for (const r of filteredRows) {
      const key = `${r.grading_date || 'unscheduled'}|${r.start_time || ''}|${r.slot_id || ''}`;
      if (!map.has(key)) map.set(key, { header: r, items: [] });
      map.get(key)!.items.push(r);
    }
    for (const g of map.values()) {
      g.items.sort((a, b) => {
        const ra = a.remark ? 1 : 0;
        const rb = b.remark ? 1 : 0;
        if (ra !== rb) return ra - rb;
        const ba = (a.branch_name || '').localeCompare(b.branch_name || '');
        if (ba !== 0) return ba;
        return (a.student_name || '').localeCompare(b.student_name || '');
      });
    }
    return Array.from(map.values()).sort((a, b) => {
      const da = a.header.grading_date || '9999-12-31';
      const db = b.header.grading_date || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      const ta = a.header.start_time || '99:99:99';
      const tb = b.header.start_time || '99:99:99';
      return ta.localeCompare(tb);
    });
  }, [filteredRows]);

  // Date chosen in the edit dialogs (lets staff move an entry to another day)
  const [editDate, setEditDate] = React.useState<string>('');
  React.useEffect(() => { setEditDate(slotEditRow?.grading_date || ''); }, [slotEditRow, slotEditRow?.grading_date]);
  React.useEffect(() => { setEditDate(editRow?.grading_date || ''); }, [editRow, editRow?.grading_date]);

  // Slots for the slot-only edit dialog (legacy submission Pencil)
  const { data: editableSlots = [] } = useQuery({
    queryKey: ['public-grading-slots-by-date', editDate],
    queryFn: () => getPublicGradingSlotsByDate(editDate),
    enabled: !!slotEditRow && !!editDate,
  });

  // Slots for the row edit dialog (by the chosen date)
  const { data: editRowSlots = [] } = useQuery({
    queryKey: ['public-grading-slots-by-date', editDate],
    queryFn: () => getPublicGradingSlotsByDate(editDate),
    enabled: !!editRow && !!editDate,
  });

  const toYmd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const renderEditDatePicker = (onChange: () => void) => (
    <div>
      <label className="text-xs text-muted-foreground">Grading date</label>
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="w-full justify-start font-normal">
            <CalendarIcon className="h-4 w-4 mr-2" />
            {editDate ? formatDate(editDate) : 'Pick a date'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={editDate ? new Date(`${editDate}T00:00:00`) : undefined}
            onSelect={(d) => { if (d) { setEditDate(toYmd(d)); onChange(); } }}
            initialFocus
            className="p-3 pointer-events-auto"
          />
        </PopoverContent>
      </Popover>
    </div>
  );

  // Branches for the row edit + mass edit dialogs
  const { data: publicBranches = [] } = useQuery({
    queryKey: ['public-branches'],
    queryFn: getPublicBranches,
    enabled: editMode,
    staleTime: 5 * 60 * 1000,
  });

  const lockedBranchName = React.useMemo(() => {
    if (!lockedBranchId) return null;
    const match = (publicBranches as any[]).find((b) => b.id === lockedBranchId);
    return match?.name || null;
  }, [lockedBranchId, publicBranches]);

  // While a branch password is in use the branch filter can never widen.
  useEffect(() => {
    if (lockedBranchName && branchFilter !== lockedBranchName) {
      setBranchFilter(lockedBranchName);
    }
  }, [lockedBranchName, branchFilter]);

  // Common selected date across mass-edit selection (if all share one date)
  // Declared below after selectedRows; see massSlotsQuery.

  const handleUnlock = async () => {
    const { data: scope, error: scopeErr } = await (supabase.rpc as any)('access_unlock', { p_password: pwInput });
    if (scopeErr || !scope) { toast.error('Incorrect password'); return; }
    const branchIds: string[] = scope.branch_ids || [];
    const branchId = branchIds[0];
    const vo = !!scope.view_only;
    setViewOnly(vo);
    try { if (vo) sessionStorage.setItem('access_view_only_v1', '1'); else sessionStorage.removeItem('access_view_only_v1'); } catch {}
    if (vo) setActiveTab('attendance');
    if (scope.is_all) {
      setUnlockLevel('standard');
      setLockedBranchId(null);
      setAllowedBranchIds([]);
      setIsAllBranch(true);
      setPwInput('');
      try {
        sessionStorage.setItem('guards_list_unlocked_v1', '1');
        sessionStorage.setItem('guards_list_unlock_level_v1', 'standard');
        sessionStorage.setItem('guards_list_all_branch_v1', '1');
        sessionStorage.removeItem(LOCKED_BRANCH_KEY);
        sessionStorage.removeItem(ALLOWED_BRANCHES_KEY);
        sessionStorage.setItem('access_pw_v1', pwInput);
      } catch {}
      toast.success('Edit mode enabled');
    } else if (branchId) {
      setUnlockLevel('standard');
      setLockedBranchId(branchId);
      setAllowedBranchIds(branchIds);
      setIsAllBranch(false);
      setPwInput('');
      try {
        sessionStorage.setItem('guards_list_unlocked_v1', '1');
        sessionStorage.setItem('guards_list_unlock_level_v1', 'standard');
        sessionStorage.removeItem('guards_list_all_branch_v1');
        sessionStorage.setItem(LOCKED_BRANCH_KEY, branchId);
        sessionStorage.setItem(ALLOWED_BRANCHES_KEY, JSON.stringify(branchIds));
        sessionStorage.setItem('access_pw_v1', pwInput);
      } catch {}
      toast.success('Edit mode enabled for your branch');
    } else {
      toast.error('Incorrect password');
    }
  };

  const handleLock = () => {
    void qc.cancelQueries({ queryKey: ['access-sales-report'] });
    qc.removeQueries({ queryKey: ['access-sales-report'] });
    setUnlockLevel('none');
    setLockedBranchId(null);
    setAllowedBranchIds([]);
    setIsAllBranch(false);
    setViewOnly(false);
    setBranchFilter('all');
    try {
      sessionStorage.removeItem('access_view_only_v1');
      sessionStorage.removeItem('guards_list_unlocked_v1');
      sessionStorage.removeItem('guards_list_unlock_level_v1');
      sessionStorage.removeItem('guards_list_all_branch_v1');
      sessionStorage.removeItem(LOCKED_BRANCH_KEY);
      sessionStorage.removeItem(ALLOWED_BRANCHES_KEY);
      sessionStorage.removeItem('access_pw_v1');
    } catch {}
  };


  const handleSlotSave = async () => {
    if (!slotEditRow?.submission_id || !slotChoice) return;
    try {
      await adminUpdateGradingSubmissionSlot(slotEditRow.submission_id, slotChoice);
      toast.success('Slot updated');
      setSlotEditRow(null);
      setSlotChoice('');
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to update slot');
    }
  };

  const handlePendingDelete = async (reason: string) => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (!isSuperadminUser) {
        const source =
          pendingDelete.kind === 'grading'
            ? (pendingDelete.source === 'submission' ? 'grading' : 'grading_registration')
            : pendingDelete.kind;
        await submitSubmissionDeletionRequest({
          source: source as any,
          recordId: pendingDelete.id,
          studentName: pendingDelete.studentName,
          reason,
          requestedBy: superadminEmail,
        });
        toast.success('Delete request sent for superadmin approval');
        setPendingDelete(null);
        qc.invalidateQueries({ queryKey: ['submission-flags'] });
        return;
      }
      if (pendingDelete.kind === 'grading') {
        if (pendingDelete.source === 'submission') {
          await adminDeleteGradingSubmission(pendingDelete.id);
        } else {
          await adminDeleteGradingRegistration(pendingDelete.id);
        }
        toast.success('Row deleted');
        qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      } else if (pendingDelete.kind === 'competition') {
        await adminDeleteCompetitionSubmission(pendingDelete.id);
        toast.success('Competition entry deleted');
        qc.invalidateQueries({ queryKey: ['public-competition-list'] });
      } else if (pendingDelete.kind === 'guards') {
        const { adminDeleteGuardsPurchase } = await import('@/services/guardsPurchaseService');
        await adminDeleteGuardsPurchase(pendingDelete.id);
        toast.success('Guards purchase deleted');
        qc.invalidateQueries({ queryKey: ['guards-purchases'] });
      } else if (pendingDelete.kind === 'seminar') {
        const { adminDeleteSeminarSubmission } = await import('@/services/seminarPaymentSubmissionService');
        await adminDeleteSeminarSubmission(pendingDelete.id);
        toast.success('Seminar booking deleted');
        qc.invalidateQueries({ queryKey: ['public-seminar-list'] });
      }
      setPendingDelete(null);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  // Auto-lock after 15 minutes of inactivity when unlocked
  useEffect(() => {
    if (unlockLevel === 'none') return;
    const TIMEOUT_MS = 15 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        handleLock();
        toast.info('Auto-locked after 15 minutes of inactivity');
      }, TIMEOUT_MS);
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'touchstart', 'click', 'scroll'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [unlockLevel]);

  const handleVerify = async (row: PublicGradingListRow) => {
    if (!row.submission_id) return;
    const dup = duplicateOf[row.submission_id];
    if (dup && !window.confirm(`${row.student_name} has already paid for this grading (${dup}). Verify this second payment anyway?`)) return;
    setBusyId(row.submission_id);
    try {
      await verifyGradingSubmission(row.submission_id, verifiedBy);
      toast.success('Marked as verified');
      // Matched already? Turn it into an invoice straight away.
      const auto = await tryAutoImport(() => importGradingSubmission(row.submission_id!, verifiedBy));
      if (auto.imported) toast.success('Imported as invoice');
      else if (auto.error) toast.error(`Verified, but import failed: ${auto.error}`);
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['pending-grading-submissions'] });
      qc.invalidateQueries({ queryKey: ['pending-grading-submissions-count'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to verify');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectRow?.submission_id) return;
    setBusyId(rejectRow.submission_id);
    try {
      await rejectGradingSubmission(rejectRow.submission_id, rejectReason.trim() || 'Rejected', verifiedBy);
      toast.success('Submission rejected');
      setRejectRow(null);
      setRejectReason('');
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['pending-grading-submissions'] });
      qc.invalidateQueries({ queryKey: ['pending-grading-submissions-count'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to reject');
    } finally {
      setBusyId(null);
    }
  };

  const handleResultChange = async (r: PublicGradingListRow, next: string) => {
    const value = next === '__clear__' ? null : next;
    try {
      if (r.source === 'registration' && r.registration_id) {
        await adminUpdateGradingResult(r.registration_id, value);
      } else if (r.source === 'submission' && r.submission_id) {
        await adminUpdateGradingSubmissionResult(r.submission_id, value);
      } else {
        return;
      }
      toast.success('Result updated');
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to update result');
    }
  };

  const doubleTestingDestination = async (r: PublicGradingListRow) => {
    const rows = await getPublicGradingList({});
    const moved = rows.find((row) => r.registration_id
      ? row.registration_id === r.registration_id
      : row.submission_id === r.submission_id);
    return moved?.grading_date
      ? `Double Testing slot – ${formatDate(moved.grading_date)} · ${moved.slot_title || 'Double promotion'}${moved.branch_name ? ` · ${moved.branch_name}` : ''}`
      : 'Double Testing saved – refresh the list to see the destination';
  };

  const handleRemarkChange = async (r: PublicGradingListRow, next: string) => {
    const value = next === '__clear__' ? null : next;
    try {
      if (r.source === 'registration' && r.registration_id) {
        await adminUpdateGradingRemark(r.registration_id, value);
      } else if (r.source === 'submission' && r.submission_id) {
        await adminUpdateGradingSubmissionRemark(r.submission_id, value);
      } else {
        return;
      }
      if (value === 'Medical Certificate') {
        const moves = await getGradingMedicalMoves().catch(() => []);
        toast.success(medicalMoveToast(moves.find((m) => (r.registration_id ? m.registration_id === r.registration_id : m.submission_id === r.submission_id))));
      } else {
        toast.success(value === 'Double Testing'
          ? await doubleTestingDestination(r)
          : r.remark === 'Double Testing' || medicalMoveFor(r)?.to_date ? 'Returned to original slot' : 'Remark updated');
      }
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['admin-grading-slots'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to update remark');
    }
  };

  const openRowEdit = (r: PublicGradingListRow) => {
    setEditRow(r);
    setStudentSearch('');
    setPickedStudent(null);
    setShowCreateStudent(false);
    setNewStudent({
      first_name: (r.first_name || r.student_name || '').toUpperCase(),
      last_name: (r.last_name || '').toUpperCase(),
      branch_id: r.branch_id || '',
      date_of_birth: '',
      email: '',
      current_belt: r.current_belt || '',
    });
    setEditForm({
      display_name: r.student_name || '',
      certificate_name: r.certificate_name || '',
      branch_id: r.branch_id || '',
      slot_id: r.slot_id || '',
      result: r.result || '',
      remark: r.remark || '',
    });
  };

  /** Accepts DD/MM/YYYY (preferred) or YYYY-MM-DD and returns an ISO date. */
  const parseDobInput = (value: string): string | null => {
    const v = value.trim();
    if (!v) return null;
    const dmy = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    return null;
  };

  const handleCreateStudentForRow = async () => {
    if (!newStudent.first_name.trim() || !newStudent.branch_id) {
      toast.error('Name and branch are required');
      return;
    }
    setCreatingStudent(true);
    try {
      const id = await adminCreateStudentForGrading({
        first_name: newStudent.first_name,
        last_name: newStudent.last_name,
        branch_id: newStudent.branch_id,
        date_of_birth: parseDobInput(newStudent.date_of_birth),
        email: newStudent.email || null,
        current_belt: newStudent.current_belt || null,
      });
      const label = `${newStudent.first_name} ${newStudent.last_name}`.trim().toUpperCase();
      setPickedStudent({ id, label });
      setShowCreateStudent(false);
      toast.success('Student ready — save to move this entry');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to create student');
    } finally {
      setCreatingStudent(false);
    }
  };

  const handleRowEditSave = async () => {
    if (!editRow) return;
    setSavingEdit(true);
    try {
      const ops: (() => Promise<unknown>)[] = [];
      const notes: string[] = [];
      const currentName = editRow.student_name || '';
      const currentResult = editRow.result || '';
      const currentRemark = editRow.remark || '';
      const resultEditable = resultEditableFor(editRow.grading_date);

      if (editRow.source === 'registration' && editRow.registration_id) {
        if (pickedStudent && pickedStudent.id !== editRow.student_id) {
          await adminUpdateGradingRegistrationStudent(editRow.registration_id, pickedStudent.id);
          notes.push(`Moved to ${pickedStudent.label}`);
        }
        if (currentName !== editForm.display_name) {
          ops.push(() => adminUpdateGradingRegistrationDisplayName(editRow.registration_id, editForm.display_name));
        }
        if (editForm.branch_id && editForm.branch_id !== editRow.branch_id) {
          const moved = await adminUpdateGradingRegistrationBranch(editRow.registration_id, editForm.branch_id);
          notes.push(moved ? 'Branch saved and slot moved' : 'Branch saved — no slot at that branch on this date, slot kept');
        }
        if (editForm.slot_id && editForm.slot_id !== editRow.slot_id) {
          ops.push(() => adminUpdateGradingRegistrationSlot(editRow.registration_id, editForm.slot_id));
        }
        if (resultEditable && editForm.result !== currentResult) {
          ops.push(() => adminUpdateGradingResult(editRow.registration_id, editForm.result || null));
        }
        if (editForm.remark !== currentRemark) {
          ops.push(() => adminUpdateGradingRemark(editRow.registration_id, editForm.remark || null));
        }
      } else if (editRow.source === 'submission' && editRow.submission_id) {
        if (currentName !== editForm.display_name) {
          ops.push(() => adminUpdateGradingSubmissionDisplayName(editRow.submission_id, editForm.display_name));
        }
        if (editForm.branch_id && editForm.branch_id !== editRow.branch_id) {
          ops.push(() => adminUpdateGradingSubmissionBranch(editRow.submission_id, editForm.branch_id));
        }
        if (editForm.slot_id && editForm.slot_id !== editRow.slot_id) {
          ops.push(() => adminUpdateGradingSubmissionSlot(editRow.submission_id, editForm.slot_id));
        }
        if (resultEditable && editForm.result !== currentResult) {
          ops.push(() => adminUpdateGradingSubmissionResult(editRow.submission_id, editForm.result || null));
        }
        if (editForm.remark !== currentRemark) {
          ops.push(() => adminUpdateGradingSubmissionRemark(editRow.submission_id, editForm.remark || null));
        }
      }

      if (editRow.student_id && (editRow.certificate_name || '') !== editForm.certificate_name) {
        ops.push(() => adminUpdateStudentCertificateName(editRow.student_id, editForm.certificate_name));
      }

      if (ops.length === 0 && notes.length === 0) {
        toast.info('Nothing to update');
      } else {
        if (ops.length) for (const op of ops) await op();
        if (editForm.remark === 'Double Testing' && editForm.remark !== currentRemark) notes.push(await doubleTestingDestination(editRow));
        toast.success(notes.length ? notes.join(' · ') : 'Updated');
        qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      }
      setEditRow(null);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to update');
    } finally {
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['admin-grading-slots'] });
      setSavingEdit(false);
    }
  };

  const openMassEdit = () => {
    setMassForm({ changeResult: false, result: '', changeSlot: false, slot_id: '', changeBranch: false, branch_id: '', changeRemark: false, remark: '' });
    setMassEditOpen(true);
  };

  const handleMassEditApply = async () => {
    setSavingMass(true);
    let updated = 0; let skipped = 0;
    const failures: string[] = [];
    const destinations: string[] = [];
    try {
      for (const r of selectedRows) {
        const ops: (() => Promise<unknown>)[] = [];
        if (massForm.changeResult) {
          const resultEditable = resultEditableFor(r.grading_date);
          if (resultEditable) {
            if (r.source === 'registration' && r.registration_id) {
              ops.push(() => adminUpdateGradingResult(r.registration_id, massForm.result || null));
            } else if (r.source === 'submission' && r.submission_id) {
              ops.push(() => adminUpdateGradingSubmissionResult(r.submission_id, massForm.result || null));
            }
          }
        }
        if (massForm.changeBranch && massForm.branch_id) {
          if (r.source === 'registration' && r.registration_id) {
            ops.push(() => adminUpdateGradingRegistrationBranch(r.registration_id, massForm.branch_id));
          } else if (r.source === 'submission' && r.submission_id) {
            ops.push(() => adminUpdateGradingSubmissionBranch(r.submission_id, massForm.branch_id));
          }
        }
        if (massForm.changeSlot && massForm.slot_id) {
          if (r.source === 'registration' && r.registration_id) {
            ops.push(() => adminUpdateGradingRegistrationSlot(r.registration_id, massForm.slot_id));
          } else if (r.source === 'submission' && r.submission_id) {
            ops.push(() => adminUpdateGradingSubmissionSlot(r.submission_id, massForm.slot_id));
          }
        }
        if (massForm.changeRemark) {
          if (r.source === 'registration' && r.registration_id) {
            ops.push(() => adminUpdateGradingRemark(r.registration_id, massForm.remark || null));
          } else if (r.source === 'submission' && r.submission_id) {
            ops.push(() => adminUpdateGradingSubmissionRemark(r.submission_id, massForm.remark || null));
          }
        }
        if (ops.length === 0) { skipped++; continue; }
        try {
          for (const op of ops) await op();
          updated++;
          if (massForm.changeRemark && massForm.remark === 'Double Testing') destinations.push(`${r.student_name}: ${await doubleTestingDestination(r)}`);
        } catch (e: any) {
          skipped++;
          failures.push(`${r.student_name}: ${e?.message || 'Failed to update'}`);
        }
      }
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      toast.success(`Updated ${updated}${skipped ? ` · Skipped ${skipped}` : ''}`);
      if (destinations.length) toast.info(destinations.join('\n'), { duration: 15000 });
      if (failures.length) toast.error(failures.join('\n'), { duration: 20000 });
      setMassEditOpen(false);
    } finally {
      qc.invalidateQueries({ queryKey: ['public-grading-list'] });
      qc.invalidateQueries({ queryKey: ['admin-grading-slots'] });
      setSavingMass(false);
    }
  };



  const openLightbox = async (
    storedUrl: string,
    ctx?: { submissionId: string; branchId: string },
  ) => {
    const resolved = await resolveStorageUrl(storedUrl);
    setLightboxUrl(resolved || storedUrl);
    setLightboxCtx(ctx || null);
  };

  const loadLogoDataUrl = (): Promise<{ dataUrl: string; w: number; h: number } | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0);
          resolve({ dataUrl: c.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = '/lovable-uploads/gaonhae-logo-transparent.png';
    });

  // Fixed per-branch color mapping
  const BRANCH_COLOR_MAP: Record<string, { fill: [number, number, number]; text: [number, number, number] }> = {
    balmoral:     { fill: [219, 234, 254], text: [30, 64, 175] },   // blue
    kembangan:    { fill: [220, 252, 231], text: [22, 101, 52] },   // green
    'jurong west':{ fill: [254, 249, 195], text: [133, 77, 14] },   // yellow
    yishun:       { fill: [233, 213, 255], text: [107, 33, 168] },  // purple
    'bukit merah':{ fill: [255, 237, 213], text: [154, 52, 18] },   // orange
    morley:       { fill: [204, 251, 241], text: [17, 94, 89] },    // teal
  };
  const BRANCH_DEFAULT_COLOR: { fill: [number, number, number]; text: [number, number, number] } = {
    fill: [241, 245, 249], text: [51, 65, 85],                      // grey
  };
  const branchColor = (name: string) => {
    const k = (name || '').trim().toLowerCase();
    return BRANCH_COLOR_MAP[k] || BRANCH_DEFAULT_COLOR;
  };
  const statusColor = (s: string): { fill: [number, number, number]; text: [number, number, number] } => {
    const k = (s || '').toLowerCase();
    if (k === 'paid') return { fill: [220, 252, 231], text: [22, 101, 52] };
    if (k === 'verified') return { fill: [219, 234, 254], text: [30, 64, 175] };
    if (k.includes('pending')) return { fill: [254, 243, 199], text: [146, 64, 14] };
    if (k === 'rejected') return { fill: [254, 226, 226], text: [153, 27, 27] };
    return { fill: [241, 245, 249], text: [51, 65, 85] };
  };

  const handleDownloadPdf = async () => {
    if (groups.length === 0) return;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;
    const gutter = 6;
    const colW = (pageW - margin * 2 - gutter) / 2;
    const colX = [margin, margin + colW + gutter];

    // Title
    const titleText = `GRADING LIST FOR ${dateFilter === 'all' ? 'ALL DATES' : formatDate(dateFilter)}`;
    const titleY = margin + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(titleText, pageW / 2, titleY, { align: 'center' });

    // Logo top-right, baseline-aligned with title
    const logo = await loadLogoDataUrl();
    if (logo) {
      const logoW = 22;
      const logoH = (logo.h / logo.w) * logoW;
      const logoX = pageW - margin - logoW;
      const logoY = titleY - logoH + 1; // baseline align with title
      try { doc.addImage(logo.dataUrl, 'PNG', logoX, logoY, logoW, logoH); } catch { /* noop */ }
    }

    const contentTop = margin + 14;
    const contentBottom = pageH - margin - 8;

    // Pre-measure each group's rendered height (matches actual render below)
    // Column widths (mm) shared by measurement and render so wrapping matches
    const cw = { n: 6, branch: 19, belt: 18, status: 14 };
    const studentW = colW - cw.n - cw.branch - cw.belt - cw.status;
    const pdfBelt = (r: any) => r.current_belt || '-';
    const lineH = 7 * 0.3528 * 1.15; // 7pt font
    const rowH = (r: any) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
      const lines = Math.max(
        doc.splitTextToSize(r.branch_name || '-', cw.branch - 2).length,
        doc.splitTextToSize(r.student_name || '', studentW - 2).length,
        doc.splitTextToSize(pdfBelt(r), cw.belt - 2).length,
      );
      return lines * lineH + 2.4;
    };
    const headH = 6;
    const groupTitle = (g: typeof groups[number]) => {
      const sub = [
        g.header.grading_date ? formatDate(g.header.grading_date) : 'Unscheduled',
        g.header.start_time
          ? `${g.header.start_time.slice(0, 5)}${g.header.end_time ? `–${g.header.end_time.slice(0, 5)}` : ''}`
          : null,
      ].filter(Boolean).join(' · ');
      return g.header.slot_title || sub || 'Grading';
    };
    const titleHeight = (t: string) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
      return doc.splitTextToSize(t, colW).length * 4;
    };

    const renderGroupAt = (title: string, items: any[], startNo: number, x: number, y: number): number => {
      const body = items.map((r, i) => [
        String(startNo + i + 1),
        r.branch_name || '-',
        r.student_name,
        pdfBelt(r),
        r.paid_status,
      ]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0);
      const titleLines = doc.splitTextToSize(title, colW);
      doc.text(titleLines, x, y + 3.5);
      y += titleLines.length * 4;

      autoTable(doc, {
        startY: y + 1,
        margin: { left: x, right: pageW - x - colW },
        tableWidth: colW,
        head: [['#', 'Branch', 'Student', 'Belt', 'Status']],
        body,
        styles: { fontSize: 7, cellPadding: { top: 1.2, bottom: 1.2, left: 1, right: 1 }, overflow: 'linebreak', halign: 'left', valign: 'middle', lineColor: [225, 225, 225], lineWidth: 0.1 },
        headStyles: { fillColor: [240, 240, 240], textColor: 30, fontStyle: 'bold', halign: 'center', valign: 'middle' },
        alternateRowStyles: { fillColor: [250, 250, 250] },
        columnStyles: {
          0: { cellWidth: cw.n, halign: 'center' },
          1: { cellWidth: cw.branch },
          2: { cellWidth: studentW },
          3: { cellWidth: cw.belt },
          4: { cellWidth: cw.status, halign: 'center' },
        },
        didParseCell: (data) => {
          if (data.section !== 'body') return;
          if (data.column.index === 1) {
            const c = branchColor(String(data.cell.raw ?? ''));
            data.cell.styles.fillColor = c.fill;
            data.cell.styles.textColor = c.text;
            data.cell.styles.fontStyle = 'bold';
          } else if (data.column.index === 4) {
            const c = statusColor(String(data.cell.raw ?? ''));
            data.cell.styles.fillColor = c.fill;
            data.cell.styles.textColor = c.text;
            data.cell.styles.fontStyle = 'bold';
          }
        },
      });
      // @ts-ignore lastAutoTable is attached by plugin
      return (doc as any).lastAutoTable.finalY + 4;
    };

    const newPage = () => {
      doc.addPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(0);
      doc.text(titleText, pageW / 2, titleY, { align: 'center' });
      if (logo) {
        const logoW = 22;
        const logoH = (logo.h / logo.w) * logoW;
        try { doc.addImage(logo.dataUrl, 'PNG', pageW - margin - logoW, titleY - logoH + 1, logoW, logoH); } catch { /* noop */ }
      }
    };

    // Continuous flow: left column, right column, next page. Split groups across columns.
    const MIN_ROWS = 4;
    let col = 0;
    let y = contentTop;
    const nextColumn = () => {
      if (col === 0) { col = 1; } else { newPage(); col = 0; }
      y = contentTop;
    };
    groups.forEach((g) => {
      const base = groupTitle(g);
      const rank = (b: any) => { const k = BELT_LEVELS_ARRAY.indexOf(String(b || '')); return k < 0 ? 999 : k; };
      const rows = [...(g.items as any[])].sort((a, b) =>
        rank(a.current_belt) - rank(b.current_belt)
        || String(a.branch_name || '').localeCompare(String(b.branch_name || ''))
        || String(a.student_name || '').localeCompare(String(b.student_name || '')));
      let i = 0;
      let first = true;
      while (i < rows.length) {
        const title = first ? base : `${base} (cont)`;
        const overhead = 3.5 + titleHeight(title) + 1 + headH;
        const avail = contentBottom - y - overhead - 1.5;
        const minNeed = rows.slice(i, i + Math.min(MIN_ROWS, rows.length - i)).reduce((a, r) => a + rowH(r), 0);
        if (avail < minNeed && y > contentTop) { nextColumn(); continue; }
        let used = 0; let n = 0;
        while (i + n < rows.length && used + rowH(rows[i + n]) <= avail) { used += rowH(rows[i + n]); n++; }
        if (n === 0) n = 1;
        y = renderGroupAt(title, rows.slice(i, i + n), i, colX[col], y);
        i += n;
        first = false;
        if (i < rows.length) nextColumn();
      }
    });


    // Footers
    const totalPages = doc.getNumberOfPages();
    const generatedAt = `Generated ${formatDateTime(new Date())}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120);
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      const footerY = pageH - 6;
      doc.text(`Page ${p} of ${totalPages}`, pageW / 2, footerY, { align: 'center' });
      doc.text(generatedAt, pageW - margin, footerY, { align: 'right' });
    }
    doc.setTextColor(0);

    const fname = `grading-list-${dateFilter === 'all' ? 'all' : dateFilter}.pdf`;
    try {
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      a.rel = 'noopener';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (e) {
      try { doc.save(fname); } catch { /* noop */ }
      toast.error('Could not download PDF in this view');
    }
  };

  const handleDownloadSummaryPdf = async () => {
    if (groups.length === 0) return;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;

    const titleText = `GRADING SUMMARY FOR ${dateFilter === 'all' ? 'ALL DATES' : formatDate(dateFilter)}`;
    const titleY = margin + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(titleText, pageW / 2, titleY, { align: 'center' });

    const logo = await loadLogoDataUrl();
    if (logo) {
      const logoW = 22;
      const logoH = (logo.h / logo.w) * logoW;
      const logoX = pageW - margin - logoW;
      const logoY = titleY - logoH + 1;
      try { doc.addImage(logo.dataUrl, 'PNG', logoX, logoY, logoW, logoH); } catch { /* noop */ }
    }

    // Unique branches across filtered rows
    const branches = Array.from(
      new Set(filteredRows.map((r) => r.branch_name || '—'))
    ).sort((a, b) => a.localeCompare(b));

    // Table 1: students per slot by branch (exclude rejected)
    const slotHead = ['Slot', ...branches, 'Total'];
    const colTotals = new Array(branches.length).fill(0);
    const colAmounts = new Array(branches.length).fill(0);
    let grandTotalStudents = 0;
    let grandTotalAmount = 0;
    const isPaidOrVerified = (s: string | null | undefined) => {
      const v = (s || '').toLowerCase();
      return v === 'paid' || v === 'verified';
    };
    const slotBody = groups.map((g) => {
      const items = g.items.filter((r) => (r.paid_status || '').toLowerCase() !== 'rejected');
      const label = [
        g.header.slot_title || 'Grading',
        g.header.grading_date ? formatDate(g.header.grading_date) : null,
        g.header.start_time ? g.header.start_time.slice(0, 5) : null,
      ].filter(Boolean).join(' — ');
      const counts = branches.map((b) => items.filter((r) => (r.branch_name || '—') === b).length);
      const amounts = branches.map((b) =>
        items
          .filter((r) => (r.branch_name || '—') === b && isPaidOrVerified(r.paid_status))
          .reduce((s, r) => s + (Number(r.amount) || 0), 0)
      );
      counts.forEach((c, i) => { colTotals[i] += c; });
      amounts.forEach((a, i) => { colAmounts[i] += a; });
      const rowTotal = counts.reduce((s, n) => s + n, 0);
      const rowAmount = amounts.reduce((s, n) => s + n, 0);
      grandTotalStudents += rowTotal;
      grandTotalAmount += rowAmount;
      const cells = counts.map((c, i) => `${c}\n(${formatCurrency(amounts[i])})`);
      return [label, ...cells, `${rowTotal}\n(${formatCurrency(rowAmount)})`];
    });
    slotBody.push([
      'Total',
      ...colTotals.map((c, i) => `${c}\n(${formatCurrency(colAmounts[i])})`),
      `${grandTotalStudents}\n(${formatCurrency(grandTotalAmount)})`,
    ]);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text('Students per slot by branch', margin, titleY + 10);

    autoTable(doc, {
      startY: titleY + 13,
      margin: { left: margin, right: margin },
      head: [slotHead],
      body: slotBody,
      styles: { fontSize: 8, cellPadding: 1.5, halign: 'center', valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: [240, 240, 240], textColor: 30, fontStyle: 'bold', halign: 'center', valign: 'middle' },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      columnStyles: { 0: { halign: 'left', cellWidth: 'auto', fontStyle: 'bold' } },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1 && data.column.index <= branches.length) {
          const c = branchColor(branches[data.column.index - 1]);
          data.cell.styles.fillColor = c.fill;
          data.cell.styles.textColor = c.text;
        }
        if (data.section === 'body' && data.row.index === slotBody.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [230, 230, 230];
        }
      },
    });

    // Table 2: amount collected by branch — subtotal (paid+verified), GST 9%, total, unverified
    let y2 = (doc as any).lastAutoTable.finalY + 10;
    const paidByBranch: Record<string, number> = {};
    const pendingByBranch: Record<string, number> = {};
    branches.forEach((b) => { paidByBranch[b] = 0; pendingByBranch[b] = 0; });
    for (const r of filteredRows) {
      const s = (r.paid_status || '').toLowerCase();
      const b = r.branch_name || '—';
      const amt = Number(r.amount) || 0;
      if (s === 'paid' || s === 'verified') {
        paidByBranch[b] = (paidByBranch[b] || 0) + amt;
      } else if (s === 'pending_verification' || s === 'pending verification') {
        pendingByBranch[b] = (pendingByBranch[b] || 0) + amt;
      }
    }
    // Stored amounts already include GST — split it out instead of adding it again.
    const totals = branches.map((b) => paidByBranch[b] || 0);
    const subtotals = totals.map((v) => Number((v / 1.09).toFixed(2)));
    const gsts = totals.map((v, i) => Number((v - subtotals[i]).toFixed(2)));
    const unverifieds = branches.map((b) => pendingByBranch[b] || 0);
    const sumOf = (arr: number[]) => arr.reduce((s, n) => s + n, 0);

    const amountHead = ['', ...branches, 'Total'];
    const fmtRow = (label: string, vals: number[]) => [
      label,
      ...vals.map((v) => formatCurrency(v)),
      formatCurrency(sumOf(vals)),
    ];
    const amountBody = [
      fmtRow('Subtotal (paid + verified)', subtotals),
      fmtRow('GST 9%', gsts),
      fmtRow('Total (incl. GST)', totals),
      fmtRow('Unverified (pending)', unverifieds),
    ];

    if (y2 + 40 > pageH - margin - 8) {
      doc.addPage();
      y2 = margin + 8;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0);
    doc.text('Amount collected by branch', margin, y2);

    autoTable(doc, {
      startY: y2 + 3,
      margin: { left: margin, right: margin },
      head: [amountHead],
      body: amountBody,
      styles: { fontSize: 8, cellPadding: 1.5, halign: 'center', valign: 'middle' },
      headStyles: { fillColor: [240, 240, 240], textColor: 30, fontStyle: 'bold', halign: 'center', valign: 'middle' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 'auto' } },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1 && data.column.index <= branches.length) {
          const c = branchColor(branches[data.column.index - 1]);
          data.cell.styles.fillColor = c.fill;
          data.cell.styles.textColor = c.text;
        }
        if (data.section === 'body' && data.column.index === branches.length + 1) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [230, 230, 230];
        }
        if (data.section === 'body' && data.row.index === 2) {
          // Total (incl. GST) row emphasized
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    // Footers
    const totalPages = doc.getNumberOfPages();
    const generatedAt = `Generated ${formatDateTime(new Date())}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120);
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      const footerY = pageH - 6;
      doc.text(`Page ${p} of ${totalPages}`, pageW / 2, footerY, { align: 'center' });
      doc.text(generatedAt, pageW - margin, footerY, { align: 'right' });
    }
    doc.setTextColor(0);

    const fname = `grading-summary-${dateFilter === 'all' ? 'all' : dateFilter}.pdf`;
    try {
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      a.rel = 'noopener';
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (e) {
      try { doc.save(fname); } catch { /* noop */ }
      toast.error('Could not download PDF in this view');
    }
  };

  // ---- Certificate download (inline + bulk) -------------------------------
  const rowCertKey = (r: PublicGradingListRow): string =>
    `${r.source}:${r.registration_id ?? r.submission_id ?? `${r.student_name}|${r.grading_date ?? ''}|${r.current_belt ?? ''}`}`;

  const resolveCertName = (r: PublicGradingListRow): string => {
    const fromOverride = (r.certificate_name || '').trim();
    if (fromOverride) return fromOverride;
    const composed = `${r.first_name || ''} ${r.last_name || ''}`.trim();
    if (composed) return composed;
    return r.student_name || '';
  };

  const rowToCertInput = (
    r: PublicGradingListRow,
    beltOverride?: string | null,
  ): GradingCertificateInput | null => {
    const belt = beltOverride ?? r.current_belt ?? r.student_current_belt;
    if (!r.grading_date || !belt) return null;
    const res = (r.result || '').toLowerCase();
    const ss = r.branch_id ? (slotScoreSettings as Record<string, SlotScoreSettings>)[r.branch_id] : undefined;
    const printCard = ss?.print_scorecard !== false;
    const hideBody = !!ss?.hide_body_metrics;
    const allowed = new Set([...DEFAULT_SCORECARD_LABELS, ...(ss?.extra_fields || [])]
      .filter(l => !(hideBody && (l === 'Height' || l === 'Weight'))).map(l => l.toLowerCase()));
    const card = printCard && Array.isArray(r.scorecard)
      ? (r.scorecard as any[]).filter(x => allowed.has(String(x?.label || '').toLowerCase()))
      : [];
    return {
      studentName: resolveCertName(r),
      beltAchieved: belt,
      gradingDate: r.grading_date,
      scorecard: card as any,
      result: card.length > 0 && ['pass', 'double', 'fail'].includes(res) ? (res as any) : null,
      branchCountry: r.branch_country ?? null,
    };
  };

  const certFilename = (r: PublicGradingListRow, beltOverride?: string | null): string => {
    const safeName = (resolveCertName(r) || 'Student').replace(/[^\w\-]+/g, '_');
    const belt = beltOverride ?? r.current_belt ?? r.student_current_belt ?? 'Belt';
    const safeBelt = belt.replace(/[^\w\-]+/g, '_');
    const dateStr = (r.grading_date || '').replace(/-/g, '');
    return `Certificate_${safeName}_${safeBelt}_${dateStr}.pdf`;
  };


  const handleDownloadCertificate = (r: PublicGradingListRow, beltOverride?: string | null) => {
    const input = rowToCertInput(r, beltOverride);
    if (!input) {
      toast.error('Missing grading date or belt — cannot generate certificate');
      return;
    }
    try {
      downloadGradingCertificatePDF(input, certFilename(r, beltOverride));
      toast.success('Certificate generated');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to generate certificate');
    }
  };

  const NON_CERT_TITLE_KEYWORDS = [
    'stage 1 - 3',
    'stage 4 - 10',
    'stage 11-26',
    'stage 11 - 26',
    'provisional pass confirmation',
  ];

  const certIneligibleReason = (r: PublicGradingListRow): string | null => {
    if (!r.grading_date) return 'missing grading date';
    if (!r.current_belt) return 'missing belt';
    if (r.result !== 'pass' && r.result !== 'double') return 'no Pass/Double result set';
    const title = (r.slot_title ?? '').trim().toLowerCase();
    if (NON_CERT_TITLE_KEYWORDS.some((kw) => title.includes(kw))) return 'slot does not issue certificates';
    return null;
  };
  const isCertEligible = (r: PublicGradingListRow): boolean => certIneligibleReason(r) === null;

  const toggleCert = (r: PublicGradingListRow) => {
    const key = rowCertKey(r);
    setSelectedCerts((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Checkbox: every row in edit mode is selectable.
  const allSelectedInSlot = (items: PublicGradingListRow[]) =>
    items.length > 0 && items.every((r) => selectedCerts.has(rowCertKey(r)));

  const toggleSlotAll = (items: PublicGradingListRow[]) => {
    const allSel = allSelectedInSlot(items);
    setSelectedCerts((prev) => {
      const next = new Set(prev);
      for (const r of items) {
        const k = rowCertKey(r);
        if (allSel) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };


  const selectedRows = useMemo(() => {
    const out: PublicGradingListRow[] = [];
    for (const g of groups) {
      for (const r of g.items) {
        if (selectedCerts.has(rowCertKey(r))) out.push(r);
      }
    }
    return out;
  }, [groups, selectedCerts]);

  // Common date across mass-edit selection (for slot options)
  const massCommonDate = useMemo(() => {
    const dates = new Set<string>();
    for (const r of selectedRows) if (r.grading_date) dates.add(r.grading_date);
    return dates.size === 1 ? Array.from(dates)[0] : '';
  }, [selectedRows]);

  const { data: massEditSlots = [] } = useQuery({
    queryKey: ['public-grading-slots-by-date', massCommonDate],
    queryFn: () =>
      massCommonDate
        ? getPublicGradingSlotsByDate(massCommonDate)
        : Promise.resolve([] as PublicGradingSlotByDate[]),
    enabled: massEditOpen && !!massCommonDate,
  });

  const handleDownloadSelectedCertificates = async () => {
    const inputs: GradingCertificateInput[] = [];
    let skipped = 0;
    const skippedNotes: string[] = [];
    for (const r of selectedRows) {
      const why = certIneligibleReason(r);
      if (why) { skipped++; skippedNotes.push(`${resolveCertName(r) || 'Student'}: ${why}`); continue; }
      const inp = rowToCertInput(r);
      if (inp) inputs.push(inp);
      else { skipped++; continue; }
      if (r.result === 'double') {
        // Double: second certificate is the belt after the starting belt (White >> Yellow Tip → White + Yellow Tip)
        const start = r.current_belt ?? r.student_current_belt;
        const next = start ? getNextBeltLevel(start) : null;
        if (next) {
          const inp2 = rowToCertInput(r, next);
          if (inp2) inputs.push(inp2);
        }
      }
    }

    if (inputs.length === 0) {
      toast.error('No certificates to generate', {
        description: skippedNotes.slice(0, 6).join('\n') + (skippedNotes.length > 6 ? `\n+${skippedNotes.length - 6} more` : ''),
      });
      return;
    }
    const toastId = 'bulk-cert';
    toast.loading(`Generating certificates… 0 / ${inputs.length} (0%)`, { id: toastId });
    try {
      const doc = await generateBulkGradingCertificatesPDFAsync(inputs, (done, total) => {
        const pct = Math.round((done / total) * 100);
        toast.loading(`Generating certificates… ${done} / ${total} (${pct}%)`, { id: toastId });
      });
      const stamp = toISODate(new Date()).replace(/-/g, '');
      doc.save(`Certificates_Bulk_${stamp}.pdf`);
      toast.success(`Generated ${inputs.length} certificate${inputs.length > 1 ? 's' : ''}${skipped ? ` (${skipped} skipped)` : ''}`, { id: toastId, description: skippedNotes.length ? skippedNotes.slice(0, 6).join('\n') : undefined });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to generate certificates', { id: toastId });
    }
  };

  if (unlockLevel === 'none') {
    return (
      <div className="min-h-screen bg-muted/30 flex items-center justify-center px-4">
        <Card className="w-full max-w-sm">
          <CardContent className="p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold">Restricted area</h1>
              <p className="text-sm text-muted-foreground">Enter password to continue.</p>
            </div>
            <Input
              type="password"
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
              placeholder="Password"
              autoFocus
            />
            <Button className="w-full" onClick={handleUnlock}>Unlock</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-6 px-4">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex justify-end items-center gap-2">
          {lockedBranchName && allowedBranchIds.length > 1 ? (
            <Select
              value={lockedBranchId ?? undefined}
              onValueChange={(id) => {
                setLockedBranchId(id);
                try { sessionStorage.setItem(LOCKED_BRANCH_KEY, id); } catch {}
              }}
            >
              <SelectTrigger className="h-8 w-auto text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {allowedBranchIds.map((id) => (
                  <SelectItem key={id} value={id} className="text-xs">
                    {(publicBranches as any[]).find((b) => b.id === id)?.name || id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : lockedBranchName && (
            <span className="text-xs font-medium text-muted-foreground">
              {lockedBranchName} only
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleLock}
            title="Lock"
          >
            <Lock className="h-4 w-4" />
          </Button>
        </div>

        {viewOnly && editMode ? (
          <AttendanceTab
            lockedBranchId={lockedBranchId ?? undefined}
            branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))}
            canEdit={false}
            viewOnly
          />
        ) : (
        <Tabs value={!isAllBranch && ['rental', 'external-invoices', 'ai-document', 'finance', 'report', 'passwords', 'notices'].includes(activeTab) ? 'summary' : activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="flex w-full flex-wrap h-auto justify-start gap-1 p-1 [&>button]:whitespace-normal [&>button]:text-center [&>button]:leading-tight [&>button]:min-w-[5.5rem] [&>button]:flex-1 [&>button]:basis-auto [&>button]:py-1.5">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="students">Students</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="lesson-plan">Lesson Plan</TabsTrigger>
            <TabsTrigger value="school-fees">School Fees</TabsTrigger>
            <TabsTrigger value="membership">Membership</TabsTrigger>
            <TabsTrigger value="grading">Grading</TabsTrigger>
            <TabsTrigger value="competitions">Competitions</TabsTrigger>
            <TabsTrigger value="seminars">Seminars</TabsTrigger>
            <TabsTrigger value="guards">Uniforms & Guards</TabsTrigger>
            {isAllBranch && <TabsTrigger value="rental">Studio Rental</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="external-invoices">External Invoices</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="finance">Finance</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="report">Report</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="ai-document">AI Poster Maker</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="passwords">Passwords</TabsTrigger>}
            {isAllBranch && <TabsTrigger value="notices">Notices</TabsTrigger>}
            <TabsTrigger value="faq">FAQ</TabsTrigger>
          </TabsList>
          <TabsContent value="faq" className="mt-4"><FaqTab /></TabsContent>
          <TabsContent value="rental" className="mt-4">
            <StudioRentalTab
              branchFilter={branchFilter}
              lockedBranchId={lockedBranchId ?? undefined}
              canEdit={editMode}
              isAllBranch={editMode && !lockedBranchId}
            />
          </TabsContent>
          {isAllBranch && <TabsContent value="passwords" className="mt-4"><PasswordManagerTab branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))} /></TabsContent>}
 {isAllBranch && <TabsContent value="notices" className="mt-4"><AccessNoticesTab branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))} /></TabsContent>}
          {isAllBranch && <TabsContent value="finance" className="mt-4"><FinanceTab branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))} /></TabsContent>}
          {isAllBranch && <TabsContent value="report" className="mt-4"><ReportTab branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))} /></TabsContent>}
          <TabsContent value="external-invoices" className="mt-4">
            <ExternalInvoicesTab branchFilter={branchFilter} lockedBranchId={lockedBranchId ?? undefined} canEdit={editMode} />
          </TabsContent>
          <TabsContent value="attendance" className="mt-4">
            <AttendanceTab
              lockedBranchId={lockedBranchId ?? undefined}
              branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))}
              canEdit={editMode}
            />
          </TabsContent>
          <TabsContent value="lesson-plan" className="mt-4">
            <LessonPlanTab
              lockedBranchId={lockedBranchId ?? undefined}
              branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))}
              canEdit={editMode && !viewOnly}
            />
          </TabsContent>
          <TabsContent value="students" className="mt-4">
            <StudentsTab
              canEdit={editMode}
              lockedBranchId={lockedBranchId ?? undefined}
              initialPayFilter={studentDrill?.filter}
              initialBranchId={studentDrill?.branchId}
              drillNonce={studentDrill?.nonce}
            />
          </TabsContent>
          <TabsContent value="summary" className="space-y-4 mt-4">
            <SummaryTab
              lockedBranchName={lockedBranchName ?? undefined}
              lockedBranchId={lockedBranchId ?? undefined}
              canApprove={editMode}
              onStudentDrill={(filter, branchId) => {
                setStudentDrill({ filter, branchId, nonce: Date.now() });
                setActiveTab('students');
              }}
              onDrill={(tab, branch, intent, gradingDate) => {
                if (!lockedBranchName) setBranchFilter(branch);
                if (tab === 'grading' && gradingDate) setDateFilter(gradingDate);
                setDrill({ intent, nonce: Date.now() });
                setActiveTab(tab);
              }}
            />
          </TabsContent>
          <TabsContent value="school-fees" className="mt-4">
            <SchoolFeesTab
              branchFilter={branchFilter}
              lockedBranch={lockedBranchName ?? undefined}
              drillNonce={drill?.nonce}
              drillPendingOnly={drill?.intent === 'pending'}
              canEdit={editMode}
              canDelete={canDelete}
            />
          </TabsContent>

          <TabsContent value="membership" className="mt-4">
            <MembershipTab branchFilter={branchFilter} />
          </TabsContent>

          <TabsContent value="grading" className="space-y-4 mt-4">

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h1 className="text-lg font-semibold">Grading List</h1>
            </div>



        <Card>
          <CardContent className="p-3 flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="flex-1 min-w-[140px]">
                <SelectValue placeholder="All dates" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All dates</SelectItem>
                {dateOptions.map((d) => (
                  <SelectItem key={d} value={d}>{formatDate(d)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={branchFilter} onValueChange={setBranchFilter} disabled={!!lockedBranchName}>
              <SelectTrigger className="flex-1 min-w-[140px]">
                <SelectValue placeholder="All branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All branches</SelectItem>
                {branchOptions.map((b) => (
                  <SelectItem key={b} value={b}>{b}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            </div>
            <div className="flex flex-wrap gap-2">
            {editMode && (isAllBranch || isSuperadminUser) && (
              <Button type="button" variant="outline" size="sm" onClick={() => setScoreSettingsOpen(true)} title="Scorecard settings by branch">
                <Settings className="h-3.5 w-3.5 mr-1" /> Settings
              </Button>
            )}
            <GradingScoreSettingsDialog
              open={scoreSettingsOpen}
              onOpenChange={setScoreSettingsOpen}
              branches={(publicBranches as any[]).map((b) => ({ id: b.id, name: b.name }))}
              settings={slotScoreSettings as Record<string, SlotScoreSettings>}
              onChanged={() => qc.invalidateQueries({ queryKey: ['grading-branch-score-settings'] })}
            />
            {editMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setGradingEventsOpen(true)}
                title="Manage grading events"
              >
                <Settings className="h-3.5 w-3.5 mr-1" /> Events
              </Button>
            )}
            <GradingEventsSettingsDialog
              open={gradingEventsOpen}
              onOpenChange={setGradingEventsOpen}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={isLoading || groups.length === 0}
              title="Download PDF"
            >
              <Download className="h-4 w-4 mr-1" /> Grading List
            </Button>
            <Button type="button" variant="outline" size="sm" title="Ready for grading info sheet (2 × A5, double-sided)" onClick={() => setInfoSheetOpen(true)}>
              <FileText className="h-4 w-4 mr-1" /> Info sheet
            </Button>
            <InfoSheetBranchDialog open={infoSheetOpen} onOpenChange={setInfoSheetOpen} allowedBranchIds={isAllBranch ? [] : allowedBranchIds} />
            {((canDelete && isAllBranch) || isSuperadminUser) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDownloadSummaryPdf}
                disabled={isLoading || groups.length === 0}
                title="Download Summary PDF"
              >
                <Download className="h-4 w-4 mr-1" /> Grading Summary
              </Button>
            )}
            {editMode && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadSelectedCertificates}
                  disabled={selectedRows.length === 0}
                  title="Download selected certificates"
                  className="gap-1"
                >
                  <Award className="h-4 w-4" />
                  <span className="text-xs">Certificates ({(() => { const n = selectedRows.filter(isCertEligible).length; return n === selectedRows.length ? n : `${n} of ${selectedRows.length}`; })()})</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openMassEdit}
                  disabled={selectedRows.length === 0}
                  title="Mass edit selected rows"
                  className="gap-1"
                >
                  <Pencil className="h-4 w-4" />
                  <span className="text-xs">Edit ({selectedRows.length})</span>
                </Button>
              </>
            )}
            </div>
          </CardContent>
        </Card>

        {isLoading && (
          <p className="text-center text-sm text-muted-foreground">Loading...</p>
        )}

        {!isLoading && groups.length === 0 && (
          <Card>
            <CardContent className="p-6 text-center text-sm text-muted-foreground">
              No grading registrations found.
            </CardContent>
          </Card>
        )}

        {groups.map((g, idx) => {
          const subtitle = [
            g.header.grading_date ? formatDate(g.header.grading_date) : 'Unscheduled',
            g.header.start_time
              ? `${g.header.start_time.slice(0, 5)}${g.header.end_time ? `–${g.header.end_time.slice(0, 5)}` : ''}`
              : null,
          ].filter(Boolean).join(' · ');
          return (
            <Card key={idx}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  <div className="font-semibold">
                    {g.header.slot_title || subtitle || 'Grading'}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="access-list-shell pt-0">
                <div className="rounded-md border divide-y text-xs">
                  {editMode && (
                    <div className="flex items-center gap-2 px-3 py-1 text-[11px] text-muted-foreground">
                          <Checkbox
                            checked={allSelectedInSlot(g.items)}
                            onCheckedChange={() => toggleSlotAll(g.items)}
                            aria-label="Select all in slot"
                          />
                      <span>Select all</span>
                    </div>
                  )}
                  {g.items.map((r, i) => {
                    const dir = r.student_id ? studentDirMap.get(r.student_id) : undefined;
                    const gStatus = normalizeStatus(r.invoice_status || (r.source === 'submission' && r.paid_status === 'paid' ? 'verified' : r.paid_status));
                    const gradingPaid = gStatus === 'paid' || gStatus === 'paid_verified';
                    const ts = r.slot_id && r.student_id ? termStatusMap.get(`${r.slot_id}:${r.student_id}`) : undefined;
                    const tp = ts?.term_status === 'paid' ? 'paid' : ts?.term_status === 'unpaid' ? 'unpaid' : ts?.term_status === 'none' ? 'none' : null;
                    const tl = ts?.term_label ? `${ts.term_label} ` : '';
                    const greenStyle = { color: classColorVar('green'), borderColor: classColorVar('green'), background: classColorTint('green') };
                    const amberStyle = { color: classColorVar('amber'), borderColor: classColorVar('amber'), background: classColorTint('amber') };
                    return (
                    <div key={i} className={`flex flex-col gap-0.5 px-3 py-1.5 text-left ${i % 2 === 0 ? 'bg-muted/40' : ''}`}>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {editMode && (
                          <Checkbox checked={selectedCerts.has(rowCertKey(r))} onCheckedChange={() => toggleCert(r)} aria-label="Select row" />
                        )}
                        <span className="tabular-nums text-muted-foreground">{i + 1}</span>
                        <span className="font-medium">
                          <StudentNameButton name={r.student_name} studentId={r.student_id} onOpen={setProfileId} />
                          {r.source === 'hello' && <span className="ml-1 rounded bg-secondary px-1 text-[9px] text-secondary-foreground">Hello</span>}
                          {r.source === 'invoice' && <span className="ml-1 rounded bg-secondary px-1 text-[9px] text-secondary-foreground">Invoice</span>}
                          {(() => { const f = gradingRowFlags(r); return (<>
                            {f.duplicateOf && <span className="ml-1 rounded bg-destructive/10 px-1 text-[9px] font-medium text-destructive">Possible duplicate of {f.duplicateOf}</span>}
                            {f.extraLine && <span className="ml-1 rounded bg-muted px-1 text-[9px] text-muted-foreground">Extra grading line</span>}
                            {f.paymentPending && <span className="ml-1 rounded bg-muted px-1 text-[9px] text-muted-foreground">Payment awaiting verification</span>}
                            {f.balance != null && <span className="ml-1 rounded bg-destructive/10 px-1 text-[9px] font-medium text-destructive">Balance {formatCurrency(f.balance)}</span>}
                          </>); })()}
                          <SubmissionFlagBadges flag={r.submission_id ? gradingFlags?.[r.submission_id] : undefined} />
                          {r.submission_id && duplicateOf[r.submission_id] && (
                            <span className="ml-1 inline-flex items-center gap-1">
                              <span className="rounded bg-destructive/10 px-1 text-[9px] font-medium text-destructive">Duplicate of {duplicateOf[r.submission_id]}</span>
                              {editMode && (
                                <button type="button" className="text-[9px] text-primary underline" disabled={busyId === r.submission_id} onClick={() => handleDuplicateToCredit(r)}>
                                  Turn into credit
                                </button>
                              )}
                            </span>
                          )}
                        </span>
                        {dir?.status === 'trial' ? <Badge variant="outline" className="text-[10px]" style={amberStyle}>Trial</Badge>
                          : tp === 'paid' ? <Badge variant="outline" className="text-[10px]" style={greenStyle}>{tl}paid</Badge>
                          : tp === 'unpaid' ? <Badge variant="destructive" className="text-[10px]">{tl}unpaid{ts?.term_balance && ts.term_balance > 0 ? ` ${formatCurrency(ts.term_balance)}` : ''}</Badge>
                          : tp === 'none' ? <Badge variant="secondary" className="text-[10px]">{tl}no invoice</Badge> : null}
                        {gradingPaid
                          ? <Badge variant="outline" className="text-[10px]" style={greenStyle}>Grading paid</Badge>
                          : ts?.ready
                            ? <Badge variant="outline" className="text-[10px]" style={amberStyle}>Ready for grading</Badge>
                            : <StatusBadge status={r.invoice_status || (r.source === 'submission' && r.paid_status === 'paid' ? 'verified' : r.paid_status)} className="text-[10px] px-1.5 py-0" />}
                        <span className="text-muted-foreground whitespace-nowrap">{shortBeltChange(r.current_belt, r.target_belt)}</span>
                        {(() => { const pc = cardOf((r as any).student_id, ts?.term_label); return pc ? (
                          <button type="button" onClick={() => downloadStudentCard(pc)} className="rounded-full border border-primary px-2 py-0.5 text-[10px] font-medium text-primary">Progress card PDF</button>
                        ) : null; })()}
                        {editMode && (
                          <div className="ml-auto flex flex-wrap items-center gap-1.5">
                              {(r.registration_id || r.submission_id) ? (
                                <Select
                                  value={r.result ?? ''}
                                  onValueChange={(v) => handleResultChange(r, v)}
                                  disabled={!resultEditableFor(r.grading_date)}
                                >
                                  <SelectTrigger className="h-7 w-[88px] text-[11px] px-1.5">
                                    <SelectValue placeholder="—" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="double">Double</SelectItem>
                                    <SelectItem value="pass">Pass</SelectItem>
                                    <SelectItem value="fail">Fail</SelectItem>
                                    <SelectItem value="confirmed">Confirmed</SelectItem>
                                    <SelectItem value="__clear__">—</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                              {(r.registration_id || r.submission_id) ? (
                                <Select
                                  value={r.remark ?? ''}
                                  onValueChange={(v) => handleRemarkChange(r, v)}
                                >
                                  <SelectTrigger className="h-7 w-[140px] text-[11px] px-1.5">
                                    <SelectValue placeholder="—" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {remarkOptionsFor(r.remark).map((o) => (
                                      <SelectItem key={o} value={o}>{o}</SelectItem>
                                    ))}
                                    <SelectItem value="__clear__">—</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                              {r.remark === 'Medical Certificate' && medicalMoveLabel(medicalMoveFor(r)) && (
                                <span className="text-[10px] rounded-full border border-amber-500 bg-amber-50 text-amber-700 px-1.5 py-0.5 whitespace-nowrap">
                                  {medicalMoveLabel(medicalMoveFor(r))}
                                </span>
                              )}
                              {r.source === 'submission' && r.paid_status === 'pending verification' && (
                                <button
                                  type="button"
                                  onClick={() => handleVerify(r)}
                                  disabled={busyId === r.submission_id}
                                  className="text-green-600 hover:text-green-800 disabled:opacity-50"
                                  title="Verify payment"
                                >
                                  <CheckCircle className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {r.source === 'submission' && r.paid_status === 'pending verification' && (
                                <button
                                  type="button"
                                  onClick={() => setRejectRow(r)}
                                  disabled={busyId === r.submission_id}
                                  className="text-red-600 hover:text-red-800 disabled:opacity-50"
                                  title="Reject submission"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openRowEdit(r)}
                                  className="text-muted-foreground hover:text-foreground"
                                  title="Edit row"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {r.invoice_id && (
                                  <button
                                    type="button"
                                    onClick={() => setRefundInvoiceId(r.invoice_id)}
                                    className="text-orange-600 hover:text-orange-800"
                                    title="Refund as credit"
                                  >
                                    <Undo2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              {!isCertEligible(r) && (
                                <span className="text-[10px] text-muted-foreground">{certIneligibleReason(r)}</span>
                              )}
                              {isCertEligible(r) && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadCertificate(r)}
                                    className="text-muted-foreground hover:text-foreground"
                                    title={`Download certificate (${r.current_belt}${r.target_belt ? ` → ${r.target_belt}` : ''})`}
                                  >
                                    <Award className="h-3.5 w-3.5" />
                                  </button>
                                  {r.result === 'double' && (r.current_belt ?? r.student_current_belt) && (() => {
                                    const next = getNextBeltLevel((r.current_belt ?? r.student_current_belt)!);
                                    return next ? (
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadCertificate(r, next)}
                                        className="text-muted-foreground hover:text-foreground"
                                        title={`Download certificate (${r.target_belt} → ${next})`}
                                      >
                                        <Award className="h-3.5 w-3.5" />
                                      </button>
                                    ) : null;
                                  })()}
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground pl-6">
                        <span>{r.branch_name || '—'}</span>
                        {r.invoice_id && (<><span>·</span><InvoiceNumberButton invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} onOpen={(id, num) => setInvoiceView({ id, number: num })} /></>)}
                        {editMode && r.amount != null && <><span>·</span><span className="tabular-nums">${Number(r.amount).toFixed(2)}</span></>}
                        {editMode && r.proof_url && <><span>·</span>
                              {r.proof_url ? (
                                <button
                                  type="button"
                                  onClick={() => openLightbox(
                                    r.proof_url!,
                                    r.source === 'submission' && r.submission_id && r.branch_id
                                      ? { submissionId: r.submission_id, branchId: r.branch_id }
                                      : undefined,
                                  )}
                                  className="block"
                                  title="Click to enlarge"
                                >
                                  <SignedImage
                                    src={r.proof_url}
                                    alt="Proof"
                                    className="h-8 w-8 object-cover rounded border cursor-zoom-in hover:opacity-80"
                                    fallback={<span className="text-muted-foreground text-xs">—</span>}
                                  />
                                </button>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                        </>}
                      </div>
                      {editMode && (!r.branch_id || (slotScoreSettings as Record<string, SlotScoreSettings>)[r.branch_id]?.print_scorecard !== false) && (
                        <div className="pt-1">
                            <PublicScorecardInline
                              registrationId={r.source === 'registration' ? r.registration_id : null}
                              scorecard={r.scorecard as any}
                              extraFields={r.branch_id ? (slotScoreSettings as Record<string, SlotScoreSettings>)[r.branch_id]?.extra_fields : undefined}
                              hideBody={r.branch_id ? (slotScoreSettings as Record<string, SlotScoreSettings>)[r.branch_id]?.hide_body_metrics : false}
                              onSaved={() => qc.invalidateQueries({ queryKey: ['public-grading-list'] })}
                            />
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
          </TabsContent>
          <TabsContent value="competitions" className="mt-4">
            <CompetitionsTab
              branchFilter={branchFilter}
              lockedBranch={lockedBranchName ?? undefined}
              drillNonce={drill?.nonce}
              drillPendingOnly={drill?.intent === 'pending'}
              canDelete={canDelete}
              canEdit={editMode}
              verifiedBy={user?.employeeId || user?.email || 'system'}
              onRequestDelete={(id, name) => setPendingDelete({ kind: 'competition', id, studentName: name })}
            />
          </TabsContent>
          <TabsContent value="seminars" className="mt-4">
            <SeminarsTab
              branchFilter={branchFilter}
              lockedBranch={lockedBranchName ?? undefined}
              drillNonce={drill?.nonce}
              drillPendingOnly={drill?.intent === 'pending'}
              canEdit={editMode}
              canDelete={canDelete}
              onRequestDelete={(id, name) => setPendingDelete({ kind: 'seminar', id, studentName: name })}
            />
          </TabsContent>
          <TabsContent value="guards" className="mt-4">
            <PublicGuardsPurchaseList
              embedded
              initialBranchName={branchFilter}
              lockedBranchId={lockedBranchId ?? undefined}
              initialCollectedFilter={drill?.intent === 'uncollected' ? 'no' : undefined}
              initialStatusFilter={drill?.intent === 'pending' ? 'pending_verification' : undefined}
              drillNonce={drill?.nonce}
              canDelete={canDelete}
              onRequestDelete={(id, name) => setPendingDelete({ kind: 'guards', id, studentName: name })}
            />
          </TabsContent>

          <TabsContent value="ai-document" className="mt-4">
            <AiDocumentTab
              password={sessionStorage.getItem('access_pw_v1') || ''}
            />
          </TabsContent>
        </Tabs>
        )}

      </div>


      <RefundAsCreditDialog
        publicMode
        invoiceId={refundInvoiceId}
        open={!!refundInvoiceId}
        onOpenChange={(o) => { if (!o) setRefundInvoiceId(null); }}
        onRefunded={() => qc.invalidateQueries({ queryKey: ['public-grading-list'] })}
      />

      {/* Slot edit dialog */}
      <Dialog open={!!slotEditRow} onOpenChange={(o) => !o && setSlotEditRow(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Update slot</DialogTitle>
            <DialogDescription>{slotEditRow?.student_name}</DialogDescription>
          </DialogHeader>
          {renderEditDatePicker(() => setSlotChoice(''))}
          <Select value={slotChoice} onValueChange={setSlotChoice}>
            <SelectTrigger>
              <SelectValue placeholder="Select slot" />
            </SelectTrigger>
            <SelectContent>
              {editableSlots.map((s) => {
                const fallback = `${formatDate(s.grading_date)} ${s.start_time?.slice(0, 5) || ''} · ${s.branch_name}`;
                return (
                  <SelectItem key={s.id} value={s.id}>
                    {staffSlotLabel(s, fallback)}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSlotEditRow(null)}>Cancel</Button>
            <Button onClick={handleSlotSave} disabled={!slotChoice}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unified delete confirm (grading + competition + guards) */}
      <DeleteRowConfirmDialog
        pending={pendingDelete}
        onOpenChange={(o) => { if (!o) setPendingDelete(null); }}
        onConfirm={handlePendingDelete}
        loading={deleting}
        requireApproval={!isSuperadminUser}
      />

      {/* Proof lightbox */}
      <Dialog open={!!lightboxUrl} onOpenChange={(o) => { if (!o) { setLightboxUrl(null); setLightboxRotation(0); setLightboxCtx(null); } }}>
        <DialogContent className="max-w-3xl p-2">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle className="sr-only">Payment proof</DialogTitle>
            <div className="flex items-center gap-1 ml-auto">
              {lightboxCtx && (
                <>
                  <input
                    id="grading-proof-reupload-input"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !lightboxCtx) return;
                      setLightboxReuploadBusy(true);
                      try {
                        const newUrl = await adminReplaceGradingSubmissionProof(
                          lightboxCtx.submissionId,
                          file,
                          lightboxCtx.branchId,
                        );
                        toast.success('Payment proof replaced');
                        const resolved = await resolveStorageUrl(newUrl);
                        setLightboxUrl(resolved || newUrl);
                        setLightboxRotation(0);
                        qc.invalidateQueries({ queryKey: ['public-grading-list'] });
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to reupload payment proof');
                      } finally {
                        setLightboxReuploadBusy(false);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={lightboxReuploadBusy}
                    onClick={() => document.getElementById('grading-proof-reupload-input')?.click()}
                    title="Reupload payment proof"
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    {lightboxReuploadBusy ? 'Uploading…' : 'Reupload'}
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setLightboxRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
              >
                <RotateCw className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          {lightboxUrl && (
            <div className="flex items-center justify-center overflow-hidden">
              <img
                src={lightboxUrl}
                alt="Payment proof"
                className="max-w-full max-h-[80vh] h-auto rounded transition-transform"
                style={{ transform: `rotate(${lightboxRotation}deg)` }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>


      {/* Reject dialog */}
      <Dialog open={!!rejectRow} onOpenChange={(o) => { if (!o) { setRejectRow(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reject submission?</DialogTitle>
            <DialogDescription>{rejectRow?.student_name}</DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectRow(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={busyId === rejectRow?.submission_id}>Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Row edit dialog (registrations + submissions) */}
      <Dialog open={!!editRow} onOpenChange={(o) => !o && setEditRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit {editRow?.source === 'registration' ? 'registration' : 'submission'}</DialogTitle>
            <DialogDescription className="truncate">{editRow?.student_name}</DialogDescription>
          </DialogHeader>
          {editRow && (
            <div className="space-y-3">
              <>
                <div>
                  <label className="text-xs text-muted-foreground">Display name (this {editRow.source} only)</label>
                  <Input
                    value={editForm.display_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, display_name: e.target.value }))}
                    placeholder="Display name"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Certificate name (saved to student)</label>
                  <Input
                    value={editForm.certificate_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, certificate_name: e.target.value }))}
                    placeholder={
                      (editRow.first_name || editRow.last_name)
                        ? `${editRow.first_name || ''} ${editRow.last_name || ''}`.trim()
                        : (editRow.student_name || 'Certificate name')
                    }
                    disabled={!editRow.student_id}
                  />
                  {!editRow.student_id && (
                    <p className="text-[10px] text-muted-foreground mt-0.5">No matched student — cannot save certificate name.</p>
                  )}
                </div>
                {editRow.source === 'submission' && editRow.submission_id && (
                  <div>
                    <label className="text-xs text-muted-foreground">Payment proof</label>
                    <div className="flex items-center gap-2 mt-1">
                      {editRow.proof_url ? (
                        <button
                          type="button"
                          className="text-xs text-primary underline"
                          onClick={() => {
                            setLightboxCtx({ submissionId: editRow.submission_id!, branchId: editRow.branch_id || '' });
                            setLightboxUrl(editRow.proof_url);
                          }}
                        >
                          View current proof
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">No proof uploaded</span>
                      )}
                      <input
                        id="edit-row-proof-reupload-input"
                        type="file"
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file || !editRow?.submission_id) return;
                          setEditProofBusy(true);
                          try {
                            const newUrl = await adminReplaceGradingSubmissionProof(
                              editRow.submission_id,
                              file,
                              editRow.branch_id || '',
                            );
                            toast.success('Payment proof replaced');
                            setEditRow({ ...editRow, proof_url: newUrl });
                            qc.invalidateQueries({ queryKey: ['public-grading-list'] });
                          } catch (err: any) {
                            toast.error(err?.message || 'Failed to reupload payment proof');
                          } finally {
                            setEditProofBusy(false);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        disabled={editProofBusy}
                        onClick={() => document.getElementById('edit-row-proof-reupload-input')?.click()}
                        title="Reupload payment proof"
                      >
                        <Upload className="h-3.5 w-3.5 mr-1" />
                        {editProofBusy ? 'Uploading…' : (editRow.proof_url ? 'Reupload' : 'Upload')}
                      </Button>
                    </div>
                  </div>
                )}
                {editRow.source === 'registration' && (
                  <div className="rounded-md border p-2 space-y-2">
                    <label className="text-xs text-muted-foreground">Student on this entry</label>
                    <p className="text-xs font-medium">
                      {pickedStudent ? `${pickedStudent.label} (will be moved on save)` : (editRow.student_name || 'Not matched')}
                    </p>
                    <Input
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search name, student number or email"
                      className="h-8 text-xs"
                    />
                    {studentResults.length > 0 && (
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {studentResults.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            className="w-full text-left text-xs rounded px-2 py-1 hover:bg-muted"
                            onClick={() => {
                              setPickedStudent({ id: s.id, label: s.full_name });
                              setStudentSearch('');
                            }}
                          >
                            {s.full_name}
                            <span className="text-muted-foreground">
                              {' '}· {s.student_number || '—'} · {s.date_of_birth ? formatDate(s.date_of_birth) : 'no DOB'} · {s.branch_id || '—'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setShowCreateStudent((v) => !v)}
                    >
                      {showCreateStudent ? 'Cancel new student' : 'Create new student'}
                    </Button>
                    {showCreateStudent && (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-2 gap-1.5">
                          <Input
                            className="h-8 text-xs"
                            placeholder="First name"
                            value={newStudent.first_name}
                            onChange={(e) => setNewStudent((f) => ({ ...f, first_name: e.target.value.toUpperCase() }))}
                          />
                          <Input
                            className="h-8 text-xs"
                            placeholder="Last name"
                            value={newStudent.last_name}
                            onChange={(e) => setNewStudent((f) => ({ ...f, last_name: e.target.value.toUpperCase() }))}
                          />
                        </div>
                        <Select value={newStudent.branch_id} onValueChange={(v) => setNewStudent((f) => ({ ...f, branch_id: v }))}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Branch" /></SelectTrigger>
                          <SelectContent>
                            {publicBranches.map((b) => (
                              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Input
                            className="h-8 text-xs"
                            placeholder="Belt"
                            value={newStudent.current_belt}
                            onChange={(e) => setNewStudent((f) => ({ ...f, current_belt: e.target.value }))}
                          />
                          <Input
                            className="h-8 text-xs"
                            placeholder="Date of birth (DD/MM/YYYY)"
                            value={newStudent.date_of_birth}
                            onChange={(e) => setNewStudent((f) => ({ ...f, date_of_birth: e.target.value }))}
                          />
                        </div>
                        <Input
                          className="h-8 text-xs"
                          placeholder="Email"
                          value={newStudent.email}
                          onChange={(e) => setNewStudent((f) => ({ ...f, email: e.target.value }))}
                        />
                        <Button size="sm" className="h-7 text-xs" onClick={handleCreateStudentForRow} disabled={creatingStudent}>
                          {creatingStudent ? 'Creating…' : 'Create and use'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <label className="text-xs text-muted-foreground">Branch</label>
                  <Select value={editForm.branch_id} onValueChange={(v) => setEditForm((f) => ({ ...f, branch_id: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                    <SelectContent>
                      {publicBranches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Result</label>
                  <Select
                    value={editForm.result}
                    onValueChange={(v) => setEditForm((f) => ({ ...f, result: v === '__clear__' ? '' : v }))}
                    disabled={!resultEditableFor(editRow?.grading_date)}
                  >
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="double">Double</SelectItem>
                      <SelectItem value="pass">Pass</SelectItem>
                      <SelectItem value="fail">Fail</SelectItem>
                      <SelectItem value="confirmed">Confirmed</SelectItem>
                      <SelectItem value="__clear__">—</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground">Remark</label>
                  <Select
                    value={editForm.remark}
                    onValueChange={(v) => setEditForm((f) => ({ ...f, remark: v === '__clear__' ? '' : v }))}
                  >
                    <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                    <SelectContent>
                      {remarkOptionsFor(editRow?.remark).map((o) => (
                        <SelectItem key={o} value={o}>{o}</SelectItem>
                      ))}
                      <SelectItem value="__clear__">—</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
              {renderEditDatePicker(() => setEditForm((f) => ({ ...f, slot_id: '' })))}
              <div>
                <label className="text-xs text-muted-foreground">Slot</label>
                <Select value={editForm.slot_id} onValueChange={(v) => setEditForm((f) => ({ ...f, slot_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select slot" /></SelectTrigger>
                  <SelectContent>
                    {editRowSlots.map((s) => {
                      const fallback = `${formatDate(s.grading_date)} ${s.start_time?.slice(0, 5) || ''} · ${s.branch_name}`;
                      return (
                        <SelectItem key={s.id} value={s.id}>{staffSlotLabel(s, fallback)}</SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)}>Cancel</Button>
            <Button onClick={handleRowEditSave} disabled={savingEdit}>{savingEdit ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mass edit dialog */}
      <Dialog open={massEditOpen} onOpenChange={setMassEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mass edit ({selectedRows.length})</DialogTitle>
            <DialogDescription>Toggle fields to apply changes to all selected rows.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={massForm.changeResult}
                  onCheckedChange={(v) => setMassForm((f) => ({ ...f, changeResult: !!v }))}
                />
                Result
              </label>
              {massForm.changeResult && (
                <Select value={massForm.result} onValueChange={(v) => setMassForm((f) => ({ ...f, result: v === '__clear__' ? '' : v }))}>
                  <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="double">Double</SelectItem>
                    <SelectItem value="pass">Pass</SelectItem>
                    <SelectItem value="fail">Fail</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="__clear__">—</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={massForm.changeSlot}
                  onCheckedChange={(v) => setMassForm((f) => ({ ...f, changeSlot: !!v }))}
                />
                Slot
              </label>
              {massForm.changeSlot && (
                <Select value={massForm.slot_id} onValueChange={(v) => setMassForm((f) => ({ ...f, slot_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select slot" /></SelectTrigger>
                  <SelectContent>
                    {massCommonDate ? (
                      massEditSlots.map((s) => {
                        const fallback = `${formatDate(s.grading_date)} ${s.start_time?.slice(0, 5) || ''} · ${s.branch_name}`;
                        return (
                          <SelectItem key={s.id} value={s.id}>{staffSlotLabel(s, fallback)}</SelectItem>
                        );
                      })
                    ) : (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">Select rows with the same date.</div>
                    )}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={massForm.changeBranch}
                  onCheckedChange={(v) => setMassForm((f) => ({ ...f, changeBranch: !!v }))}
                />
                Branch
              </label>
              {massForm.changeBranch && (
                <Select value={massForm.branch_id} onValueChange={(v) => setMassForm((f) => ({ ...f, branch_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                  <SelectContent>
                    {publicBranches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={massForm.changeRemark}
                  onCheckedChange={(v) => setMassForm((f) => ({ ...f, changeRemark: !!v }))}
                />
                Remark
              </label>
              {massForm.changeRemark && (
                <Select value={massForm.remark} onValueChange={(v) => setMassForm((f) => ({ ...f, remark: v === '__clear__' ? '' : v }))}>
                  <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    {REMARK_OPTIONS.map((o) => (
                      <SelectItem key={o} value={o}>{o}</SelectItem>
                    ))}
                    <SelectItem value="__clear__">—</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMassEditOpen(false)}>Cancel</Button>
            <Button
              onClick={handleMassEditApply}
              disabled={
                savingMass ||
                (!massForm.changeResult && !massForm.changeSlot && !massForm.changeBranch && !massForm.changeRemark)
              }
            >
              {savingMass ? 'Applying…' : 'Apply'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

const POOMSAE_OPTIONS = [
  'Introductory Poomsae',
  'Preliminary Poomsae',
  'Taegeuk 1',
  'Taegeuk 2',
  'Taegeuk 3',
  'Taegeuk 4',
  'Taegeuk 5',
  'Taegeuk 6',
  'Taegeuk 7',
  'Taegeuk 8',
  'Koryo',
  'Keumgang',
  'Taebaek',
  'Pyongwon',
  'Sipjin',
  'Jitae',
  'Chonkwon',
  'Hansu',
];

const POOMSAE_CLEAR = '__clear__';

const CompetitionsTab: React.FC<{
  branchFilter: string;
  lockedBranch?: string;
  canDelete?: boolean;
  canEdit?: boolean;
  verifiedBy: string;
  drillNonce?: number;
  drillPendingOnly?: boolean;
  onRequestDelete?: (id: string, studentName: string) => void;
}> = ({ branchFilter, lockedBranch, canDelete, canEdit, verifiedBy, drillNonce, drillPendingOnly, onRequestDelete }) => {
  const { data: compFlags } = useSubmissionFlags('competition');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [refundInvoiceId, setRefundInvoiceId] = useState<string | null>(null);
  const qc = useQueryClient();
  // NOTE: the RPC filters on branch **id** while we hold branch **names**, so
  // fetch every branch and filter client-side.
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['public-competition-list', 'v2-dob'],
    queryFn: () => getPublicCompetitionList(null),
  });
  const { data: tshirtSizes = {} } = useQuery({
    queryKey: ['public-competition-list', 'tshirt-sizes'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_competition_tshirt_sizes' as any);
      if (error) throw error;
      const m: Record<string, string> = {};
      ((data || []) as any[]).forEach((x) => { m[x.submission_id] = x.tshirt_size; });
      return m;
    },
  });

  const { data: events = [] } = useQuery({
    queryKey: ['competition-events-filter'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('competition_events')
        .select('id, name, is_active, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  // Sort: active events first (newest active = "current"), then inactive by newest
  const sortedEvents = React.useMemo(() => {
    const active = (events as any[]).filter((e) => e.is_active);
    const inactive = (events as any[]).filter((e) => !e.is_active);
    return [...active, ...inactive];
  }, [events]);

  const [eventFilter, setEventFilter] = useState<string>('');
  const [localBranchFilter, setLocalBranchFilter] = useState<string>(lockedBranch || 'all');
  const [paidFilter, setPaidFilter] = useState<'all' | 'pending' | 'paid' | 'rejected' | 'cancelled_refunded'>('all');
  // Filters coming from the Summary tab drill-through
  useEffect(() => {
    setLocalBranchFilter(lockedBranch || branchFilter || 'all');
    if (drillPendingOnly) {
      setPaidFilter('pending');
      setEventFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchFilter, lockedBranch, drillNonce, drillPendingOnly]);

  useEffect(() => {
    if (!eventFilter && sortedEvents.length > 0) {
      setEventFilter(sortedEvents[0].id);
    }
  }, [sortedEvents, eventFilter]);

  const branchOptionsLocal = React.useMemo(() => {
    const set = new Set<string>();
    (rows as PublicCompetitionListRow[]).forEach((r) => {
      if (r.branch_name) set.add(r.branch_name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const { data: branchesForColor = [] } = useQuery({
    queryKey: ['branches-for-competition-color'],
    queryFn: getBranches,
    staleTime: 5 * 60_000,
  });
  const branchColorMap = React.useMemo(() => {
    const m = new Map<string, string>();
    branchesForColor.forEach((b: any) => {
      m.set(b.id, convertTailwindColorToHex(b.color || '#6b7280'));
    });
    return m;
  }, [branchesForColor]);


  const [preview, setPreview] = useState<{ url: string | null; title: string; kind?: 'certificate' | 'proof' | 'photo'; submissionId?: string; branchId?: string } | null>(null);
  const [previewRotation, setPreviewRotation] = useState(0);
  const [reuploadBusy, setReuploadBusy] = useState(false);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [gradingCardDialog, setGradingCardDialog] = useState<{ row: PublicCompetitionListRow; pendingVerify: boolean } | null>(null);
  const [registeredFilter, setRegisteredFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceView, setInvoiceView] = useState<{ id: string; number?: string | null } | null>(null);

  const displayRows = React.useMemo(() => {
    return [...(rows as PublicCompetitionListRow[])]
      .filter((r) => eventFilter === 'all' || !eventFilter || r.event_id === eventFilter)
      .filter((r) => localBranchFilter === 'all' || (r.branch_name || '') === localBranchFilter)
      .filter((r) => registeredFilter === 'all' || (registeredFilter === 'yes' ? r.registered : !r.registered))
      .filter((r) => {
        if (paidFilter === 'all') return true;
        if (paidFilter === 'paid') return r.paid_status === 'paid';
        if (paidFilter === 'rejected') return r.paid_status === 'rejected';
        if (paidFilter === 'cancelled_refunded') return r.paid_status === 'cancelled_refunded';
        return r.paid_status !== 'paid' && r.paid_status !== 'rejected' && r.paid_status !== 'cancelled_refunded';
      })
      .sort((a, b) => {
        const ta = a.competition_at ? new Date(a.competition_at).getTime() : Number.POSITIVE_INFINITY;
        const tb = b.competition_at ? new Date(b.competition_at).getTime() : Number.POSITIVE_INFINITY;
        if (ta !== tb) return ta - tb;
        return (a.student_name || '').localeCompare(b.student_name || '', undefined, { sensitivity: 'base' });
      })
      .flatMap((r) => {
        const productCats = r.category_names && r.category_names.length > 0 ? r.category_names : [];
        const extraCats = (r as any).extra_categories && (r as any).extra_categories.length > 0 ? (r as any).extra_categories as string[] : [];
        const merged = productCats.length > 0 ? productCats : extraCats;
        const cats = merged.length > 0 ? merged : [''];
        return cats.map((cat, idx) => ({
          r,
          cat,
          idx,
          branchColor: branchColorMap.get(r.branch_id) || '#6b7280',
        }));
      });
  }, [rows, eventFilter, localBranchFilter, registeredFilter, paidFilter, branchColorMap]);

  const registeredMutation = useMutation({
    mutationFn: ({ id, registered }: { id: string; registered: boolean }) =>
      setCompetitionRegistered(id, registered),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['public-competition-list'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Failed to update registered'),
  });


  const doVerify = async (submissionId: string) => {
    setVerifyingId(submissionId);
    try {
      await verifyCompetitionSubmission(submissionId, verifiedBy);
      toast.success('Marked as verified');
      const auto = await tryAutoImport(() => importCompetitionSubmission(submissionId, verifiedBy));
      if (auto.imported) toast.success('Imported as invoice');
      else if (auto.error) toast.error(`Verified, but import failed: ${auto.error}`);
      qc.invalidateQueries({ queryKey: ['public-competition-list'] });
      qc.invalidateQueries({ queryKey: ['pending-competition-submissions'] });
      qc.invalidateQueries({ queryKey: ['pending-competition-submissions-count'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to verify');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleVerify = async (submissionId: string) => {
    const row = (rows as PublicCompetitionListRow[]).find((x) => x.submission_id === submissionId);
    if (row && (row.grading_card_urls?.length ?? 0) === 0) {
      setGradingCardDialog({ row, pendingVerify: true });
      return;
    }
    await doVerify(submissionId);
  };



  const handleReject = async () => {
    if (!rejectingId) return;
    setBusy(true);
    try {
      await rejectCompetitionSubmission(rejectingId, rejectReason.trim() || 'Rejected', verifiedBy);
      toast.success('Submission rejected');
      setRejectingId(null);
      setRejectReason('');
      qc.invalidateQueries({ queryKey: ['public-competition-list'] });
      qc.invalidateQueries({ queryKey: ['pending-competition-submissions'] });
      qc.invalidateQueries({ queryKey: ['pending-competition-submissions-count'] });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to reject');
    } finally {
      setBusy(false);
    }
  };

  const poomsaeMutation = useMutation({
    mutationFn: ({ id, p1, p2 }: { id: string; p1: string | null; p2: string | null }) =>
      updateCompetitionPoomsae(id, p1, p2),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['public-competition-list'] });
      toast.success('Poomsae updated');
    },
    onError: (e: any) => toast.error(e?.message || 'Failed to update poomsae'),
  });

  const scheduleMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { competition_at?: string | null; reporting_at?: string | null; court?: string | null } }) =>
      updateCompetitionSchedule(id, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['public-competition-list'] });
      toast.success('Saved');
    },
    onError: (e: any) => toast.error(e?.message || 'Failed to save'),
  });

  // Convert ISO timestamp <-> "YYYY-MM-DDTHH:mm" for <input type="datetime-local">
  const toLocalInput = (iso: string | null): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const fromLocalInput = (s: string): string | null => {
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d.toISOString();
  };

  const DateTimeCell: React.FC<{
    id: string;
    field: 'competition_at' | 'reporting_at';
    value: string | null;
  }> = ({ id, field, value }) => {
    const initial = toLocalInput(value);
    const [local, setLocal] = useState(initial);
    useEffect(() => { setLocal(toLocalInput(value)); }, [value]);
    return (
      <Input
        type="datetime-local"
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => {
          const next = fromLocalInput(local);
          if (next === value) return;
          const patch: { competition_at?: string | null; reporting_at?: string | null } = { [field]: next };
          if (field === 'competition_at') {
            // Always recalculate reporting = competition - 1h30m (null if cleared)
            patch.reporting_at = next
              ? new Date(new Date(next).getTime() - 90 * 60 * 1000).toISOString()
              : null;
          }
          scheduleMutation.mutate({ id, patch });
        }}
        className="h-7 text-[11px] w-[150px] px-1"
      />
    );
  };

  const CourtCell: React.FC<{ id: string; value: string | null }> = ({ id, value }) => {
    const [local, setLocal] = useState(value ?? '');
    useEffect(() => { setLocal(value ?? ''); }, [value]);
    return (
      <Input
        value={local}
        maxLength={4}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={() => {
          const next = local.trim() === '' ? null : local.trim();
          if ((next ?? '') === (value ?? '')) return;
          scheduleMutation.mutate({ id, patch: { court: next } });
        }}
        placeholder="—"
        className="h-7 text-[11px] w-[42px] px-1"
      />
    );
  };

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (rows.length === 0) return <div className="text-sm text-muted-foreground">No competition registrations yet.</div>;

  const renderPoomsae = (value: string | null, onChange: (v: string | null) => void) => (
    <Select
      value={value ?? ''}
      onValueChange={(v) => onChange(v === POOMSAE_CLEAR ? null : v)}
    >
      <SelectTrigger className="h-7 text-[11px] min-w-[112px] w-[112px]">
        <SelectValue placeholder="—" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={POOMSAE_CLEAR}>—</SelectItem>
        {POOMSAE_OPTIONS.map((o) => (
          <SelectItem key={o} value={o} className="text-xs">{o}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const Thumb: React.FC<{
    url: string | null;
    title: string;
    kind?: 'certificate' | 'grading-card' | 'proof' | 'photo';
    submissionId?: string;
    branchId?: string;
    row?: PublicCompetitionListRow;
  }> = ({ url, title, kind, submissionId, branchId, row }) => {
    if (!url) {
      if (kind === 'certificate' && submissionId && branchId) {
        return (
          <button
            type="button"
            onClick={() => setPreview({ url: null, title, kind, submissionId, branchId })}
            className="text-amber-600 hover:text-amber-700"
            title="Upload certificate"
          >
            <Upload className="h-4 w-4" />
          </button>
        );
      }
      if (kind === 'photo' && submissionId && branchId) {
        return (
          <button
            type="button"
            onClick={() => setPreview({ url: null, title, kind, submissionId, branchId })}
            className="text-amber-600 hover:text-amber-700"
            title="Upload photo"
          >
            <Upload className="h-4 w-4" />
          </button>
        );
      }
      if (kind === 'grading-card' && submissionId && row) {
        return (
          <button
            type="button"
            onClick={() => setGradingCardDialog({ row, pendingVerify: false })}
            className="text-amber-600 hover:text-amber-700"
            title="Upload grading card"
          >
            <IdCard className="h-4 w-4" />
          </button>
        );
      }
      return <span className="text-xs text-muted-foreground">—</span>;
    }
    return (
      <button
        type="button"
        onClick={() => setPreview({ url, title, kind: kind === 'certificate' ? 'certificate' : kind === 'proof' ? 'proof' : kind === 'photo' ? 'photo' : undefined, submissionId, branchId })}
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



  const handlePrintPdf = () => {
    const eventName =
      eventFilter && eventFilter !== 'all'
        ? sortedEvents.find((e: any) => e.id === eventFilter)?.name || 'All events'
        : 'All events';
    const branchLabel = localBranchFilter === 'all' ? 'All branches' : localBranchFilter;
    const printRows = [...(rows as PublicCompetitionListRow[])]
      .filter((r) => eventFilter === 'all' || !eventFilter || r.event_id === eventFilter)
      .filter((r) => localBranchFilter === 'all' || (r.branch_name || '') === localBranchFilter)
      .filter((r) => registeredFilter === 'all' || (registeredFilter === 'yes' ? r.registered : !r.registered))
      .sort((a, b) => {
        const ta = a.competition_at ? new Date(a.competition_at).getTime() : Number.POSITIVE_INFINITY;
        const tb = b.competition_at ? new Date(b.competition_at).getTime() : Number.POSITIVE_INFINITY;
        if (ta !== tb) return ta - tb;
        return (a.student_name || '').localeCompare(b.student_name || '', undefined, { sensitivity: 'base' });
      })
      .flatMap((r) => {
        const productCats = r.category_names && r.category_names.length > 0 ? r.category_names : [];
        const extraCats = (r as any).extra_categories && (r as any).extra_categories.length > 0 ? (r as any).extra_categories as string[] : [];
        const merged = productCats.length > 0 ? productCats : extraCats;
        const cats = merged.length > 0 ? merged : [''];
        return cats.map((cat) => ({
          branch_name: r.branch_name,
          student_name: r.student_name,
          current_belt: r.current_belt,
          category: cat || null,
          poomsae_1: r.poomsae_1,
          poomsae_2: r.poomsae_2,
          competition_at: r.competition_at,
          reporting_at: r.reporting_at,
          court: r.court,
        }));
      });
    generateCompetitionPrintPDF({ rows: printRows, eventName, branchName: branchLabel });
  };

  const handlePrintReport = () => {
    const eventName =
      eventFilter && eventFilter !== 'all'
        ? sortedEvents.find((e: any) => e.id === eventFilter)?.name || 'All events'
        : 'All events';
    const reportRows = (rows as PublicCompetitionListRow[])
      .filter((r) => eventFilter === 'all' || !eventFilter || r.event_id === eventFilter)
      .filter((r) => localBranchFilter === 'all' || (r.branch_name || '') === localBranchFilter)
      .filter((r) => registeredFilter === 'all' || (registeredFilter === 'yes' ? r.registered : !r.registered))
      .map((r) => ({
        branch_name: r.branch_name,
        student_name: r.student_name,
        amount: r.amount,
        paid: r.paid_status === 'paid',
      }));
    generateCompetitionPaymentReportPDF({ rows: reportRows, eventName });
  };


  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-lg font-semibold">Competitions</h2>
          {sortedEvents.length > 0 && (
            <Select value={eventFilter || 'all'} onValueChange={setEventFilter}>
              <SelectTrigger className="h-8 text-xs w-[220px]">
                <SelectValue placeholder="Filter event" />
              </SelectTrigger>
              <SelectContent>
                {sortedEvents.map((e: any) => (
                  <SelectItem key={e.id} value={e.id} className="text-xs">{e.name}</SelectItem>
                ))}
                <SelectItem value="all" className="text-xs">All events</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select value={localBranchFilter} onValueChange={setLocalBranchFilter} disabled={!!lockedBranch}>
            <SelectTrigger className="h-8 text-xs w-[180px]">
              <SelectValue placeholder="All branches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All branches</SelectItem>
              {branchOptionsLocal.map((b) => (
                <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={paidFilter} onValueChange={(v) => setPaidFilter(v as any)}>
            <SelectTrigger className="h-8 text-xs w-[160px]">
              <SelectValue placeholder="Payment status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All statuses</SelectItem>
              <SelectItem value="pending" className="text-xs">Pending verification</SelectItem>
              <SelectItem value="paid" className="text-xs">Paid &amp; Verified</SelectItem>
              <SelectItem value="cancelled_refunded" className="text-xs">Cancelled &amp; Refunded</SelectItem>
              <SelectItem value="rejected" className="text-xs">Rejected</SelectItem>
            </SelectContent>
          </Select>
          {canDelete && (
            <Select value={registeredFilter} onValueChange={(v) => setRegisteredFilter(v as any)}>
              <SelectTrigger className="h-8 text-xs w-[150px]">
                <SelectValue placeholder="Registered" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All (registered)</SelectItem>
                <SelectItem value="yes" className="text-xs">Registered</SelectItem>
                <SelectItem value="no" className="text-xs">Not registered</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handlePrintPdf} disabled={rows.length === 0}>
            <Printer className="h-3.5 w-3.5 mr-1" /> Print
          </Button>
          {canDelete && (
            <Button variant="outline" size="sm" onClick={handlePrintReport} disabled={rows.length === 0}>
              <Printer className="h-3.5 w-3.5 mr-1" /> Print Report
            </Button>
          )}
          {canEdit && (
            <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings className="h-3.5 w-3.5 mr-1" /> Events
            </Button>
          )}
        </div>
      </div>


      <CompetitionEventsSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <div className="access-list-shell">
      <div className="access-list-wide overflow-x-auto">
        <Table className="access-list-table">
          <TableHeader>
            <TableRow>
              <TableHead className="h-7 px-2 text-[11px]">Competition</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Reporting</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Court</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Branch</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Student</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Age</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Belt</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Categories</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Status</TableHead>
              <TableHead className="h-7 px-2 text-[11px] text-right">Amount</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Poomsae 1</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Poomsae 2</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Cert</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Grading Card</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Photo</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Proof</TableHead>
              <TableHead className="h-7 px-2 text-[11px]">Docs</TableHead>
              {canDelete && <TableHead className="h-7 px-2 text-[11px]">Registered</TableHead>}
              <TableHead className="h-7 px-2 text-[11px]">Actions</TableHead>
              {canDelete && <TableHead className="h-7 px-2 text-[11px] w-8" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayRows.map(({ r, cat, idx, branchColor }) => (
              <TableRow
                key={`${r.submission_id}__${idx}`}
                style={{ borderLeft: `4px solid ${branchColor}` }}
              >
                <TableCell className="px-2 py-1">
                  <DateTimeCell id={r.submission_id} field="competition_at" value={r.competition_at} />
                </TableCell>
                <TableCell className="px-2 py-1">
                  <DateTimeCell id={r.submission_id} field="reporting_at" value={r.reporting_at} />
                </TableCell>
                <TableCell className="px-2 py-1">
                  <CourtCell id={r.submission_id} value={r.court} />
                </TableCell>
                <TableCell
                  className="text-xs px-2 py-1 font-medium"
                  style={{ backgroundColor: `${branchColor}22` }}
                >
                  {r.branch_name || '—'}
                </TableCell>
                <TableCell className="text-xs px-2 py-1 font-medium">
                  <StudentNameButton name={r.student_name} studentId={r.matched_student_id} onOpen={setProfileId} />
                  <SubmissionFlagBadges flag={compFlags?.[r.submission_id]} />
                  {r.matched_invoice_id && (
                    <div className="text-[10px]">
                      <InvoiceNumberButton
                        invoiceId={r.matched_invoice_id}
                        invoiceNumber={r.invoice_number}
                        onOpen={(id, num) => setInvoiceView({ id, number: num })}
                      />
                    </div>
                  )}
                  {r.gender && (
                    <div className="text-[10px] uppercase text-muted-foreground">{r.gender}</div>
                  )}
                </TableCell>
                <TableCell className="text-xs px-2 py-1 tabular-nums">
                  {(() => {
                    const dob = r.date_of_birth;
                    if (!dob) return '—';
                    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob));
                    if (!m) return '—';
                    const y = parseInt(m[1], 10);
                    if (!y) return '—';
                    return new Date().getFullYear() - y;
                  })()}
                </TableCell>
                <TableCell className="text-xs px-2 py-1">
                  {r.current_belt || '—'}
                  {tshirtSizes[r.submission_id] && (
                    <div className="text-[10px] text-muted-foreground">Tee {tshirtSizes[r.submission_id]}</div>
                  )}
                </TableCell>
                <TableCell className="text-xs px-2 py-1">
                  <div className="text-[11px] leading-tight break-words min-w-0">
                    {cat ? cat.replace(/Singapore Open Poomsae — Category: /, '') : '—'}
                  </div>
                </TableCell>
                <TableCell className="px-2 py-1">
                  <StatusBadge status={r.paid_status === 'cancelled_refunded' ? 'cancelled_refunded' : (r.invoice_status || r.status || r.paid_status)} />
                </TableCell>
                <TableCell className="text-xs px-2 py-1 text-right">
                  {r.amount != null ? formatCurrency(Number(r.amount)) : '—'}
                </TableCell>
                <TableCell className="px-2 py-1">
                  {renderPoomsae(r.poomsae_1, (v) =>
                    poomsaeMutation.mutate({ id: r.submission_id, p1: v, p2: r.poomsae_2 }),
                  )}
                </TableCell>
                <TableCell className="px-2 py-1">
                  {renderPoomsae(r.poomsae_2, (v) =>
                    poomsaeMutation.mutate({ id: r.submission_id, p1: r.poomsae_1, p2: v }),
                  )}
                </TableCell>
                <TableCell className="px-2 py-1">
                  <Thumb url={r.certificate_url} title={`${r.student_name} — Certificate`} kind="certificate" submissionId={r.submission_id} branchId={r.branch_id} />
                </TableCell>
                <TableCell className="px-2 py-1">
                  {r.grading_card_urls && r.grading_card_urls.length > 0 ? (
                    <button
                      type="button"
                      title={`Grading card file 1${r.grading_card_urls.length > 1 ? ` of ${r.grading_card_urls.length}` : ''} — click to manage`}
                      onClick={() => setGradingCardDialog({ row: r, pendingVerify: false })}
                      className="relative block h-10 w-10 overflow-hidden rounded border bg-muted/30 hover:opacity-80"
                    >
                      {isPdfUrl(r.grading_card_urls[0]) ? (
                        <span className="flex h-full w-full items-center justify-center text-green-700">
                          <FileText className="h-4 w-4" />
                        </span>
                      ) : (
                        <SignedImage
                          src={r.grading_card_urls[0]}
                          className="h-full w-full object-cover"
                          alt={`${r.student_name} — Grading card file 1`}
                          fallback={<span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">…</span>}
                        />
                      )}
                      {r.grading_card_urls.length > 1 && (
                        <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1 text-[8px] leading-3 text-primary-foreground">
                          {r.grading_card_urls.length}
                        </span>
                      )}
                    </button>
                  ) : (
                    <Thumb url={null} title={`${r.student_name} — Grading Card`} kind="grading-card" submissionId={r.submission_id} row={r} />
                  )}
                </TableCell>
                <TableCell className="px-2 py-1">
                  <Thumb url={r.photo_url} title={`${r.student_name} — Photo`} kind="photo" submissionId={r.submission_id} branchId={r.branch_id} />
                </TableCell>
                <TableCell className="px-2 py-1">
                  <Thumb url={r.proof_url} title={`${r.student_name} — Payment Proof`} kind="proof" submissionId={r.submission_id} branchId={r.branch_id} />
                </TableCell>
                <TableCell className="px-2 py-1">
                  <div className="flex items-center gap-1">
                    {r.signature_url ? (
                      <button type="button" title="Signature" onClick={() => setPreview({ url: r.signature_url!, title: `${r.student_name} — Signature` })} className="text-green-700">
                        <PenLine className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {r.indemnity_form_url ? (
                      <button type="button" title="Indemnity form" onClick={() => setPreview({ url: r.indemnity_form_url!, title: `${r.student_name} — Indemnity` })} className="text-green-700">
                        <FileText className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {r.passport_url ? (
                      <button type="button" title="Passport" onClick={() => setPreview({ url: r.passport_url!, title: `${r.student_name} — Passport` })} className="text-green-700">
                        <IdCard className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {!r.signature_url && !r.indemnity_form_url && !r.passport_url && (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </div>
                </TableCell>
                {canDelete && (
                  <TableCell className="px-2 py-1">
                    {idx === 0 ? (
                      <Checkbox
                        checked={!!r.registered}
                        onCheckedChange={(v) =>
                          registeredMutation.mutate({ id: r.submission_id, registered: !!v })
                        }
                      />
                    ) : null}
                  </TableCell>
                )}
                <TableCell className="px-2 py-1">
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
                    {r.paid_status === 'pending verification' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleVerify(r.submission_id)}
                          disabled={verifyingId === r.submission_id}
                          className="text-green-600 hover:text-green-800 disabled:opacity-50"
                          title="Verify"
                        >
                          <CheckCircle className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setRejectingId(r.submission_id); setRejectReason(''); }}
                          className="text-red-600 hover:text-red-800"
                          title="Reject"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </>
                    ) : null}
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
                    {!canEdit && r.paid_status !== 'pending verification' && !r.matched_invoice_id && (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </div>
                </TableCell>

                {canDelete && (
                  <TableCell className="px-2 py-1">
                    <button
                      type="button"
                      onClick={() => onRequestDelete?.(r.submission_id, r.student_name)}
                      className="text-red-600 hover:text-red-800"
                      title="Delete row"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="access-list-compact space-y-2">
        {displayRows.map(({ r, cat, idx, branchColor }) => {
          const age = (() => {
            const dob = r.date_of_birth;
            if (!dob) return '—';
            const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob));
            if (!m) return '—';
            const y = parseInt(m[1], 10);
            if (!y) return '—';
            return new Date().getFullYear() - y;
          })();
          return (
            <div
              key={`mobile-${r.submission_id}__${idx}`}
              className="rounded-md border bg-card p-3 space-y-3"
              style={{ borderLeft: `4px solid ${branchColor}` }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 break-words text-sm font-semibold">
                  <StudentNameButton name={r.student_name} studentId={r.matched_student_id} onOpen={setProfileId} />
                  <SubmissionFlagBadges flag={compFlags?.[r.submission_id]} />
                  <div className="mt-1 text-xs font-normal text-muted-foreground">{r.branch_name || '—'} · {r.current_belt || '—'}{tshirtSizes[r.submission_id] ? ` · Tee ${tshirtSizes[r.submission_id]}` : ''}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold tabular-nums">{r.amount != null ? formatCurrency(Number(r.amount)) : '—'}</span>
                  <StatusBadge status={r.paid_status === 'cancelled_refunded' ? 'cancelled_refunded' : (r.invoice_status || r.status || r.paid_status)} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                <DateTimeCell id={r.submission_id} field="competition_at" value={r.competition_at} />
                <DateTimeCell id={r.submission_id} field="reporting_at" value={r.reporting_at} />
                <CourtCell id={r.submission_id} value={r.court} />
                {r.matched_invoice_id && (
                  <InvoiceNumberButton invoiceId={r.matched_invoice_id} invoiceNumber={r.invoice_number} onOpen={(id, num) => setInvoiceView({ id, number: num })} />
                )}
                <span className="text-xs tabular-nums">{age}</span>
                <span className="text-[11px] leading-tight break-words min-w-0">
                  {cat ? cat.replace(/Singapore Open Poomsae — Category: /, '') : '—'}
                </span>
                {renderPoomsae(r.poomsae_1, (v) =>
                  poomsaeMutation.mutate({ id: r.submission_id, p1: v, p2: r.poomsae_2 }),
                )}
                {renderPoomsae(r.poomsae_2, (v) =>
                  poomsaeMutation.mutate({ id: r.submission_id, p1: r.poomsae_1, p2: v }),
                )}
                <Thumb url={r.certificate_url} title={`${r.student_name} — Certificate`} kind="certificate" submissionId={r.submission_id} branchId={r.branch_id} />
                {r.grading_card_urls && r.grading_card_urls.length > 0 ? (
                  <button
                    type="button"
                    title={`Grading card file 1${r.grading_card_urls.length > 1 ? ` of ${r.grading_card_urls.length}` : ''} — click to manage`}
                    onClick={() => setGradingCardDialog({ row: r, pendingVerify: false })}
                    className="relative block h-10 w-10 overflow-hidden rounded border bg-muted/30 hover:opacity-80"
                  >
                    {isPdfUrl(r.grading_card_urls[0]) ? (
                      <span className="flex h-full w-full items-center justify-center text-green-700">
                        <FileText className="h-4 w-4" />
                      </span>
                    ) : (
                      <SignedImage
                        src={r.grading_card_urls[0]}
                        className="h-full w-full object-cover"
                        alt={`${r.student_name} — Grading card file 1`}
                        fallback={<span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">…</span>}
                      />
                    )}
                    {r.grading_card_urls.length > 1 && (
                      <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1 text-[8px] leading-3 text-primary-foreground">
                        {r.grading_card_urls.length}
                      </span>
                    )}
                  </button>
                ) : (
                  <Thumb url={null} title={`${r.student_name} — Grading Card`} kind="grading-card" submissionId={r.submission_id} row={r} />
                )}
                <Thumb url={r.photo_url} title={`${r.student_name} — Photo`} kind="photo" submissionId={r.submission_id} branchId={r.branch_id} />
                <Thumb url={r.proof_url} title={`${r.student_name} — Payment Proof`} kind="proof" submissionId={r.submission_id} branchId={r.branch_id} />
                <div className="flex items-center gap-1">
                  {r.signature_url ? (
                    <button type="button" title="Signature" onClick={() => setPreview({ url: r.signature_url!, title: `${r.student_name} — Signature` })} className="text-green-700">
                      <PenLine className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  {r.indemnity_form_url ? (
                    <button type="button" title="Indemnity form" onClick={() => setPreview({ url: r.indemnity_form_url!, title: `${r.student_name} — Indemnity` })} className="text-green-700">
                      <FileText className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  {r.passport_url ? (
                    <button type="button" title="Passport" onClick={() => setPreview({ url: r.passport_url!, title: `${r.student_name} — Passport` })} className="text-green-700">
                      <IdCard className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  {!r.signature_url && !r.indemnity_form_url && !r.passport_url && (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </div>
                {canDelete && idx === 0 && (
                  <Checkbox
                    checked={!!r.registered}
                    onCheckedChange={(v) =>
                      registeredMutation.mutate({ id: r.submission_id, registered: !!v })
                    }
                  />
                )}
                {canDelete && idx !== 0 && <span className="text-xs text-muted-foreground">—</span>}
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
                  {r.paid_status === 'pending verification' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleVerify(r.submission_id)}
                        disabled={verifyingId === r.submission_id}
                        className="text-green-600 hover:text-green-800 disabled:opacity-50"
                        title="Verify"
                      >
                        <CheckCircle className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRejectingId(r.submission_id); setRejectReason(''); }}
                        className="text-red-600 hover:text-red-800"
                        title="Reject"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </>
                  ) : null}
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
                  {!canEdit && r.paid_status !== 'pending verification' && !r.matched_invoice_id && (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onRequestDelete?.(r.submission_id, r.student_name)}
                    className="text-red-600 hover:text-red-800"
                    title="Delete row"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>




      <RefundAsCreditDialog
        publicMode
        invoiceId={refundInvoiceId}
        open={!!refundInvoiceId}
        onOpenChange={(o) => { if (!o) setRefundInvoiceId(null); }}
        onRefunded={() => qc.invalidateQueries({ queryKey: ['public-competition-list'] })}
      />

      {/* Reject dialog */}
      <Dialog open={!!rejectingId} onOpenChange={(o) => { if (!o) { setRejectingId(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm">Reject submission</DialogTitle>
          </DialogHeader>
          <Textarea
            placeholder="Reason (optional)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setRejectingId(null)}>Cancel</Button>
            <Button variant="destructive" size="sm" onClick={handleReject} disabled={busy}>Reject</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { setPreview(null); setPreviewRotation(0); } }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle className="text-sm">{preview?.title}</DialogTitle>
            <div className="flex items-center gap-1">
              {preview?.kind === 'certificate' && preview.submissionId && preview.branchId && (
                <>
                  <input
                    id="cert-reupload-input"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !preview?.submissionId || !preview?.branchId) return;
                      setReuploadBusy(true);
                      try {
                        const newUrl = await adminReplaceCompetitionSubmissionFile(
                          preview.submissionId,
                          'certificate',
                          file,
                          preview.branchId,
                        );
                        toast.success(preview.url ? 'Certificate replaced' : 'Certificate uploaded');
                        setPreview((p) => (p ? { ...p, url: newUrl } : p));
                        setPreviewRotation(0);
                        qc.invalidateQueries({ queryKey: ['public-competition-list'] });
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to reupload certificate');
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
                    onClick={() => document.getElementById('cert-reupload-input')?.click()}
                    title={preview.url ? 'Reupload certificate' : 'Upload certificate'}
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    {reuploadBusy ? 'Uploading…' : (preview.url ? 'Reupload' : 'Upload')}
                  </Button>

                </>
              )}
              {preview?.kind === 'proof' && preview.submissionId && preview.branchId && (
                <>
                  <input
                    id="comp-proof-reupload-input"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !preview?.submissionId || !preview?.branchId) return;
                      setReuploadBusy(true);
                      try {
                        const newUrl = await adminReplaceCompetitionSubmissionFile(
                          preview.submissionId,
                          'proof',
                          file,
                          preview.branchId,
                        );
                        toast.success('Payment proof replaced');
                        setPreview((p) => (p ? { ...p, url: newUrl } : p));
                        setPreviewRotation(0);
                        qc.invalidateQueries({ queryKey: ['public-competition-list'] });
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
                    onClick={() => document.getElementById('comp-proof-reupload-input')?.click()}
                    title="Reupload payment proof"
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    {reuploadBusy ? 'Uploading…' : 'Reupload'}
                  </Button>
                </>
              )}
              {preview?.kind === 'photo' && preview.submissionId && preview.branchId && (
                <>
                  <input
                    id="comp-photo-reupload-input"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !preview?.submissionId || !preview?.branchId) return;
                      setReuploadBusy(true);
                      try {
                        const newUrl = await adminReplaceCompetitionSubmissionFile(
                          preview.submissionId,
                          'photo',
                          file,
                          preview.branchId,
                        );
                        toast.success(preview.url ? 'Photo replaced' : 'Photo uploaded');
                        setPreview((p) => (p ? { ...p, url: newUrl } : p));
                        setPreviewRotation(0);
                        qc.invalidateQueries({ queryKey: ['public-competition-list'] });
                      } catch (err: any) {
                        toast.error(err?.message || 'Failed to reupload photo');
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
                    onClick={() => document.getElementById('comp-photo-reupload-input')?.click()}
                    title={preview.url ? 'Reupload photo' : 'Upload photo'}
                  >
                    <Upload className="h-4 w-4 mr-1" />
                    {reuploadBusy ? 'Uploading…' : (preview.url ? 'Reupload' : 'Upload')}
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
            <div className="flex items-center justify-center overflow-hidden min-h-[200px]">
              {preview.url ? (
                <SignedImage
                  src={preview.url}
                  className="max-w-full max-h-[80vh] h-auto object-contain rounded transition-transform"
                  alt={preview.title}
                  style={{ transform: `rotate(${previewRotation}deg)` }}
                />
              ) : (
                <div className="text-sm text-muted-foreground py-12">No file uploaded yet. Use the Upload button above.</div>
              )}
            </div>
          )}

        </DialogContent>
      </Dialog>

      <EditCompetitionSubmissionDialog
        submissionId={editingId}
        onClose={() => setEditingId(null)}
        onSaved={() => qc.invalidateQueries({ queryKey: ['public-competition-list'] })}
      />

      <GradingCardUploadDialog
        open={!!gradingCardDialog}
        onOpenChange={(o) => { if (!o) setGradingCardDialog(null); }}
        submissionId={gradingCardDialog?.row.submission_id || null}
        studentName={gradingCardDialog?.row.student_name}
        existingUrls={gradingCardDialog?.row.grading_card_urls || []}
        pendingVerify={gradingCardDialog?.pendingVerify || false}
        onUploaded={() => qc.invalidateQueries({ queryKey: ['public-competition-list'] })}
        onVerifyAfter={async () => {
          if (gradingCardDialog) await doVerify(gradingCardDialog.row.submission_id);
        }}
      />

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


export default PublicGradingList;
