import NotificationsList from '@/components/common/approvals/NotificationsList';
import TrialRequestsList from '@/components/common/TrialRequestsList';
import PendingApprovalsList from '@/components/common/PendingApprovalsList';
import OverpaymentRequestsList from '@/components/common/OverpaymentRequestsList';
import AccessExtraApprovals from '@/components/common/approvals/AccessExtraApprovals';
import StaffOnDutyCard from '@/components/common/StaffOnDutyCard';
import GradingOverridesList from '@/components/common/GradingOverridesList';
import DiscountOverridesList from '@/components/common/DiscountOverridesList';
import PaymentShortageList from '@/components/common/PaymentShortageList';
import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, PackageOpen, ClipboardList, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { accessScrollBehavior } from '@/utils/accessMotion';
import { supabase } from '@/integrations/supabase/client';
import { getPendingStudentApprovals } from '@/services/publicStudentApprovalService';
import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { getPublicGradingList, getPendingGradingSubmissionMeta, getPublicBranches, getPublicStudentCountsByMonth } from '@/services/gradingPaymentSubmissionService';
import { getPublicCompetitionList } from '@/services/competitionPaymentSubmissionService';
import { getPublicSeminarList } from '@/services/seminarPaymentSubmissionService';
import {
  isVariantSelectionComplete,
  listGuardsPurchases,
  setGuardsCollected,
  type GuardsPurchaseRow,
} from '@/services/guardsPurchaseService';
import { guardsOrderDisplayLines } from '@/utils/guardsOrderDisplay';
import { uncollectedOrderAgeLevel } from '@/utils/guardsOrderAge';
import { useAuth } from '@/contexts/AuthContext';
import { getSchoolFeesList } from '@/services/schoolFeesSubmissionService';
import PendingApprovalsSection from '@/components/grading-list/PendingApprovalsSection';

import ChatMessagesList from '@/components/common/ChatMessagesList';
import SummaryApprovalRow, { type PaymentApprovalType } from './SummaryApprovalRow';
import ApprovalRequests, { ApprovalSection } from '@/components/common/approvals/ApprovalRequests';
import FailedScheduleAlerts from '@/components/dashboard/FailedScheduleAlerts';
import { SubmissionEditApprovals } from '@/components/dashboard/SubmissionDeleteApprovals';
import PendingCertificatesCard from '@/components/conversion/PendingCertificatesCard';
import StudentProfileDialog from './StudentProfileDialog';
import InvoiceDetailDialog from './InvoiceDetailDialog';
import InvoiceNumberButton from './InvoiceNumberButton';
import GuardsCollectDialog from './GuardsCollectDialog';
import GuardsInvoiceVariantDialog from './GuardsInvoiceVariantDialog';
import { orderNeedsVerification } from '@/utils/guardsOrderPayment';
import { collectionItems, collectionProgress } from '@/utils/guardsCollectionItems';
import { guardsCollectionStartStep } from '@/utils/guardsCollectionFlow';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];


const NO_BRANCH = '—';

const isPending = (s?: string | null) => {
  const v = (s || '').toLowerCase().replace(/_/g, ' ');
  return v === 'pending' || v === 'pending verification' || v === 'unverified';
};

interface Counts {
  schoolFees: number;
  grading: number;
  competitions: number;
  seminars: number;
  guards: number;
}

const emptyCounts = (): Counts => ({ schoolFees: 0, grading: 0, competitions: 0, seminars: 0, guards: 0 });

const money = (n: number) => `$${n.toFixed(2)}`;
export type SummaryDrillTab = 'school-fees' | 'grading' | 'competitions' | 'seminars' | 'guards';
export type SummaryDrillIntent = 'pending' | 'uncollected';

interface SummaryTabProps {
  /** When set, only this branch is shown (branch-password access) */
  lockedBranchName?: string | undefined;
  lockedBranchId?: string | undefined;
  canApprove?: boolean | undefined;
  onDrill?: ((tab: SummaryDrillTab, branch: string, intent: SummaryDrillIntent, gradingDate?: string | null) => void) | undefined;
  onStudentDrill?: ((payFilter: string, branchId?: string) => void) | undefined;
}

