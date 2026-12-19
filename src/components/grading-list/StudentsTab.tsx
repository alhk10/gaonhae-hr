/**
 * Students tab embedded in /access.
 * Public searchable student directory with enrolment, payment and credit info.
 * Unlocked staff can edit belt, branch and status (withdrawal excluded).
 */
import { classColor, classColorVar, classColorTint } from '@/utils/attendanceWeek';
import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Loader2, Search, Users, UserPlus, Merge, X, Plus, FilePlus, ExternalLink } from 'lucide-react';
import InvoiceDialog from '@/components/sales/InvoiceDialog';
import { createAccessInvoice } from '@/services/invoiceService';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import MembershipBadge from './MembershipBadge';
import { listMemberships, membershipIsPaid } from '@/services/membershipService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { formatDate, toISODate } from '@/utils/dateFormat';
import { formatCurrency } from '@/utils/currencyUtils';
import { useAuth } from '@/contexts/AuthContext';
import StatusBadge, { normalizeStatus } from './StatusBadge';
import {
  getPublicStudentDirectory,
  adminUpdateStudentBasic,
  getStudentContacts,
  setStudentEmployee,
  type PublicStudentDirectoryRow,
} from '@/services/studentDirectoryService';
import { getPublicBranches } from '@/services/gradingPaymentSubmissionService';
import { BELT_LEVELS_ARRAY } from '@/constants/beltLevels';
const sortByName = <T extends { first_name?: string | null | undefined; last_name?: string | null | undefined; is_employee?: boolean | null | undefined }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => (Number(!!a.is_employee) - Number(!!b.is_employee)) ||
    [a.first_name, a.last_name].filter(Boolean).join(' ').localeCompare([b.first_name, b.last_name].filter(Boolean).join(' '), undefined, { sensitivity: 'base' }));
import { Switch } from '@/components/ui/switch';
import { isBlockedEmail, BLOCKED_EMAIL_MESSAGE } from '@/utils/blockedEmails';
import AddStudentDialog from './AddStudentDialog';
import MergeStudentsDialog from './MergeStudentsDialog';
import StudentProfileDialog from './StudentProfileDialog';
import StudentNameButton from './StudentNameButton';
import StudentEditDialog from './StudentEditDialog';
import { Check } from 'lucide-react';
import { gradingBadgeState } from '@/utils/gradingReady';
import { useReadyForGradingToggle } from '@/components/grading/useReadyForGradingToggle';
import { cardsForStudents } from '@/services/progressCardService';
import ProgressCardDialog from '@/components/attendance/ProgressCardDialog';
import { PayBadgeView, useInvoiceDues } from '@/components/common/PayBadges';
import { termPayBadge, unpaidInvoiceBadge } from '@/utils/paymentBadges';
import { termLabelOf } from '@/utils/progressCard';
import { listStudentBranches } from '@/services/studentBranchesService';

const termBadge = (s: string | null): 'paid' | 'unpaid' | 'none' => {
  const st = normalizeStatus(s);
  if (st === 'none') return 'none';
  return st === 'paid' || st === 'paid_verified' || st === 'pending_verification' ? 'paid' : 'unpaid';
};

const BELT_OPTIONS = [...new Set(BELT_LEVELS_ARRAY)];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface Props {
  canEdit?: boolean | undefined;
  /** When set, the list is fixed to this branch and the selector is disabled */
  lockedBranchId?: string | undefined;
  /** Drill-through from Summary: payment filter / branch applied when drillNonce changes */
  initialPayFilter?: string | undefined;
  initialBranchId?: string | undefined;
  drillNonce?: number | undefined;
}