type ApprovalType = 'registration' | 'update_request' | SummaryDrillTab;
const TYPE_LABEL: Record<ApprovalType, string> = {
  registration: 'New student',
  update_request: 'Detail change',
  'school-fees': 'School fees',
  grading: 'Grading',
  competitions: 'Competition',
  seminars: 'Seminar',
  guards: 'Guards',
};
interface ApprovalItem {
  key: string;
  type: ApprovalType;
  at: string;
  name: string;
  branch: string;
  amount: number | null;
  gradingDate?: string | null | undefined;
  raw?: any;
}
const rowName = (r: any) =>
  String(r.student_name || r.display_name || [r.first_name, r.last_name].filter(Boolean).join(' ') || '—').toUpperCase();
const rowAmount = (r: any): number | null => {
  const v = r.amount ?? r.total ?? r.amount_paid ?? null;
  return v == null ? null : Number(v);
};
const rowDate = (r: any) => r.created_at || r.submitted_at || '';

const DrillCell: React.FC<{
  value: number;
  branch: string;
  tab: SummaryDrillTab;
  intent?: SummaryDrillIntent | undefined;
  onDrill?: ((tab: SummaryDrillTab, branch: string, intent: SummaryDrillIntent) => void) | undefined;
}> = ({ value, branch, tab, intent = 'pending', onDrill }) => {
  if (!value) return <span>–</span>;
  if (!onDrill) return <span>{value}</span>;
  return (
    <button
      type="button"
      onClick={() => onDrill(tab, branch, intent)}
      className="text-primary underline-offset-2 hover:underline font-medium"
    >
      {value}
    </button>
  );
};

const SummaryTab: React.FC<SummaryTabProps> = ({ lockedBranchName, lockedBranchId, canApprove, onDrill, onStudentDrill }) => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: shortageRows = [] } = useQuery({
    queryKey: ['payment-shortages', 'access'],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_list_payment_shortages', { p_password: sessionStorage.getItem('access_pw_v1') || '' });
      if (error) throw error;
      return (data || []) as any[];
    },
  });
  const shortageByInvoice = new Map<string, any>(shortageRows.map((r: any) => [r.invoice_id, r]));
  const { data: gradingRows = [], isLoading: l1 } = useQuery({
    queryKey: ['public-grading-list'],
    queryFn: () => getPublicGradingList({}),
    staleTime: 30 * 1000,
  });
  const { data: gradingMeta = [] } = useQuery({
    queryKey: ['pending-grading-submission-meta'],
    queryFn: getPendingGradingSubmissionMeta,
    staleTime: 30 * 1000,
  });
  const { data: competitionRows = [], isLoading: l2 } = useQuery({
    queryKey: ['public-competition-list', 'v2-dob', 'all'],
    queryFn: () => getPublicCompetitionList(null),
    staleTime: 30 * 1000,
  });
  const { data: seminarRows = [], isLoading: l3 } = useQuery({
    queryKey: ['public-seminar-list', 'all', 'all', 'all'],
    queryFn: () => getPublicSeminarList(null, null, null),
    staleTime: 30 * 1000,
  });
  const { data: guardsRows = [], isLoading: l4 } = useQuery({
    queryKey: ['guards-purchases'],
    queryFn: listGuardsPurchases,
    staleTime: 30 * 1000,
  });
  const { data: schoolFeesRows = [], isLoading: l5 } = useQuery({
    queryKey: ['school-fees-list', 'all'],
    queryFn: () => getSchoolFeesList(null, null),
    staleTime: 30 * 1000,
  });
  const { data: branches = [] } = useQuery({
    queryKey: ['public-branches'],
    queryFn: getPublicBranches,
    staleTime: 5 * 60 * 1000,
  });

  const currentYear = new Date().getFullYear();
  const [countYear, setCountYear] = useState<number>(currentYear);
  const { data: studentCounts = [], isLoading: loadingCounts } = useQuery({
    queryKey: ['public-student-counts-by-month', countYear],
    queryFn: () => getPublicStudentCountsByMonth(countYear),
    staleTime: 60 * 1000,
  });
  const { data: studentApprovals = [] } = useQuery({
    queryKey: ['public-pending-student-approvals', lockedBranchId || 'all'],
    queryFn: () => getPendingStudentApprovals(lockedBranchId || null),
    staleTime: 30 * 1000,
  });
  const { data: paySummary = [], isLoading: loadingPay, isError: payError, refetch: refetchPay } = useQuery({
    queryKey: ['access-student-payment-summary', lockedBranchId || 'all', branches.length],
    enabled: !!lockedBranchId || branches.length > 0,
    queryFn: async () => {
      // One request for every branch; the database works it out in a single pass.
      const { data, error } = await (supabase as any).rpc('get_access_student_payment_summary', { p_branch_id: lockedBranchId || null });
      if (error) throw error;
      const parts = [((data || []) as any[]).filter((r) => r.branch_id)];
      return parts.flat().sort((a, b) => String(a.branch_name || '').localeCompare(String(b.branch_name || ''))) as Array<{ branch_id: string | null; branch_name: string | null; current_count: number; paid_count: number; unpaid_count: number; no_invoice_count: number }>;
    },
    staleTime: 30 * 1000,
  });

  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceView, setInvoiceView] = useState<{ id: string; number?: string | null | undefined } | null>(null);
  const [collectRow, setCollectRow] = useState<GuardsPurchaseRow | null>(null);
  const [variantRow, setVariantRow] = useState<GuardsPurchaseRow | null>(null);
  const [collectAfterVariant, setCollectAfterVariant] = useState(false);
  const [typeFilter, setTypeFilter] = useState<ApprovalType | 'all'>('all');

  const startCollection = (row: GuardsPurchaseRow) => {
    const step = guardsCollectionStartStep({
      saleStatus: row.sale_status,
      items: (row.items || []) as any[],
      gender: row.gender,
      selections: row.variant_selections,
    });
    if (step === 'variants') {
      setCollectAfterVariant(true);
      setVariantRow(row);
    } else if (step === 'collect') {
      setCollectRow(row);
    }
  };

  const studentCountTable = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const r of studentCounts) {
      const b = r.branch_name || NO_BRANCH;
      if (!map.has(b)) map.set(b, Array(12).fill(0));
      if (r.month >= 1 && r.month <= 12) map.get(b)![r.month - 1] = r.student_count;
    }
    const rows = Array.from(map.entries())
      .map(([branch, months]) => ({ branch, months, peak: Math.max(0, ...months) }))
      .filter((r) => r.peak > 0)
      .filter((r) => !lockedBranchName || r.branch === lockedBranchName)
      .sort((a, b) => a.branch.localeCompare(b.branch));
    const totals = Array(12).fill(0) as number[];
    for (const r of rows) r.months.forEach((v, i) => (totals[i]! += v));
    return { rows, totals, peakTotal: Math.max(0, ...totals) };
  }, [studentCounts, lockedBranchName]);

  const isLoading = l1 || l2 || l3 || l4 || l5;

  const branchNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of branches as any[]) m.set(b.id, b.name);
    return m;
  }, [branches]);

  const approvals = useMemo(() => {
    const items: ApprovalItem[] = [];
    const push = (type: ApprovalType, r: any, branch: string | null | undefined) =>
      items.push({ key: `${type}-${r.id}`, type, at: rowDate(r), name: rowName(r), branch: branch || NO_BRANCH, amount: rowAmount(r), raw: r });
    for (const r of studentApprovals as any[]) push(r.kind, r, r.branch_name);
    for (const r of schoolFeesRows as any[]) if (isPending(r.status)) push('school-fees', r, r.branch_name);
    const metaById = new Map(gradingMeta.map((m) => [m.id, m]));
    for (const r of gradingRows as any[]) {
      if (r.source !== 'submission' || !isPending(r.paid_status)) continue;
      const m = metaById.get(r.submission_id);
      items.push({
        key: `grading-${r.submission_id}`, type: 'grading', at: m?.created_at || '', name: rowName(r),
        branch: r.branch_name || NO_BRANCH, amount: rowAmount(r), gradingDate: r.grading_date || null, raw: r,
      });
    }
    for (const r of competitionRows as any[]) if (isPending(r.paid_status)) push('competitions', r, r.branch_name);
    for (const r of seminarRows as any[]) if (isPending(r.paid_status)) push('seminars', r, r.branch_name);
    for (const r of guardsRows as any[]) if (orderNeedsVerification(r)) push('guards', r, branchNameById.get(r.branch_id));
    return items
      .filter((i) => !lockedBranchName || i.branch === lockedBranchName)
      .sort((a, b) => (a.at || '').localeCompare(b.at || ''));
  }, [studentApprovals, schoolFeesRows, gradingRows, competitionRows, seminarRows, guardsRows, branchNameById, lockedBranchName, gradingMeta]);

  // New students and detail changes are decided in their own section, so they are not repeated in the payment list.
  const payApprovals = useMemo(() => approvals.filter((a) => a.type !== 'registration' && a.type !== 'update_request'), [approvals]);
  const typeCounts = useMemo(() => {
    const m = new Map<ApprovalType, number>();
    for (const a of payApprovals) m.set(a.type, (m.get(a.type) || 0) + 1);
    return m;
  }, [payApprovals]);
  const shownApprovals = typeFilter === 'all' ? payApprovals : payApprovals.filter((a) => a.type === typeFilter);
  const [waiting, setWaiting] = useState({ staff: 0, invoices: 0, overpayments: 0 });
  const setWaitingCount = (key: 'staff' | 'invoices' | 'overpayments', n: number) =>
    setWaiting((prev) => (prev[key] === n ? prev : { ...prev, [key]: n }));

  const uncollected = useMemo(() => {
    const nowMs = Date.now();
    const rows = (guardsRows as any[])
      .filter((r) => {
        const st = (r.sale_status || '').toLowerCase();
        return !r.collected && st !== 'rejected' && st !== 'cancelled';
      })
      .map((r) => {
        const items = Array.isArray(r.items) ? r.items : [];
        const variantsComplete = isVariantSelectionComplete(items, r.gender, r.variant_selections);
        const verified = (r.sale_status || '').toLowerCase() === 'verified';
        return {
          id: r.id,
          row: r,
          at: r.created_at,
          ageLevel: uncollectedOrderAgeLevel(r.created_at, nowMs),
          name: rowName(r),
          branch: branchNameById.get(r.branch_id) ?? NO_BRANCH,
          invoiceId: r.invoice_id,
          invoiceNumber: r.invoice_number,
          lines: collectionItems(r),
          progress: collectionProgress(r),
          amount: Number(r.total || 0),
          canCollect: verified,
          needsVariants: !variantsComplete,
          collectionHint: !verified && !variantsComplete
            ? 'Verify and select variants first'
            : !verified
              ? 'Verify first'
              : null,
        };
      })
      .filter((r) => !lockedBranchName || r.branch === lockedBranchName)
      .sort((a, b) => (a.at || '').localeCompare(b.at || ''));
    return { rows, amount: rows.reduce((s, r) => s + r.amount, 0) };
  }, [guardsRows, branchNameById, lockedBranchName]);

  const payTotals = useMemo(
    () =>
      paySummary.reduce(
        (a, r) => ({
          current: a.current + r.current_count,
          paid: a.paid + r.paid_count,
          unpaid: a.unpaid + r.unpaid_count,
          none: a.none + r.no_invoice_count,
        }),
        { current: 0, paid: 0, unpaid: 0, none: 0 },
      ),
    [paySummary],
  );

  const chartData = MONTH_LABELS.map((m, i) => ({ month: m, students: studentCountTable.totals[i] }));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading summary…
      </div>
    );
  }

  const tiles: Array<{ label: string; value: number; filter: string; key: 'current_count' | 'paid_count' | 'unpaid_count' | 'no_invoice_count'; tone: string }> = [
    { label: 'Current students', value: payTotals.current, filter: 'all', key: 'current_count', tone: 'text-foreground' },
    { label: 'Paid', value: payTotals.paid, filter: 'any_paid', key: 'paid_count', tone: 'text-primary' },
    { label: 'Unpaid', value: payTotals.unpaid, filter: 'any_unpaid', key: 'unpaid_count', tone: 'text-destructive' },
    { label: 'No invoice', value: payTotals.none, filter: 'none', key: 'no_invoice_count', tone: 'text-muted-foreground' },
  ];

  return (
    <div className="space-y-4">
      <StaffOnDutyCard branchId={lockedBranchId || null} />
      {/* Same sections, order and wording as the Superadmin dashboard's Approval Requests. */}
      <ApprovalRequests count={approvals.length + waiting.staff + waiting.invoices + waiting.overpayments}>
        <ApprovalSection group="students">
          {studentApprovals.length > 0 && (
            <PendingApprovalsSection lockedBranchName={lockedBranchName} lockedBranchId={lockedBranchId} canApprove={canApprove} />
          )}
        </ApprovalSection>
        <ApprovalSection group="students">
          <AccessExtraApprovals kinds={['withdrawals', 'merges']} title="Student withdrawals & merges" onCount={(n) => setWaitingCount('staff', n)} />
        </ApprovalSection>
        <ApprovalSection group="staff"><AccessExtraApprovals kinds={['claims', 'leave']} title="Claims & leave" /></ApprovalSection>
        <ApprovalSection group="invoices"><PendingApprovalsList hideWhenEmpty onCount={(n) => setWaitingCount('invoices', n)} /></ApprovalSection>
        <ApprovalSection group="invoices"><OverpaymentRequestsList mode="access" onCount={(n) => setWaitingCount('overpayments', n)} /></ApprovalSection>
        <ApprovalSection group="payments">
          <PaymentShortageList mode="access" lockedBranchName={lockedBranchName}
            excludeInvoiceIds={new Set(payApprovals.map((a: any) => a.raw?.invoice_id || a.raw?.matched_invoice_id).filter(Boolean))} />
        </ApprovalSection>
        <ApprovalSection group="messages"><ChatMessagesList lockedBranchName={lockedBranchName} onOpenStudent={setProfileId} /></ApprovalSection>
        <ApprovalSection group="students"><TrialRequestsList mode="access" branchId={lockedBranchId || null} hideWhenEmpty /></ApprovalSection>
        <ApprovalSection group="notifications"><GradingOverridesList mode="access" hideWhenEmpty /></ApprovalSection>
        <ApprovalSection group="notifications"><DiscountOverridesList mode="access" hideWhenEmpty /></ApprovalSection>
        <ApprovalSection group="payments">
          {payApprovals.length > 0 && (
            <Card data-testid="payments-to-verify">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardList className="h-4 w-4" />
                  Payments to verify
                  <Badge variant="destructive" className="text-[10px]">{payApprovals.length}</Badge>
                </CardTitle>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button size="sm" variant={typeFilter === 'all' ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setTypeFilter('all')}>
                    All ({payApprovals.length})
                  </Button>
                  {Array.from(typeCounts.entries()).map(([t, n]) => (
                    <Button key={t} size="sm" variant={typeFilter === t ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setTypeFilter(t)}>
                      {TYPE_LABEL[t]} ({n})
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="p-3 pt-0">
                <ul className="divide-y max-h-[480px] overflow-y-auto">
                  {shownApprovals.map((a) => (
                    <SummaryApprovalRow
                      key={a.key}
                      type={a.type as PaymentApprovalType}
                      typeLabel={TYPE_LABEL[a.type]}
                      raw={a.raw}
                      at={a.at}
                      name={a.name}
                      branch={a.branch}
                      amount={a.amount}
                      canApprove={canApprove}
                      shortage={shortageByInvoice.get(a.raw?.invoice_id || a.raw?.matched_invoice_id) || null}
                      onOpenStudent={setProfileId}
                      onOpenInvoice={(id, number) => setInvoiceView({ id, number })}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </ApprovalSection>
        <ApprovalSection group="submissions">{!lockedBranchName && <FailedScheduleAlerts mode="access" />}</ApprovalSection>
        <ApprovalSection group="notifications">{!lockedBranchName && <NotificationsList mode="access" />}</ApprovalSection>
        <ApprovalSection group="payments"><AccessExtraApprovals kinds={['payment_deletions']} title="Payment deletion requests" /></ApprovalSection>
        <ApprovalSection group="submissions"><AccessExtraApprovals kinds={['grading', 'submissions']} title="Grading & transaction delete requests" /></ApprovalSection>
        <ApprovalSection group="submissions">{!lockedBranchName && <SubmissionEditApprovals mode="access" />}</ApprovalSection>
        <ApprovalSection group="inventory"><AccessExtraApprovals kinds={['orders', 'transfers']} title="Purchase orders & stock transfers" /></ApprovalSection>
        <ApprovalSection group="staff"><AccessExtraApprovals kinds={['booking_edits']} title="Slot booking changes" /></ApprovalSection>
        <ApprovalSection group="students"><PendingCertificatesCard onOpenStudent={setProfileId} /></ApprovalSection>
      </ApprovalRequests>
      {/* 1. Student snapshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <Card
            key={t.label}
            role="button"
            tabIndex={0}
            onClick={() => onStudentDrill?.(t.filter, lockedBranchId)}
            className="cursor-pointer transition-shadow hover:shadow-md"
          >
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">{t.label}</p>
              {payError ? (
                <button type="button" className="text-xs text-destructive underline" onClick={(e) => { e.stopPropagation(); refetchPay(); }}>
                  Couldn't load · Retry
                </button>
              ) : (
                <p className={`text-2xl font-semibold ${t.tone}`}>{loadingPay ? '…' : t.value}</p>
              )}
              {!lockedBranchName && paySummary.length > 1 && (
                <div className="mt-2 space-y-0.5">
                  {paySummary.map((r) => (
                    <div key={`${t.key}-${r.branch_id}`} className="flex justify-between text-[11px] text-muted-foreground">
                      <span className="truncate pr-2">{r.branch_name || NO_BRANCH}</span>
                      <span className="font-medium text-foreground">{r[t.key]}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground -mt-2">
        Current = active and trial students. Paid / Unpaid / No invoice is based on each student's current-term invoice.
      </p>

      {/* 3. Uncollected uniforms, guards and accessories */}
      <Card data-testid="uncollected-orders-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 flex-wrap">
            <PackageOpen className="h-4 w-4" />
            Uncollected Uniforms, Guards &amp; Accessories
            <Badge variant={uncollected.rows.length > 0 ? 'destructive' : 'secondary'} className="text-[10px]">
              {uncollected.rows.length}
            </Badge>
            {uncollected.rows.length > 0 && (
              <span className="text-xs font-normal text-muted-foreground">{money(uncollected.amount)}</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          {uncollected.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">All uniform, guard and accessory orders have been collected.</p>
          ) : (
            <ul className="divide-y max-h-[420px] overflow-y-auto">
              {uncollected.rows.map((r) => (
                <li
                  key={r.id}
                  data-age-level={r.ageLevel}
                  className={`py-2 flex flex-wrap items-start gap-x-3 gap-y-1 text-xs sm:text-sm ${
                    r.ageLevel === 'over-three-weeks'
                      ? 'border-l-4 border-red-400 bg-red-50 px-2 -mx-2'
                      : r.ageLevel === 'over-week'
                        ? 'border-l-4 border-amber-400 bg-amber-50 px-2 -mx-2'
                        : ''
                  }`}
                >
                  <div className="w-[120px] shrink-0 pt-0.5">
                    <div className="text-muted-foreground">{r.at ? formatDateTime(r.at) : '—'}</div>
                    {r.ageLevel !== 'normal' && (
                      <div className={`mt-0.5 inline-block rounded px-1 py-0.5 text-[10px] font-medium ${
                        r.ageLevel === 'over-three-weeks' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {r.ageLevel === 'over-three-weeks' ? 'Over 3 weeks' : 'Over 1 week'}
                      </div>
                    )}
                  </div>
                  <div className="min-w-[140px] break-words">
                    <div className="font-medium">{r.name}</div>
                    <InvoiceNumberButton
                      invoiceId={r.invoiceId}
                      invoiceNumber={r.invoiceNumber}
                      onOpen={(id, number) => setInvoiceView({ id, number })}
                      className="mt-0.5 block text-[10px]"
                    />
                  </div>
                  <span className="text-muted-foreground pt-0.5">{r.branch}</span>
                  <div className="flex-1 min-w-[220px] space-y-1.5">
                    {r.progress.collected > 0 && <div className="text-xs font-medium">Collected {r.progress.collected} of {r.progress.total}</div>}
                    {r.lines.map((line) => (
                      <div key={line.key} className="break-words">
                        <div className="font-medium text-foreground">{line.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {[
                            line.size ? `Size ${line.size}` : null,
                            line.color ? `Colour ${line.color}` : null,
                            line.gender ? `Gender ${line.gender}` : null,
                            `Qty ${line.quantity}`,
                          ].filter(Boolean).join(' · ')}
                        </div>
                        {line.collected && <div className="text-[10px] text-muted-foreground">Collected {formatDate(line.collectedAt)}</div>}
                        {line.missing.length > 0 && (
                          <div className="text-[10px] text-amber-700">{line.missing.join(' and ')} needed</div>
                        )}
                      </div>
                    ))}
                  </div>
                  <span className="w-[72px] text-right pt-0.5">{money(r.amount)}</span>
                  <div className="ml-auto flex flex-col items-end gap-0.5">
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" className="h-7 text-xs text-primary" onClick={() => onDrill?.('guards', r.branch, 'uncollected')}>
                        Open
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        disabled={!r.canCollect}
                        title={r.collectionHint || (r.needsVariants ? 'Select required variants before collection' : 'Mark order as collected')}
                        onClick={() => startCollection(r.row)}
                      >
                        Collect
                      </Button>
                    </div>
                    {r.collectionHint && <span className="text-[10px] text-amber-700">{r.collectionHint}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 4. Student count by month */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Student count by month
            </span>
            <Select value={String(countYear)} onValueChange={(v) => setCountYear(Number(v))}>
              <SelectTrigger className="h-7 w-[92px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                  <SelectItem key={y} value={String(y)} className="text-xs">{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 pt-0">
          {loadingCounts ? (
            <div className="flex items-center justify-center py-6 text-muted-foreground text-sm">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading counts…
            </div>
          ) : studentCountTable.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No paid lessons recorded for {countYear}.</p>
          ) : (
            <>
              <div className="h-[180px] mb-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip isAnimationActive={accessScrollBehavior() !== 'instant'} />
                    <Line isAnimationActive={accessScrollBehavior() !== 'instant'} type="monotone" dataKey="students" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="text-left font-medium py-2 pr-2 sticky left-0 bg-background">Branch</th>
                      {MONTH_LABELS.map((m) => (
                        <th key={m} className="text-right font-medium py-2 px-1.5">{m}</th>
                      ))}
                      <th className="text-right font-medium py-2 pl-2">Peak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentCountTable.rows.map((r) => (
                      <tr key={r.branch} className="border-b last:border-0">
                        <td className="py-2 pr-2 font-medium sticky left-0 bg-background">{r.branch}</td>
                        {r.months.map((v, i) => (
                          <td key={i} className="py-2 px-1.5 text-right">{v || '–'}</td>
                        ))}
                        <td className="py-2 pl-2 text-right font-semibold">{r.peak}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/50">
                      <td className="py-2 pr-2 font-semibold sticky left-0 bg-muted/50">Total</td>
                      {studentCountTable.totals.map((v, i) => (
                        <td key={i} className="py-2 px-1.5 text-right font-semibold">{v || '–'}</td>
                      ))}
                      <td className="py-2 pl-2 text-right font-semibold">{studentCountTable.peakTotal}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="text-[11px] text-muted-foreground mt-2">
            Students count in a month when their paid weeks cover most of that month's lessons.
          </p>
        </CardContent>
      </Card>
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} />
      <InvoiceDetailDialog
        invoiceId={invoiceView?.id ?? null}
        invoiceNumber={invoiceView?.number ?? null}
        open={!!invoiceView}
        onOpenChange={(o) => !o && setInvoiceView(null)}
      />
      <GuardsCollectDialog
        row={collectRow}
        onOpenChange={(o) => !o && setCollectRow(null)}
        onSave={async (collectedAt, signature, itemKeys) => {
          if (!collectRow) return;
          const saved = await setGuardsCollected(collectRow.id, true, user?.email || 'staff', { collectedAt, signatureUrl: signature, itemKeys });
          qc.setQueryData<GuardsPurchaseRow[]>(['guards-purchases'], old => old?.map(r => r.id === collectRow.id ? { ...r, ...saved } : r));
          setCollectRow(null);
          void qc.invalidateQueries({ queryKey: ['guards-purchases'] });
        }}
      />
      <GuardsInvoiceVariantDialog
        row={variantRow}
        saveLabel={collectAfterVariant ? 'Save & continue' : 'Save'}
        onOpenChange={(open) => {
          if (!open) {
            setVariantRow(null);
            setCollectAfterVariant(false);
          }
        }}
        onSaved={(updatedRow) => {
          const continueToCollection = collectAfterVariant;
          setVariantRow(null);
          setCollectAfterVariant(false);
          void qc.invalidateQueries({ queryKey: ['guards-purchases'] });
          if (continueToCollection) setCollectRow(updatedRow);
        }}
      />
    </div>
  );
};

export default SummaryTab;