const statusBadge = (s: string) => {
  switch ((s || '').toLowerCase()) {
    case 'active':
      return 'bg-green-100 text-green-800 border-green-200';
    case 'trial':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'withdrawn':
      return 'bg-red-100 text-red-800 border-red-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
};


const StudentsTab: React.FC<Props> = ({ canEdit, lockedBranchId, initialPayFilter, initialBranchId, drillNonce }) => {
  const qc = useQueryClient();
  const { toggleReady, dialog: readyDialog } = useReadyForGradingToggle();
  const { user, userrole } = useAuth();
  const actor = user?.employeeId || user?.email || 'admin';
  // Signed-in staff save invoices directly; password-only /access sessions
  // save through the create_access_invoice database function instead.
  const canInvoice = true;

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState(lockedBranchId || 'all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [payFilter, setPayFilter] = useState('all');
  React.useEffect(() => {
    if (!drillNonce) return;
    setPayFilter(initialPayFilter || 'all');
    setStatusFilter('all');
    if (!lockedBranchId) setBranchFilter(initialBranchId || 'all');
  }, [drillNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const [editRow, setEditRow] = useState<PublicStudentDirectoryRow | null>(null);
  const openEdit = (r: PublicStudentDirectoryRow) => setEditRow(r);
  const [addOpen, setAddOpen] = useState(false);
  const [addTrial, setAddTrial] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceFor, setInvoiceFor] = useState<PublicStudentDirectoryRow | null>(null);


  // Debounce search input
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data: allRows = [], isLoading } = useQuery({
    queryKey: ['public-student-directory', debouncedSearch, branchFilter, statusFilter],
    queryFn: () =>
      getPublicStudentDirectory({
        search: debouncedSearch,
        branchId: branchFilter === 'all' ? undefined : branchFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
      }),
    staleTime: 30 * 1000,
  });

  const isAllBranch = (() => { try { return sessionStorage.getItem('guards_list_all_branch_v1') === '1'; } catch { return false; } })();
  const [showEmployees, setShowEmployees] = useState(false);
  const rowsAll = React.useMemo(() => {
    if (payFilter === 'all') return sortByName(allRows);
    return sortByName(allRows.filter((r) => {
      const st = normalizeStatus(r.invoice_status);
      switch (payFilter) {
        case 'any_paid': return st === 'paid' || st === 'pending_verification' || st === 'paid_verified';
        case 'any_unpaid': return st !== 'none' && st !== 'paid' && st !== 'pending_verification' && st !== 'paid_verified';
        case 'none': return st === 'none';
        case 'draft': return st === 'draft';
        case 'due': return st === 'unpaid' || st === 'overdue';
        case 'partial': return st === 'partially_paid';
        case 'paid': return st === 'paid' || st === 'pending_verification';
        case 'verified': return st === 'paid_verified';
        default: return true;
      }
    }));
  }, [allRows, payFilter]);
  const rows = React.useMemo(() => (showEmployees ? rowsAll : rowsAll.filter((r) => !r.is_employee)), [rowsAll, showEmployees]);
  const dues = useInvoiceDues(rows);
  const rowIds = React.useMemo(() => rows.map((r) => r.id).sort(), [rows]);
  const { data: extraLinks = [] } = useQuery({ queryKey: ['student-branches', 'list', rowIds], queryFn: () => listStudentBranches(rowIds), enabled: rowIds.length > 0, retry: false });
  const { data: branchList = [] } = useQuery({ queryKey: ['public-branches'], queryFn: getPublicBranches, staleTime: 5 * 60 * 1000 });
  const extraByStudent = React.useMemo(() => {
    const names = new Map((branchList as any[]).map((b) => [b.id, b.name]));
    const m = new Map<string, string[]>();
    extraLinks.forEach((l) => m.set(l.student_id, [...(m.get(l.student_id) || []), names.get(l.branch_id) || l.branch_id]));
    return m;
  }, [extraLinks, branchList]);
  const { data: memberships = [], refetch: refetchMemberships } = useQuery({ queryKey: ['student-memberships', rowIds], queryFn: () => listMemberships(rowIds), enabled: rowIds.length > 0, retry: false });
  const membershipBy = React.useMemo(() => new Map(memberships.filter((m) => membershipIsPaid(m.invoice_status)).map((m) => [m.student_id, m])), [memberships]);
  const { data: cardInfo } = useQuery({ queryKey: ['progress-cards-students', rowIds], queryFn: () => cardsForStudents(rowIds), enabled: rowIds.length > 0, retry: false });
  const cardOnBranches = React.useMemo(() => new Set(cardInfo?.enabled_branches || []), [cardInfo]);
  const cardKeys = React.useMemo(() => new Set((cardInfo?.cards || []).map((c) => `${c.student_id}_${c.term_id}`)), [cardInfo]);
  const [cardFor, setCardFor] = useState<any>(null);
  const employeeCount = rows.filter((r) => r.is_employee).length;
  const studentCount = rows.length - employeeCount;

  const { data: branches = [] } = useQuery({
    queryKey: ['public-branches'],
    queryFn: getPublicBranches,
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="space-y-4">
      {readyDialog}
      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="pl-8 h-9 text-sm"
          />
        </div>
        <Select value={branchFilter} onValueChange={setBranchFilter} disabled={!!lockedBranchId}>
          <SelectTrigger className="w-full sm:w-[180px] h-9">
            <SelectValue placeholder="All branches" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All branches</SelectItem>
            {(branches as any[]).map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[150px] h-9">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">active</SelectItem>
            <SelectItem value="trial">trial</SelectItem>
            <SelectItem value="inactive">inactive</SelectItem>
            <SelectItem value="withdrawn">withdrawn</SelectItem>
          </SelectContent>
        </Select>
        {isAllBranch && (
          <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
            <input type="checkbox" checked={showEmployees} onChange={(e) => setShowEmployees(e.target.checked)} />
            Show employees
          </label>
        )}
        <Select value={payFilter} onValueChange={setPayFilter}>
          <SelectTrigger className="w-full sm:w-[190px] h-9">
            <SelectValue placeholder="All term payments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All term payments</SelectItem>
            <SelectItem value="any_paid">All paid</SelectItem>
            <SelectItem value="any_unpaid">All unpaid</SelectItem>
            <SelectItem value="none">No invoice</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="due">Unpaid / Sent / Overdue</SelectItem>
            <SelectItem value="partial">Partially paid</SelectItem>
            <SelectItem value="paid">Paid (awaiting verification)</SelectItem>
            <SelectItem value="verified">Paid &amp; Verified</SelectItem>
          </SelectContent>
        </Select>
        {canEdit && (
          <div className="flex gap-2">
            <Button size="sm" className="h-9" onClick={() => { setAddTrial(false); setAddOpen(true); }}>
              <UserPlus className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Add Student</span>
            </Button>
            <Button size="sm" variant="outline" className="h-9" onClick={() => { setAddTrial(true); setAddOpen(true); }}>
              <UserPlus className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Add Trial Student</span>
              <span className="sm:hidden text-xs">Trial</span>
            </Button>
            <Button size="sm" variant="outline" className="h-9" onClick={() => setMergeOpen(true)}>
              <Merge className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Merge Students</span>
            </Button>
          </div>
        )}
      </div>

      <AddStudentDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        actor={actor}
        initialValues={addTrial ? { status: 'trial' } : undefined}
        lockedBranchId={lockedBranchId}
        onCreated={() => qc.invalidateQueries({ queryKey: ['public-student-directory'] })}
      />
      <MergeStudentsDialog open={mergeOpen} onOpenChange={setMergeOpen} actor={actor} />
      {invoiceFor && (
        <InvoiceDialog
          key={invoiceFor.id}
          mode="create"
          open={!!invoiceFor}
          onOpenChange={(o) => !o && setInvoiceFor(null)}
          branchId={invoiceFor.branch_id || undefined}
          prefilledStudentId={invoiceFor.id}
          onSubmitOverride={user && userrole === 'superadmin' ? undefined : createAccessInvoice}
          onInvoiceCreated={() => {
            setInvoiceFor(null);
            qc.invalidateQueries({ queryKey: ['public-student-directory'] });
            qc.invalidateQueries({ queryKey: ['public-student-profile'] });
          }}
        />
      )}
      {cardFor && (
        <ProgressCardDialog open onOpenChange={(o) => !o && setCardFor(null)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['progress-cards-students'] }); qc.invalidateQueries({ queryKey: ['public-student-directory'] }); }}
          student={{ id: cardFor.id, name: cardFor.name, belt: cardFor.current_belt || null, dob: cardFor.date_of_birth || null }}
          termId={cardFor.term_id} termLabel={termLabelOf(cardFor.term_name)} />
      )}
      <StudentProfileDialog
        studentId={profileId}
        open={!!profileId}
        onOpenChange={(o) => !o && setProfileId(null)}
        canEdit={canEdit}
      />

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading students...
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <Users className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p>No students found</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Showing {studentCount} student{studentCount === 1 ? '' : 's'}{employeeCount ? ` + ${employeeCount} employee${employeeCount === 1 ? '' : 's'}` : ''}{rows.length >= 200 ? ' (first 200 — refine your search)' : ''}
          </p>

          <div className="rounded-md border divide-y">
            {rows.map((r) => {
              const tp = termBadge(r.invoice_status);
              const g = gradingBadgeState(r.grading);
              return (
                <div key={r.id} className={`flex flex-wrap items-center justify-start gap-x-2 gap-y-1 border-l-4 px-3 py-1.5 text-left text-xs ${['inactive', 'withdrawn'].includes(r.status) ? 'opacity-60' : ''}`}
                  style={{ borderLeftColor: r.class_group ? classColorVar(classColor(r.class_group)) : 'transparent' }}>
                  <StudentNameButton name={r.name} studentId={r.id} onOpen={setProfileId} className="font-medium text-sm text-left" />
                  <span className="text-muted-foreground">{r.current_belt || 'No belt'}</span>
                  {r.class_group && <span className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ color: classColorVar(classColor(r.class_group)), background: classColorTint(classColor(r.class_group)) }}>{r.class_group}</span>}
                  {r.branch_name && <span className="text-muted-foreground">{extraByStudent.has(r.id) ? `Home: ${r.branch_name}` : r.branch_name}</span>}
                  {extraByStudent.has(r.id) && <Badge variant="outline" className="text-[10px]">Also at: {extraByStudent.get(r.id)!.join(', ')}</Badge>}
                  {r.is_employee && <Badge variant="secondary" className="text-[10px]">Employee</Badge>}
                  {membershipBy.has(r.id) && <MembershipBadge m={membershipBy.get(r.id)!} canEdit={!!canEdit} onChanged={() => void refetchMemberships()} />}
                  {r.status !== 'active' && r.status !== 'trial' && <Badge variant="outline" className={`text-[10px] ${statusBadge(r.status)}`}>{r.status}</Badge>}
                  {r.status === 'trial' ? <Badge variant="outline" className="text-[10px]" style={{ color: classColorVar('amber'), borderColor: classColorVar('amber'), background: classColorTint('amber') }}>Trial</Badge>
                    : <PayBadgeView badge={termPayBadge(tp, dues.get(r.id)?.term_invoice_date)} />}
                  <PayBadgeView badge={unpaidInvoiceBadge(dues.get(r.id)?.other_unpaid_total, dues.get(r.id)?.other_unpaid_oldest)} />
                  {r.term_id && (g === 'paid'
                    ? <Badge variant="outline" className="text-[10px]" style={{ color: classColorVar('green'), borderColor: classColorVar('green'), background: classColorTint('green') }}>Grading paid</Badge>
                    : (
                      <button type="button" disabled={!canEdit}
                        onClick={async () => {
                          try { if (await toggleReady(r.id, r.term_id!, g !== 'ready')) qc.invalidateQueries({ queryKey: ['public-student-directory'] }); }
                          catch (err) { toast.error((err as Error).message); }
                        }}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${g === 'ready' ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'}`}>
                        <span className={`flex h-3 w-3 items-center justify-center rounded-sm border ${g === 'ready' ? 'border-primary bg-primary text-primary-foreground' : ''}`}>
                          {g === 'ready' && <Check className="h-2.5 w-2.5" />}
                        </span>
                        Ready for grading
                      </button>
                    ))}
                  {r.term_id && r.branch_id && cardOnBranches.has(r.branch_id) && (() => {
                    const done = cardKeys.has(`${r.id}_${r.term_id}`);
                    return (
                      <button type="button" onClick={() => setCardFor(r)}
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${done ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
                        Progress card
                      </button>
                    );
                  })()}
                  {canEdit && (
                    <span className="ml-auto flex items-center gap-0.5">
                      {canInvoice && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setInvoiceFor(r)} title="Add invoice"><FilePlus className="h-4 w-4" /></Button>}
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Open /hello for this student" aria-label="Open /hello for this student"
                        onClick={() => {
                          const q = new URLSearchParams({ prefill: '1', first_name: r.first_name || '', last_name: r.last_name || '', dob: (r.date_of_birth || '').slice(0, 10), branch_id: r.branch_id || '' });
                          window.open(`/hello?${q.toString()}`, '_blank', 'noopener');
                        }}><ExternalLink className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(r)} title="Edit"><Pencil className="h-4 w-4" /></Button>
                    </span>
                  )}
                  <div className="basis-full text-left text-[11px] text-muted-foreground break-words">
                    {[r.student_number, r.date_of_birth ? `DOB ${formatDate(r.date_of_birth)}` : '', r.email, r.phone,
                      r.class_type ? `${r.class_type}${r.term_name ? ` — ${r.term_name}` : ''}` : r.term_name,
                      (() => { const legal = [r.first_name, r.last_name].filter(Boolean).join(' ').toUpperCase(); return r.certificate_name && r.certificate_name.toUpperCase() !== legal ? `Cert: ${r.certificate_name}` : ''; })(),
                    ].filter(Boolean).join(' · ')}
                    {r.credit_balance > 0 && <span style={{ color: classColorVar('green') }}> · Credit {formatCurrency(r.credit_balance)}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <StudentEditDialog row={editRow} onClose={() => setEditRow(null)} />
    </div>
  );
};

export default StudentsTab;
