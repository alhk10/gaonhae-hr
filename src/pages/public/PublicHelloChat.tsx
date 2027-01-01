import { loose } from "@/lib/legacyTypes";
import { helloBack, helloForward, finishHelloAdjustment, helloPayAmountChanged } from '@/lib/helloNavigation';
import TermWeekStrip from '@/components/shared/TermWeekStrip';
import { taxInclusiveFor } from '@/utils/taxMode';
import { helloProgressCards, helloMarkCardViewed, downloadStudentCard, type StudentCard } from '@/services/progressCardService';
import { useLocalBranches } from '@/hooks/useLocalBranches';
import { supabase } from "@/integrations/supabase/client";
import { helloShowsGrading } from "@/utils/gradingReady";
/**
 * Public /hello — mobile-first chat-style workflow.
 * Steps: identify -> (match? payment : choice) -> payment/register/trial/callback
 * Persistent "Not what I'm looking for" escape hatch -> Callback (emails hello@gaonhaetaekwondo.com).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getPublicCompetitionEvents } from '@/services/competitionPaymentSubmissionService';
import { isPastDeadline } from '@/utils/competitionDeadline';
import { useNavigate } from '@/lib/router-compat';
import { CheckCircle2, MessageCircleQuestion, ArrowRight, ChevronLeft, CalendarClock, Receipt, Download, UserCog, X, Copy } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import HelloCertificatesDialog from '@/components/conversion/HelloCertificatesDialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { formatDate, toISODate } from '@/utils/dateFormat';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import PaymentInfoDisplay from '@/components/payment/PaymentInfoDisplay';
import ProofOfPaymentUpload from '@/components/payment/ProofOfPaymentUpload';
import { usePaymentProofScan, recordProofScanForInvoice, scanStoredPayments } from '@/hooks/usePaymentProofScan';
import { newClientRef } from '@/utils/publicPaymentValidation';
import PaymentProofScanNotice from '@/components/public/PaymentProofScanNotice';
import CompetitionRegistrationForm from '@/components/public/CompetitionRegistrationForm';
import { getHelloStudentPhoto, saveHelloStudentPhoto, getHelloStudentCertificate, saveHelloStudentCertificate } from '@/services/helloStudentPhotoService';
import { PhoneInput } from '@/components/ui/phone-input';
import gaonhaeLogo from '@/assets/gaonhae-logo.png';
import {
  getPublicBranches,
  getPublicPaymentOptions,
  getPublicGradingSlots,
  type PublicGradingSlot,
} from '@/services/gradingPaymentSubmissionService';
import {
  createChatSession,
  matchStudentByIdentity,
  logChatEvent,
  submitCallback,
  submitChatPayment,
  submitInlineRegistration,
  submitLessonRequest,
  getChatProducts,
  getChatTermsForStudent,
  getChatLatestFeePreference,
  getStudentCompletedGradingStages,
  type ChatProduct,
  type ChatTerm,
  type MatchedStudent,
  getChatInvoices,
  applyPrepayDiscount,
  revertPrepayDiscount,
  getChatStudentCredit,
  payChatInvoices,
  type ChatInvoice,
  getChatStudentPersonalInfo,
  updateChatStudentPersonalInfo,
} from '@/services/publicChatService';
import { downloadInvoicePDF, type InvoiceData, type InvoiceItem } from '@/utils/invoicePDFGenerator';
import { computeNextGradingDefault, ageOn, foundationStartLevel } from '@/utils/nextGradingProduct';
import { getPublicGuardsProducts } from '@/services/guardsPurchaseService';
import {
  FOUR_WEEK_NOTE,
  FOUR_WEEK_WEEKS,
  earlyPaymentDiscountFor,
  getLockedPlanForTerm,
  getPublicSiblingDiscount,
  siblingAmountFor,
  siblingDiscountUsed,
  compareSchoolFeeProducts,
  type FeePaymentPlan,
} from '@/utils/schoolFeePlan';
import { isBlockedEmail, BLOCKED_EMAIL_MESSAGE } from '@/utils/blockedEmails';
import HelloNoticesPopup from '@/components/hello/HelloNoticesPopup';
import LimitedEditionPopup from '@/components/hello/LimitedEditionPopup';
import MembershipPopup from '@/components/hello/MembershipPopup';
import MembershipChoiceDialog, { type MembershipOption } from '@/components/hello/MembershipChoiceDialog';
import { helloCartTotals, membershipPaymentAction, type HelloMembershipOffer, type MembershipTier } from '@/utils/membership';
import { getPublicLimitedEditions } from '@/services/limitedEditionService';
import { HelloHomeScreenPrompt, HelloNotificationButton } from '@/components/hello/HelloAppExtras';




const GRADING_CATEGORY_ID = '31514844-78dc-43f2-bf07-41d124d175e2';
const SCHOOL_FEES_CATEGORY_ID = 'a416f120-4ec2-4826-8d37-375db3e002bc';
const UNIFORMS_CATEGORY_ID = 'cb4591b5-71fc-49cd-85ba-fce2f7d5a90c';
const PROTECTION_CATEGORY_ID = '117cdc13-1296-4651-bc4b-f0449873cbf1';

type CartItem = {
  product: ChatProduct;
  size: string | null;
  qty: number;
  selectedOptions?: Record<string, string | null> | undefined;
  gradingSlotId?: string | null | undefined;
  termId?: string | null | undefined;
  termName?: string | null | undefined;
  plan?: FeePaymentPlan | undefined;
  discount?: number | undefined;
};

const getVariantArray = (product: ChatProduct, key: string): string[] => {
  const value = product.available_variants?.[key];
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
};

// Branch price (guards override → branch price rule → base) always wins.
// Scheduled "new price from term" (product_term_prices) wins for that term onward.
const helloTermPrices = new Map<string, number>();
const getDisplayPrice = (product: ChatProduct, _country?: string | null, termId?: string | null): number => {
  const tp = termId ? helloTermPrices.get(`${product.product_id}:${termId}`) : undefined;
  return tp != null ? tp : Number(product.branch_price || 0);
};

const isPreorderProduct = (product: ChatProduct): boolean => product.metadata?.["is_preorder"] === true;

const formatGradingSlotLabel = (slot: PublicGradingSlot): string => {
  const time = slot.start_time ? ` ${String(slot.start_time).slice(0, 5)}` : '';
  const title = slot.title ? ` — ${slot.title}` : '';
  const location = slot.location ? ` · ${slot.location}` : '';
  return `${formatDate(slot.grading_date)}${time}${title}${location}`;
};

type Stage =
  | 'identify'
  | 'matched'
  | 'choice'
  | 'help_find_account'
  | 'others'
  | 'callback'
  | 'callback_done'
  | 'register'
  | 'register_done'
  | 'trial'
  | 'trial_done'
  | 'payment_category'
  | 'payment_products'
  | 'fees_schedule'
  | 'payment_pay'
  | 'payment_done'
  | 'pay_invoice'
  | 'past_invoices'
  | 'personal_info'
  | 'competition'
  | 'lesson_action'
  | 'lesson_request'
  | 'lesson_request_done';

const TERMINAL_STAGES: Stage[] = ['callback_done', 'register_done', 'trial_done', 'payment_done', 'lesson_request_done'];


interface BubbleProps {
  who: 'bot' | 'user';
  children: React.ReactNode;
}
const Bubble: React.FC<BubbleProps> = ({ who, children }) => (
  <div className={cn('flex', who === 'user' ? 'justify-end' : 'justify-start')}>
    <div
      className={cn(
        'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs',
        who === 'user'
          ? 'bg-primary text-primary-foreground rounded-br-sm'
          : 'bg-muted text-foreground rounded-bl-sm',
      )}
    >
      {children}
    </div>
  </div>
);

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const CATEGORIES = [
  { id: 'a416f120-4ec2-4826-8d37-375db3e002bc', label: 'School Fees' },
  { id: '31514844-78dc-43f2-bf07-41d124d175e2', label: 'Grading' },
  { id: 'cb4591b5-71fc-49cd-85ba-fce2f7d5a90c', label: 'Uniforms & Apparel' },
  { id: '117cdc13-1296-4651-bc4b-f0449873cbf1', label: 'Protection Guards & Accessories' },
];

const PublicHelloChat: React.FC = () => {
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>('identify');
  const [stageHistory, setStageHistory] = useState<Stage[]>([]);
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [matched, setMatched] = useState<MatchedStudent | null>(null);
  const [sessionLinked, setSessionLinked] = useState(false);
  const [certsOpen, setCertsOpen] = useState(false);

  // Refs make browser Back and asynchronous payment callbacks see the latest navigation.
  const navigationRef = useRef({ stage, history: stageHistory, recognised: !!matched });
  navigationRef.current.recognised = !!matched;
  const navigationVersion = useRef(0);
  const goTo = useCallback((next: Stage) => {
    const cur = navigationRef.current;
    const history = helloForward(cur.stage, cur.history, next, cur.recognised);
    navigationVersion.current++;
    navigationRef.current = { ...cur, stage: next, history };
    setStageHistory(history);
    setStage(next);
  }, []);

  const goBack = useCallback(() => {
    if (submitLockRef.current) return;
    const cur = navigationRef.current;
    const decision = helloBack(cur.stage, cur.history, cur.recognised);
    navigationVersion.current++;
    if (decision.reset) { window.location.replace('/hello'); return; }
    navigationRef.current = { ...cur, stage: decision.stage, history: decision.history };
    setStageHistory(decision.history);
    setStage(decision.stage);
  }, []);

  const backGuardArmedRef = useRef(false);
  const armBackGuard = useCallback(() => {
    if (backGuardArmedRef.current) return;
    backGuardArmedRef.current = true;
    window.history.pushState({ ...window.history.state, helloGuard: true }, '');
  }, []);
  useEffect(() => {
    const onPop = () => {
      if (!backGuardArmedRef.current) return;
      backGuardArmedRef.current = false;
      // Re-arm the guard for subsequent actions; no personal data enters history.
      armBackGuard();
      goBack();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [goBack, armBackGuard]);

  // Step 1 - identify
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [branchId, setBranchId] = useState('');
  const [gender, setGender] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Arm the Back guard once anything is typed or the chat moves past identify.
  const identifyDataEntered = !!(firstName || lastName || dobDay || dobMonth || dobYear || email || phone || branchId || gender);
  useEffect(() => {
    if (stage !== 'identify' || identifyDataEntered) armBackGuard();
  }, [stage, identifyDataEntered, armBackGuard]);

  // Callback step
  const [cbMessage, setCbMessage] = useState('');
  const [helpEmail, setHelpEmail] = useState('');
  const [helpPhone, setHelpPhone] = useState('');

  // Register step
  const [regNotes, setRegNotes] = useState('');

  // Trial step
  const [trialNotes, setTrialNotes] = useState('');
  const [trialTime, setTrialTime] = useState('');

  // Payment
  const [payCategory, setPayCategory] = useState<{ id: string; label: string } | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMethod, setPayMethod] = useState<'paynow' | 'bank_transfer'>('bank_transfer');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const proofScan = usePaymentProofScan();
  // Pay existing outstanding invoice(s)
  const [payInvoices, setPayInvoices] = useState<ChatInvoice[]>([]);
  const [pendingMembership, setPendingMembership] = useState<{ tier: MembershipTier; price: number; name: string; targetId: string | null } | null>(null);
  const [payInvProofFile, setPayInvProofFile] = useState<File | null>(null);
  const payInvClientRef = useRef(newClientRef());
  // One reference per checkout; a retry or double tap reuses it so no duplicate is created.
  const checkoutClientRef = useRef(newClientRef());
  const submitLockRef = useRef(false);
  const [lastTxn, setLastTxn] = useState<{ reference: string; amount: number | null; label: string } | null>(null);
  const payInvScan = usePaymentProofScan();
  const [gradingDefaultLogged, setGradingDefaultLogged] = useState(false);
  const [selectedGradingSlotId, setSelectedGradingSlotId] = useState('');
  const [selectedFoundationLevels, setSelectedFoundationLevels] = useState<Set<string>>(new Set());
  // Per-product draft state for non-grading flow (picked + variant + term selections)
  type RowDraft = { picked: boolean; size: string; color: string; gender: string; termId: string; qty: number; plan?: FeePaymentPlan | undefined };
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowDraft>>({});
  const feePreferenceAppliedRef = useRef(false);
  // School fees: sibling discount and 4-week plan locks per term
  const [siblingDiscount, setSiblingDiscount] = useState(0);
  const [leOpenSignal, setLeOpenSignal] = useState(0);
  const { data: limitedEditions = [] } = useQuery({
    queryKey: ['hello-limited-editions', branchId],
    queryFn: () => getPublicLimitedEditions(branchId),
    enabled: !!branchId,
    staleTime: 60_000,
  });
  const [lockedPlans, setLockedPlans] = useState<Record<string, FeePaymentPlan | null>>({});
  const [pendingPreorder, setPendingPreorder] = useState<{
    product: ChatProduct;
    size: string | null;
    selectedOptions?: Record<string, string | null> | undefined;
    gradingSlotId?: string | null | undefined;
    termId?: string | null | undefined;
    termName?: string | null | undefined;
    qty?: number | undefined;
  } | null>(null);

  // Lesson schedule/reschedule (calendar-based)
  const [lessonNotes, setLessonNotes] = useState('');
  const [cancellations, setCancellations] = useState<Record<string, import('@/services/publicChatService').LessonChangeItem>>({});
  const [newBookings, setNewBookings] = useState<Record<string, import('@/services/publicChatService').LessonChangeItem>>({});
  const [pickedDate, setPickedDate] = useState<Date | undefined>(undefined);
  const [slotDialogOpen, setSlotDialogOpen] = useState(false);
  const [calMonth, setCalMonth] = useState<Date | undefined>(undefined);
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);

  // School fees: plan lessons before paying
  type PlannedLesson = { date: string; start_time: string; end_time: string; timetable_id: string | null; class_type: string | null };
  const [plannedSlots, setPlannedSlots] = useState<Record<string, PlannedLesson>>({});
  const [planPickedDate, setPlanPickedDate] = useState<Date | undefined>(undefined);
  const [planCalMonth, setPlanCalMonth] = useState<Date | undefined>(undefined);

  // Update personal information
  const [piFirstName, setPiFirstName] = useState('');
  const [piLastName, setPiLastName] = useState('');
  const [piLastNameFirst, setPiLastNameFirst] = useState(false);
  const [piDobDay, setPiDobDay] = useState('');
  const [piDobMonth, setPiDobMonth] = useState('');
  const [piDobYear, setPiDobYear] = useState('');
  const [piEmails, setPiEmails] = useState<string[]>(['', '']);
  const [piPhones, setPiPhones] = useState<string[]>(['', '']);
  // Contacts already on file beyond the two editable slots — kept so saving never removes them.
  const [piExtraEmails, setPiExtraEmails] = useState<string[]>([]);
  const [piExtraPhones, setPiExtraPhones] = useState<string[]>([]);
  const [piLoaded, setPiLoaded] = useState(false);
  const [piSaving, setPiSaving] = useState(false);
  const [piPhotoFile, setPiPhotoFile] = useState<File | null>(null);
  const [piCertificateFile, setPiCertificateFile] = useState<File | null>(null);
  const [piPhotoSaving, setPiPhotoSaving] = useState(false);
  const [piPending, setPiPending] = useState<string[] | null>(null);



  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    data: branches = [],
    isLoading: branchesLoading,
    isError: branchesError,
    refetch: refetchBranches,
  } = useQuery({
    queryKey: ['public-branches-hello'],
    queryFn: getPublicBranches,
  });

  const branch = useMemo(() => branches.find(b => b.id === branchId), [branches, branchId]);
  const [termPricesVersion, setTermPricesVersion] = useState(0);
  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    supabase.rpc('get_term_unit_prices' as any, { p_branch_id: branchId }).then(({ data }) => {
      if (cancelled) return;
      helloTermPrices.clear();
      ((data as any[]) || []).forEach(r => helloTermPrices.set(`${r.product_id}:${r.term_id}`, Number(r.unit_price)));
      setTermPricesVersion(v => v + 1);
    });
    return () => { cancelled = true; };
  }, [branchId]);
  const { visible: localBranches, toggle: showAllBranches } = useLocalBranches(branches, (b: any) => b.country, branchId, (b: any) => b.id);
  const curSym = branch?.country?.toLowerCase() === 'australia' ? 'A$' : 'S$';

  const dob = useMemo(() => {
    if (!dobDay || dobMonth === '' || !dobYear) return null;
    const d = String(parseInt(dobDay)).padStart(2, '0');
    const m = String(parseInt(dobMonth) + 1).padStart(2, '0');
    return `${dobYear}-${m}-${d}`;
  }, [dobDay, dobMonth, dobYear]);

  // Pre-fill from a link (e.g. the registration form spotting an existing student).
  const autoIdentifyRef = useRef(false);
  const autoPersonalInfoRef = useRef(false);
  const [autoIdentifyPending, setAutoIdentifyPending] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fn = params.get('first_name');
    const ln = params.get('last_name');
    const d = params.get('dob');
    const g = params.get('gender');
    const bid = params.get('branch_id');
    if (!fn && !ln && !d && !bid) return;
    if (fn) setFirstName(fn);
    if (ln) setLastName(ln);
    if (g) setGender(g);
    if (bid) setBranchId(bid);
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      const [y, m, day] = d.split('-');
      setDobYear(y!);
      setDobMonth(String(parseInt(m!) - 1));
      setDobDay(String(parseInt(day!)));
    }
    // Staff "Open /hello" link: pre-fill only, no automatic identify; clear details from the address bar.
    if (params.get('prefill') === '1') {
      window.history.replaceState(window.history.state, '', window.location.pathname);
      return;
    }
    if (fn && bid) {
      autoPersonalInfoRef.current = params.get('action') === 'personal_info';
      setAutoIdentifyPending(true);
    }
  }, []);

  const { data: paymentOptions } = useQuery({
    queryKey: ['public-payment-options-hello', branchId],
    queryFn: () => getPublicPaymentOptions(branchId, 'White'),
    enabled: !!branchId && (stage === 'payment_pay' || stage === 'pay_invoice'),
  });

  const { data: availableCredit = 0, refetch: refetchCredit, isPending: creditPending, isFetching: creditFetching, isError: creditError } = useQuery({
    queryKey: ['hello-student-credit', sessionId, matched?.id],
    queryFn: () => getChatStudentCredit(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && sessionLinked,
    retry: 2,
  });

  const { data: gradingEligibility } = useQuery({
    queryKey: ['hello-grading-eligibility', sessionId, matched?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('hello_grading_eligibility' as any, { p_session_id: sessionId, p_student_id: matched!.id } as any);
      if (error) throw error;
      return data as { ready: boolean; paid: boolean };
    },
    enabled: !!sessionId && !!matched?.id && sessionLinked,
  });
  const showGradingOption = helloShowsGrading(gradingEligibility);
  const { data: helloCompEvents = [] } = useQuery({
    queryKey: ['public-competition-events'],
    queryFn: getPublicCompetitionEvents,
    staleTime: 60 * 1000,
  });
  const hasOpenCompetition = helloCompEvents.some(e => e.is_active && !isPastDeadline(e.registration_deadline));

  useEffect(() => {
    if ((stage === 'payment_pay' || stage === 'competition' || stage === 'pay_invoice') && sessionLinked && matched?.id) refetchCredit();
  }, [stage, sessionLinked, matched?.id, refetchCredit]);

  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ['hello-products', branchId, payCategory?.id, sessionId, matched?.id, limitedEditions.length],
    queryFn: async () => {
      const raw = await getChatProducts(branchId, payCategory!.id, sessionId, matched?.id);
      // Limited Edition items are ordered only via their pop-up, where design and size are required.
      const leIds = new Set(limitedEditions.map((l) => l.product_id).filter(Boolean));
      const list = raw.filter((p) => !leIds.has(p.product_id) && !(p.metadata as Record<string, unknown> | null)?.["limited_edition"]);
      if (payCategory!.id !== PROTECTION_CATEGORY_ID) return list;
      // Guard packages are bundles (not catalogue products) priced per branch.
      const guards = await getPublicGuardsProducts(branchId).catch(() => []);
      const packages = guards
        .filter((g) => g.item_type === 'package')
        .map((g) => ({
          product_id: `package:${g.item_key}`,
          product_name: g.name,
          base_price: Number(g.price),
          branch_price: Number(g.price),
          requires_size: false,
          available_sizes: null,
          available_variants: {},
          metadata: { item_type: 'package', package_key: g.item_key, description: g.description },
          is_term_based: false,
        }));
      return [...packages, ...list];
    },
    enabled: !!branchId && !!payCategory && stage === 'payment_products',
  });

  // School-fee products are shown in belt-progression order: Little Gaonhae → Foundation to Red → Black Tip & Above.
  const sortedProducts = useMemo(() => {
    if (payCategory?.id !== SCHOOL_FEES_CATEGORY_ID) return products;
    return [...products].sort(compareSchoolFeeProducts);
  }, [products, payCategory?.id]);


  const { data: chatTerms = [] } = useQuery({
    queryKey: ['hello-chat-terms', branchId, sessionId, matched?.id],
    queryFn: () => getChatTermsForStudent(sessionId!, matched!.id, branchId),
    enabled: !!branchId && !!sessionId && !!matched?.id && stage === 'payment_products' && payCategory?.id === SCHOOL_FEES_CATEGORY_ID,
  });

  const { data: latestFeePreference } = useQuery({
    queryKey: ['hello-latest-fee-preference', branchId, sessionId, matched?.id],
    queryFn: () => getChatLatestFeePreference(sessionId!, matched!.id, branchId),
    enabled: !!branchId && !!sessionId && !!matched?.id && stage === 'payment_products' && payCategory?.id === SCHOOL_FEES_CATEGORY_ID,
  });

  const [membershipShowing, setMembershipShowing] = useState(false);
  // 2027 membership prompt before paying (Singapore, no membership yet).
  const { data: membershipOffer, refetch: refetchMembershipOffer } = useQuery({
    queryKey: ['hello-membership-offer', sessionId, matched?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('hello_membership_offer', { p_session_id: sessionId, p_student_id: matched!.id });
      if (error) throw error;
      return data as HelloMembershipOffer;
    },
    // Wait until the visit is tied to the student; asking earlier is refused and the prompt would be skipped.
    enabled: !!sessionId && !!matched?.id && sessionLinked,
    retry: false,
  });
  // "Later" skips only the current payment action, never the rest of the visit.
  const feesSkipMembershipRef = useRef(false);
  const ensureMembershipEligible = async (): Promise<boolean> => {
    if (!sessionId || !matched?.id) return false;
    try {
      const r = await refetchMembershipOffer();
      return !!(r.data ?? membershipOffer)?.eligible;
    } catch { return !!membershipOffer?.eligible; }
  };
  const [membershipAsk, setMembershipAsk] = useState<null | { kind: 'standalone' } | { kind: 'invoices'; invoices: ChatInvoice[] } | { kind: 'fees'; withSchedule: boolean }>(null);
  const [membershipSaving, setMembershipSaving] = useState(false);
  const membershipPromptAllowed = !!membershipOffer?.eligible && !!matched?.id;
  const membershipAction = membershipPaymentAction(membershipOffer);
  const { data: pastInvoices, isLoading: pastInvoicesLoading, refetch: refetchPastInvoices } = useQuery({
    queryKey: ['hello-past-invoices', sessionId, matched?.id],
    queryFn: () => getChatInvoices(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && (stage === 'past_invoices' || stage === 'matched'),
  });

  const [outstandingDismissedFor, setOutstandingDismissedFor] = useState<string | null>(null);
  const outstandingInvoices = useMemo(
    () => (pastInvoices?.invoices || []).filter(
      (inv) => Number(inv.balance_due) > 0.009 && !['cancelled', 'refunded'].includes(String(inv.status || '').toLowerCase()),
    ),
    [pastInvoices],
  );
  const [noticesDoneFor, setNoticesDoneFor] = useState<string | null>(null);
  const showOutstandingPopup = stage === 'matched' && !!matched?.id && noticesDoneFor === matched.id
    && outstandingDismissedFor !== matched.id && outstandingInvoices.length > 0;

  const { data: shopAvailability } = useQuery({
    queryKey: ['hello-shop-availability', branchId, sessionId, matched?.id],
    queryFn: async () => {
      const [u, p, f] = await Promise.all([
        getChatProducts(branchId!, UNIFORMS_CATEGORY_ID, sessionId, matched?.id).catch(() => null),
        getChatProducts(branchId!, PROTECTION_CATEGORY_ID, sessionId, matched?.id).catch(() => null),
        getChatProducts(branchId!, SCHOOL_FEES_CATEGORY_ID, sessionId, matched?.id).catch(() => null),
      ]);
      return { [UNIFORMS_CATEGORY_ID]: u ? u.length > 0 : true, [PROTECTION_CATEGORY_ID]: p ? p.length > 0 : true, [SCHOOL_FEES_CATEGORY_ID]: f ? f.length > 0 : true } as Record<string, boolean>;
    },
    enabled: !!branchId && stage === 'matched',
    staleTime: 60 * 1000,
  });
  const { data: progressCards = [], refetch: refetchCards } = useQuery({
    queryKey: ['hello-progress-cards', sessionId, matched?.id],
    queryFn: () => helloProgressCards(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && sessionLinked, retry: false,
  });
  const [cardPopupDismissed, setCardPopupDismissed] = useState<string | null>(null);
  const unviewedCard = progressCards.find((c) => !c.viewed_at);
  const [gradingPopupDismissed, setGradingPopupDismissed] = useState<string | null>(null);
  const showGradingReadyPopup = stage === 'matched' && !!matched?.id && showGradingOption && noticesDoneFor === matched.id && !showOutstandingPopup && gradingPopupDismissed !== matched.id;
  const showCardPopup = stage === 'matched' && !!unviewedCard && noticesDoneFor === matched?.id && !showOutstandingPopup && !showGradingReadyPopup && cardPopupDismissed !== unviewedCard.id;
  const openCard = async (c: StudentCard) => {
    await downloadStudentCard(c);
    if (!c.viewed_at && sessionId && matched?.id) { helloMarkCardViewed(sessionId, matched.id, c.id).then(() => refetchCards()).catch(() => {}); }
  };
  const startGradingFlow = () => {
    const cat = CATEGORIES.find(c => c.id === GRADING_CATEGORY_ID);
    if (cat) { setPayCategory(cat); setCart([]); goTo('payment_products'); }
  };

  const { data: personalInfo, isLoading: personalInfoLoading, isFetching: personalInfoFetching, refetch: refetchPersonalInfo } = useQuery({
    queryKey: ['hello-personal-info', sessionId, matched?.id],
    queryFn: () => getChatStudentPersonalInfo(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && (stage === 'personal_info' || stage === 'competition'),
  });
  const { data: savedPhotoUrl, refetch: refetchSavedPhoto } = useQuery({
    queryKey: ['hello-saved-photo', sessionId, matched?.id],
    queryFn: () => getHelloStudentPhoto(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && !!personalInfo?.has_passport_photo && (stage === 'personal_info' || stage === 'competition'),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const { data: savedCertificateUrl, refetch: refetchSavedCertificate } = useQuery({
    queryKey: ['hello-saved-certificate', sessionId, matched?.id],
    queryFn: () => getHelloStudentCertificate(sessionId!, matched!.id),
    enabled: !!sessionId && !!matched?.id && !!personalInfo?.has_poom_dan_certificate && (stage === 'personal_info' || stage === 'competition'),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (!personalInfo || piLoaded) return;
    setPiFirstName(personalInfo.first_name || '');
    setPiLastName(personalInfo.last_name || '');
    setPiLastNameFirst(personalInfo.last_name_first);
    const emails = [personalInfo.email || '', ...(personalInfo.alt_emails || [])];
    const phones = [personalInfo.phone || '', ...(personalInfo.alt_phones || [])];
    setPiEmails([emails[0] || '', emails[1] || '']);
    setPiPhones([phones[0] || '', phones[1] || '']);
    // Anything already on file beyond the two editable slots stays on the record.
    setPiExtraEmails(emails.slice(2).map(e => (e || '').trim()).filter(Boolean));
    setPiExtraPhones(phones.slice(2).map(p => (p || '').trim()).filter(Boolean));
    if (personalInfo.date_of_birth) {
      const [y, m, d] = String(personalInfo.date_of_birth).slice(0, 10).split('-');
      if (y && m && d) {
        setPiDobYear(String(parseInt(y)));
        setPiDobMonth(String(parseInt(m) - 1));
        setPiDobDay(String(parseInt(d)));
      }
    }
    setPiLoaded(true);
  }, [personalInfo, piLoaded]);

  const handleSavePersonalInfo = async () => {
    if (!sessionId || !matched?.id) return;
    if (!piFirstName.trim()) {
      toast.error('Please enter a first name');
      return;
    }
    const dedupe = (values: string[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const v of values) {
        const key = v.replace(/\s+/g, '').toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(v);
      }
      return out;
    };
    const emails = dedupe([...piEmails.map(e => e.trim()), ...piExtraEmails]).filter(Boolean);
    const phones = dedupe([...piPhones.map(p => p.trim()), ...piExtraPhones]).filter(Boolean);
    for (const e of piEmails.map(v => v.trim()).filter(Boolean)) {
      if (isBlockedEmail(e)) {
        toast.error(BLOCKED_EMAIL_MESSAGE);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
        toast.error(`${e} is not a valid email address`);
        return;
      }
    }
    let piDob: string | null = null;
    if (piDobDay && piDobMonth !== '' && piDobYear) {
      piDob = `${piDobYear}-${String(parseInt(piDobMonth) + 1).padStart(2, '0')}-${String(parseInt(piDobDay)).padStart(2, '0')}`;
    }
    setPiSaving(true);
    try {
      if (piPhotoFile) {
        setPiPhotoSaving(true);
        await saveHelloStudentPhoto(sessionId, matched.id, piPhotoFile);
        setPiPhotoFile(null);
        await refetchPersonalInfo();
        await refetchSavedPhoto();
      }
      if (piCertificateFile) {
        await saveHelloStudentCertificate(sessionId, matched.id, piCertificateFile);
        setPiCertificateFile(null);
        await refetchPersonalInfo();
        await refetchSavedCertificate();
      }
      const res = await updateChatStudentPersonalInfo({
        session_id: sessionId,
        student_id: matched.id,
        first_name: piFirstName.trim().toUpperCase(),
        last_name: piLastName.trim().toUpperCase(),
        date_of_birth: piDob,
        last_name_first: piLastNameFirst,
        emails,
        phones,
      });
      setPiPending(res.pendingFields);
      if (res.pendingFields.length > 0) {
        toast.success('Contact details saved. Name / birth date changes were sent for staff approval.');
      } else {
        toast.success('Your details have been updated.');
      }
      if (sessionId) logChatEvent(sessionId, 'personal_info_updated').catch(() => {});
    } catch (err: any) {
      toast.error(err?.message || 'Could not save your details');
    } finally {
      setPiSaving(false);
      setPiPhotoSaving(false);
    }
  };

  const handleDownloadInvoice = async (inv: ChatInvoice) => {
    try {
      const template = inv.template;
      const pdfData: InvoiceData = {
        id: inv.id,
        invoice_number: inv.invoice_number,
        issue_date: inv.issue_date,
        due_date: inv.due_date,
        subtotal: inv.subtotal || 0,
        tax_amount: inv.tax_amount || 0,
        discount_amount: inv.discount_amount || 0,
        total_amount: inv.total_amount || 0,
        amount_paid: inv.amount_paid || 0,
        balance_due: inv.balance_due || 0,
        notes: inv.notes,
        status: inv.status,
        student: pastInvoices?.student ? {
          name: pastInvoices.student.name,
          address: pastInvoices.student.address,
          phone: pastInvoices.student.phone,
          email: pastInvoices.student.email,
        } : undefined,
        items: (inv.items || []).map((item): InvoiceItem => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_amount: item.total_amount,
          tax_rate: item.tax_rate || 0,
          tax_amount: item.tax_amount || 0,
          metadata: item.metadata!,
          term_info: item.term_info || undefined,
          grading_info: item.grading_info || undefined,
        })),
        template: template!,
      };
      await downloadInvoicePDF(pdfData);
      toast.success('Invoice PDF downloaded');
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? e.message : 'Failed to generate PDF');
    }
  };

  const isGradingMatched =
    !!matched && payCategory?.id === GRADING_CATEGORY_ID && stage === 'payment_products';

  const { data: completedStages = [] } = useQuery({
    queryKey: ['hello-completed-stages', matched?.id],
    queryFn: () => getStudentCompletedGradingStages(matched!.id),
    enabled: isGradingMatched,
  });

  const gradingDefault = useMemo(() => {
    if (!isGradingMatched || products.length === 0) return null;
    return computeNextGradingDefault(matched!.current_belt, completedStages, products, ageOn(dob));
  }, [isGradingMatched, matched, completedStages, products, dob]);

  const FOUNDATION_LEVELS = ['Foundation 1', 'Foundation 2', 'Foundation 3'] as const;
  // Foundation only: steps already paid and not yet graded are skipped.
  const { data: paidFoundationSteps = [] } = useQuery({
    queryKey: ['hello-paid-foundation', matched?.id, sessionId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('hello_paid_pending_foundation', { p_session_id: sessionId, p_student_id: matched!.id });
      if (error) return [] as string[];
      return (data || []) as string[];
    },
    enabled: isGradingMatched && !!sessionId && !!matched?.id,
  });
  const foundationStartBelt = useMemo(
    () => foundationStartLevel(matched?.current_belt ?? null, paidFoundationSteps),
    [matched, paidFoundationSteps],
  );
  const isSGFoundation = useMemo(() => (
    isGradingMatched
    && (branch?.country?.toLowerCase() === 'singapore')
    && !!matched?.current_belt
    && (FOUNDATION_LEVELS as readonly string[]).includes(matched.current_belt)
  ), [isGradingMatched, branch, matched]);

  const findFoundationProduct = useCallback((level: string): ChatProduct | undefined =>
    products.find(p => p.product_name.trim().toLowerCase().startsWith(`${level.toLowerCase()} >>`)),
  [products]);

  // Resolved grading products that will be added to cart on Continue.
  const selectedGradingProducts = useMemo<ChatProduct[]>(() => {
    if (!isGradingMatched) return [];
    if (isSGFoundation) {
      return (FOUNDATION_LEVELS as readonly string[])
        .filter(l => selectedFoundationLevels.has(l))
        .map(l => findFoundationProduct(l))
        .filter((p): p is ChatProduct => !!p);
    }
    return gradingDefault?.product ? [gradingDefault.product] : [];
  }, [isGradingMatched, isSGFoundation, selectedFoundationLevels, findFoundationProduct, gradingDefault]);

  const selectedGradingProductIdsKey = useMemo(
    () => selectedGradingProducts.map(p => p.product_id).sort().join(','),
    [selectedGradingProducts],
  );

  const { data: gradingSlots = [], isLoading: gradingSlotsLoading } = useQuery({
    queryKey: ['hello-grading-slots', branchId, selectedGradingProductIdsKey, dob, matched?.current_belt],
    queryFn: () => getPublicGradingSlots(
      branchId,
      selectedGradingProducts.map(p => p.product_id),
      dob,
      (isSGFoundation ? foundationStartBelt : null) ?? matched?.current_belt ?? null,
    ),
    enabled: !!branchId && selectedGradingProducts.length > 0 && isGradingMatched,
  });

  // Default: pre-check the student's current Foundation level (the mandatory next grading).
  useEffect(() => {
    if (isSGFoundation && selectedFoundationLevels.size === 0 && matched?.current_belt) {
      if (foundationStartBelt) setSelectedFoundationLevels(new Set([foundationStartBelt]));
    }
  }, [isSGFoundation, matched, selectedFoundationLevels.size, foundationStartBelt]);
  // Re-anchor when the paid-step lookup arrives after the default was set.
  useEffect(() => {
    if (!isSGFoundation || !foundationStartBelt) return;
    const levels = FOUNDATION_LEVELS as readonly string[];
    const start = levels.indexOf(foundationStartBelt);
    if ([...selectedFoundationLevels].some(l => levels.indexOf(l) < start)) {
      setSelectedFoundationLevels(new Set([...selectedFoundationLevels].filter(l => levels.indexOf(l) >= start).concat(foundationStartBelt)));
    }
  }, [isSGFoundation, foundationStartBelt, selectedFoundationLevels]);

  useEffect(() => {
    if (gradingDefault && sessionId && !gradingDefaultLogged) {
      logChatEvent(sessionId, 'grading_default_applied', {
        current_belt: matched?.current_belt ?? null,
        completed_stages: completedStages,
        defaulted_product_id: gradingDefault.product?.product_id ?? null,
        reason: gradingDefault.reason,
      }).catch(() => {});
      setGradingDefaultLogged(true);
    }
  }, [gradingDefault, sessionId, gradingDefaultLogged, completedStages, matched]);

  useEffect(() => {
    // Reset grading default state when leaving products step or changing category.
    if (stage !== 'payment_products' || payCategory?.id !== GRADING_CATEGORY_ID) {
      setGradingDefaultLogged(false);
      setSelectedGradingSlotId('');
      setSelectedFoundationLevels(new Set());
    }
    if (stage !== 'payment_products') {
      setRowDrafts({});
      feePreferenceAppliedRef.current = false;
    }
  }, [stage, payCategory]);

  useEffect(() => {
    if (
      feePreferenceAppliedRef.current ||
      !latestFeePreference ||
      products.length === 0 ||
      chatTerms.length === 0 ||
      Object.values(rowDrafts).some(draft => draft?.picked)
    ) return;

    const matchingProduct = products.find(product =>
      product.product_id === latestFeePreference.product_id ||
      product.product_name.trim().toLowerCase() === latestFeePreference.product_name.trim().toLowerCase()
    );
    if (!matchingProduct) {
      feePreferenceAppliedRef.current = true;
      return;
    }

    const today = toISODate(new Date());
    const currentTerm = chatTerms.find(term => !term.is_paid && term.start_date <= today && term.end_date >= today);
    const defaultTerm = currentTerm && lockedPlans[currentTerm.term_id] === 'four_weeks'
      ? currentTerm
      : chatTerms.find(term => !term.is_paid && term.start_date > today) || chatTerms.find(term => !term.is_paid);
    if (!defaultTerm) return;

    const existingDraft = rowDrafts[matchingProduct.product_id];
    const lockedPlan = lockedPlans[defaultTerm.term_id];
    setRowDrafts(previous => ({
      ...previous,
      [matchingProduct.product_id]: {
        picked: true,
        size: existingDraft?.size || '',
        color: existingDraft?.color || '',
        gender: existingDraft?.gender || matched?.gender || gender || '',
        termId: defaultTerm.term_id,
        qty: Math.max(1, defaultTerm.remaining_weeks ?? defaultTerm.total_weeks ?? 1),
        plan: lockedPlan === 'four_weeks' ? 'four_weeks' : latestFeePreference.payment_plan,
      },
    }));
    feePreferenceAppliedRef.current = true;
  }, [latestFeePreference, products, chatTerms, rowDrafts, lockedPlans, matched?.gender, gender]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [stage, cart.length]);

  const dobDisplay = useMemo(() => {
    if (!dob) return '';
    return `${dobDay.padStart(2,'0')}/${String(parseInt(dobMonth)+1).padStart(2,'0')}/${dobYear}`;
  }, [dob, dobDay, dobMonth, dobYear]);

  const yearOptions = useMemo(() => {
    const now = new Date().getFullYear();
    const arr: number[] = [];
    for (let y = now; y >= 1950; y--) arr.push(y);
    return arr;
  }, []);

  const daysInMonth = useMemo(() => {
    const m = dobMonth === '' ? 0 : parseInt(dobMonth);
    const y = dobYear === '' ? 2000 : parseInt(dobYear);
    return new Date(y, m + 1, 0).getDate();
  }, [dobMonth, dobYear]);

  const cartTotal = useMemo(
    () => cart.reduce(
      (s, c) => s + Math.max(0, getDisplayPrice(c.product, branch?.country, c.termId) * c.qty - (c.discount || 0)),
      0,
    ),
    [cart, branch?.country, termPricesVersion],
  );

  // Sibling discount for the matched student (term payments only)
  useEffect(() => {
    let cancelled = false;
    if (!matched?.id) { setSiblingDiscount(0); return; }
    getPublicSiblingDiscount(matched.id).then(v => { if (!cancelled) setSiblingDiscount(v); });
    return () => { cancelled = true; };
  }, [matched?.id]);

  // Sibling discount only once per student per term.
  const [siblingUsedTerms, setSiblingUsedTerms] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let cancelled = false;
    if (!matched?.id || !chatTerms?.length) { setSiblingUsedTerms(prev => (Object.keys(prev).length ? {} : prev)); return; }
    Promise.all(chatTerms.map(async (t: any) => [t.term_id, await siblingDiscountUsed(matched.id, t.term_id)] as const))
      .then(rows => { if (!cancelled) setSiblingUsedTerms(Object.fromEntries(rows)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matched?.id, chatTerms.map((t: any) => t.term_id).join(',')]);

  // 4-week plan locks for terms the student is choosing (plus all offered terms,
  // so the default term choice knows about an existing 4-week lock)
  useEffect(() => {
    if (!matched?.id) return;
    const termIds = [
      ...Object.values(rowDrafts).map(d => d?.termId),
      ...(chatTerms || []).map(t => t.term_id),
    ].filter((t): t is string => !!t && !(t in lockedPlans));
    if (termIds.length === 0) return;
    let cancelled = false;
    Promise.all(termIds.map(async t => [t, await getLockedPlanForTerm(matched.id, t)] as const))
      .then(pairs => {
        if (cancelled) return;
        setLockedPlans(prev => {
          const next = { ...prev };
          pairs.forEach(([t, p]) => { next[t] = p; });
          return next;
        });
      });
    return () => { cancelled = true; };
  }, [matched?.id, rowDrafts, lockedPlans, chatTerms]);
  const isSGBranch = branch?.country?.toLowerCase() === 'singapore';
  const isAUBranch = branch?.country?.toLowerCase() === 'australia';
  const GST_RATE = isSGBranch ? 0.09 : isAUBranch ? 0.10 : 0;
  // GST mode follows the latest term in the cart (Singapore GST-included from 2027 Term 1), mirroring the server.
  const cartLatestTermStart = cart
    .map(c => (chatTerms as any[]).find((t: any) => t.term_id === c.termId)?.start_date)
    .filter(Boolean).sort().slice(-1)[0] ?? null;
  const gstInclusive = taxInclusiveFor(branch?.country, cartLatestTermStart);
  // Membership lines are always GST-included (mirrors `submit_public_chat_invoice`).
  const { gstShown: gstAmount, total: totalWithTax } = helloCartTotals(
    cart.map(c => ({
      amount: Math.max(0, getDisplayPrice(c.product, branch?.country, c.termId) * c.qty - (c.discount || 0)),
      gstIncluded: !!c.product.metadata?.["membership_tier"],
    })), GST_RATE, gstInclusive);
  const cartHasMembership = cart.some(c => !!c.product.metadata?.["membership_tier"]);
  const gstLabel = `GST (${Math.round(GST_RATE * 100)}%${gstInclusive ? ' incl.' : ''})${cartHasMembership && !gstInclusive ? ' on other items only' : ''}`;
  const payableTotal = totalWithTax;
  const creditReady = !creditPending && !creditFetching && !creditError;
  const creditToUse = Math.max(0, Math.min(Number(availableCredit) || 0, payableTotal));
  const creditRemaining = Math.max(0, (Number(availableCredit) || 0) - creditToUse);
  const amountDue = Math.max(0, Number((payableTotal - creditToUse).toFixed(2)));
  const fullyCoveredByCredit = creditToUse > 0 && amountDue < 0.01;


  // PayNow is Singapore-only. Force bank transfer for any non-SG branch, even if
  // branch data loads late or a stale payMethod is present.
  const paynowAllowed = isSGBranch;
  const allowedPayMethods: Array<'paynow' | 'bank_transfer'> = paynowAllowed
    ? ['paynow', 'bank_transfer']
    : ['bank_transfer'];
  useEffect(() => {
    if (!paynowAllowed && payMethod === 'paynow') {
      setPayMethod('bank_transfer');
    } else if (paynowAllowed && payMethod !== 'paynow' && payMethod !== 'bank_transfer') {
      setPayMethod('paynow');
    }
  }, [paynowAllowed, payMethod]);
  useEffect(() => {
    // On branch change, reset default: PayNow for SG, Bank Transfer elsewhere.
    setPayMethod(paynowAllowed ? 'paynow' : 'bank_transfer');
  }, [paynowAllowed]);

  // Identify -> match
  const handleIdentify = async () => {
    if (!firstName.trim() || !branchId || !dob) {
      toast.error('Please fill first name, date of birth and branch');
      return;
    }
    if (isBlockedEmail(email)) {
      toast.error(BLOCKED_EMAIL_MESSAGE);
      return;
    }
    setSubmitting(true);
    try {
      const sid = await createChatSession({
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob || null,
        branch_id: branchId,
        gender: gender || null,
        email: email || null,
        phone: phone || null,
      });
      setSessionId(sid);
      await logChatEvent(sid, 'identify_submitted');
      const m = await matchStudentByIdentity(firstName, lastName, dob || null, branchId, {
        gender: gender || null,
        email: email || null,
        phone: phone || null,
      });
      if (m) {
        setSessionLinked(false);
        setMatched(m);
        // Persist match on the session so SECURITY DEFINER RPCs validate
        try {
          const { updateSessionMatchAndOutcome } = await import('@/services/publicChatService');
          await updateSessionMatchAndOutcome(sid, m.id, null);
        } catch (err) {
          console.warn('Could not persist matched_student_id', err);
        }
        setSessionLinked(true);
        await logChatEvent(sid, 'student_matched', { student_id: m.id });
        if (autoPersonalInfoRef.current) {
          autoPersonalInfoRef.current = false;
          setPiLoaded(false);
          setPiPending(null);
          goTo('personal_info');
        } else {
          goTo('matched');
        }
      } else {
        await logChatEvent(sid, 'no_student_match');
        goTo('choice');
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || 'Could not start chat session');
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-run identify once when the page was opened with pre-filled details.
  useEffect(() => {
    if (!autoIdentifyPending || autoIdentifyRef.current) return;
    if (!firstName.trim() || !branchId || !dob) return;
    autoIdentifyRef.current = true;
    setAutoIdentifyPending(false);
    void handleIdentify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoIdentifyPending, firstName, branchId, dob]);

  const openCallback = async () => {
    if (sessionId) await logChatEvent(sessionId, 'callback_opened');
    goTo('callback');
  };

  const handleSubmitCallback = async () => {
    if (!sessionId) return;
    if (!cbMessage.trim()) {
      toast.error('Please tell us how we can help');
      return;
    }
    setSubmitting(true);
    try {
      await submitCallback({
        session_id: sessionId,
        branch_id: branchId || null,
        branch_name: branch?.name || null,
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob,
        contact_phone: phone || null,
        contact_email: email || null,
        message: cbMessage.trim(),
        type: 'general_callback',
        matched_student_id: sessionLinked && matched?.id ? matched.id : null,
      });
      goTo('callback_done');
    } catch (e: any) {
      toast.error(e?.message || 'Could not send your message');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRegister = async () => {
    if (!sessionId) return;
    setSubmitting(true);
    try {
      await submitInlineRegistration({
        session_id: sessionId,
        branch_id: branchId,
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob!,
        gender: gender || null,
        email: email || null,
        phone: phone || null,
        notes: regNotes || null,
      });
      goTo('register_done');
    } catch (e: any) {
      toast.error(e?.message || 'Could not submit registration');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitTrial = async () => {
    if (!sessionId) return;
    setSubmitting(true);
    try {
      await submitCallback({
        session_id: sessionId,
        branch_id: branchId,
        branch_name: branch?.name || null,
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob,
        contact_phone: phone || null,
        contact_email: email || null,
        message: `Free trial request${trialNotes ? `: ${trialNotes}` : ''}`,
        preferred_time: trialTime || null,
        type: 'trial_lead',
      });
      goTo('trial_done');
    } catch (e: any) {
      toast.error(e?.message || 'Could not submit trial request');
    } finally {
      setSubmitting(false);
    }
  };

  const addToCart = (
    p: ChatProduct,
    size: string | null,
    selectedOptions?: Record<string, string | null>,
    gradingSlotId?: string | null,
    termId?: string | null,
    termName?: string | null,
    qty?: number,
  ) => {
    if (p.requires_size && !size) {
      toast.error('Please pick a size');
      return;
    }
    if (payCategory?.id === GRADING_CATEGORY_ID && !gradingSlotId) {
      toast.error('Please pick a grading slot');
      return;
    }
    if (p.is_term_based && !termId) {
      toast.error('Please pick a term');
      return;
    }
    if (isPreorderProduct(p)) {
      setPendingPreorder({ product: p, size, selectedOptions, gradingSlotId, termId, termName, qty });
      return;
    }
    commitCartItem(p, size, selectedOptions, gradingSlotId, termId, termName, qty);
  };

  const commitCartItem = (
    p: ChatProduct,
    size: string | null,
    selectedOptions?: Record<string, string | null>,
    gradingSlotId?: string | null,
    termId?: string | null,
    termName?: string | null,
    qty: number = 1,
  ) => {
    setCart((c) => {
      const optionKey = JSON.stringify(selectedOptions || {});
      const idx = c.findIndex(x =>
        x.product.product_id === p.product_id &&
        x.size === size &&
        x.gradingSlotId === gradingSlotId &&
        x.termId === termId &&
        JSON.stringify(x.selectedOptions || {}) === optionKey
      );
      if (idx >= 0) {
        const next = [...c];
        next[idx] = loose({ ...next[idx], qty: next[idx]!.qty + qty });
        return next;
      }
      return [...c, { product: p, size, selectedOptions, gradingSlotId, termId, termName, qty }];
    });
  };

  const handleSubmitPayment = async () => {
    if (!creditReady) { toast.error('Please wait for your credit balance to load.'); return; }
    if (!sessionId || !branchId || !payCategory || cart.length === 0 || (!proofFile && !fullyCoveredByCredit) || !matched?.id) {
      toast.error('Missing required information');
      return;
    }
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const submitResult = await submitChatPayment({
        client_ref: checkoutClientRef.current,
        session_id: sessionId,
        branch_id: branchId,
        category: payCategory.label,
        items: cart.map(c => ({
          product_id: c.product.metadata?.["package_key"] ? null : c.product.product_id,
          package_key: c.product.metadata?.["package_key"] ?? null,
          product_name: c.product.product_name,
          size: c.size,
          size_variant: c.size,
          selected_options: c.selectedOptions,
          grading_slot_id: c.gradingSlotId ?? null,
          term_id: c.termId ?? null,
          term_name: c.termName ?? null,
          qty: c.qty,
          unit_price: getDisplayPrice(c.product, branch?.country, c.termId),
          payment_plan: c.plan ?? null,
          discount: c.discount || 0,
        })),
        amount: totalWithTax,
        payment_method: payMethod,
        matched_student_id: matched.id,
        proof_file: proofFile,
        contact_first_name: firstName,
        contact_last_name: lastName,
        planned_schedule: (feeCartItem?.termId && Object.keys(plannedSlots).length > 0)
          ? {
              term_id: feeCartItem.termId,
              product_id: feeCartItem.product.product_id,
              slots: Object.values(plannedSlots).map(s => ({
                date: s.date,
                start_time: s.start_time,
                end_time: s.end_time,
                timetable_id: s.timetable_id,
              })),
            }
          : null,
      });
      await recordProofScanForInvoice(sessionId, submitResult.invoice_id, await proofScan.waitForResult());
      setLastTxn(submitResult.invoice_number
        ? { reference: submitResult.invoice_number, amount: totalWithTax, label: payCategory.label }
        : null);
      checkoutClientRef.current = newClientRef();
      setCart([]);
      if (payCategory.id === SCHOOL_FEES_CATEGORY_ID) {
        if (Object.keys(plannedSlots).length > 0) {
          if (submitResult.schedule_saved) {
            toast.success('Payment received. Your lessons are booked, pending verification.');
          } else {
            toast.warning('Payment received, but your lesson times could not be saved. Our staff will confirm your schedule with you.');
          }
          goTo('payment_done');
          return;
        }
        // Schedule booking after payment temporarily disabled — staff confirm lesson times.
        toast.success('Thank you for your payment. Your payment will be verified by our staff.');
        goTo('payment_done');
        return;
      }
      goTo('payment_done');

    } catch (e: any) {
      toast.error(e?.message || 'Could not submit payment');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  // ---- Pay existing outstanding invoice(s) ----
  const payInvTotal = useMemo(
    () => Number((payInvoices.reduce((s, inv) => s + Number(inv.balance_due || 0), 0) + (pendingMembership?.price ?? 0)).toFixed(2)),
    [payInvoices, pendingMembership],
  );
  const payInvCredit = Math.max(0, Math.min(Number(availableCredit) || 0, payInvTotal));
  const payInvCreditRemaining = Math.max(0, (Number(availableCredit) || 0) - payInvCredit);
  const payInvAmountDue = Math.max(0, Number((payInvTotal - payInvCredit).toFixed(2)));
  const payInvFullyCovered = payInvCredit > 0 && payInvAmountDue < 0.01;

  const is2027ClassInvoice = (inv: ChatInvoice) =>
    (inv.items || []).some((it) => !!it.metadata?.term_id && /2027/.test(`${it.term_info ?? ''} ${it.description ?? ''}`));
  const startPayInvoices = async (invoices: ChatInvoice[]) => {
    const hasMembershipLine = invoices.some((inv) => (inv.items || []).some((it) => {
      const md: any = it.metadata || {};
      return !!md.membership_tier || !!md.product_metadata?.membership_tier || /membership/i.test(it.description || '');
    }));
    if (!hasMembershipLine && invoices.some(is2027ClassInvoice) && await ensureMembershipEligible()) {
      setOutstandingDismissedFor(matched?.id ?? null);
      setMembershipAsk({ kind: 'invoices', invoices });
      return;
    }
    openPayInvoices(invoices);
  };
  const openPayInvoices = (invoices: ChatInvoice[], membershipAdded = false) => {
    if (!membershipAdded) setPendingMembership(null);
    setPayInvoices(invoices);
    setPayInvProofFile(null);
    payInvClientRef.current = newClientRef();
    setOutstandingDismissedFor(matched?.id ?? null);
    goTo('pay_invoice');
    const sid = sessionId; const stu = matched?.id;
    if (!sid || !stu) return;
    const ids = invoices.map((i) => i.id);
    if (!ids.length) return; // A standalone quote has no existing invoice to adjust.
    const version = navigationVersion.current;
    prepayRef.current = { sessionId: sid, studentId: stu, invoiceIds: ids };
    const previousAdjustment = prepayPendingRef.current;
    prepayPendingRef.current = (async () => {
      try {
        await previousAdjustment;
        const changed = await applyPrepayDiscount(sid, stu, ids);
        if (version !== navigationVersion.current) return;
        if (membershipAdded) prepayRef.current = { sessionId: sid, studentId: stu, invoiceIds: ids };
        if (changed > 0) {
          prepayRef.current = { sessionId: sid, studentId: stu, invoiceIds: ids };
          const fresh = await getChatInvoices(sid, stu);
          if (version !== navigationVersion.current) return;
          setPayInvoices((cur) => cur.map((c) => fresh.invoices.find((f) => f.id === c.id) ?? c));
          queryClient.invalidateQueries({ queryKey: ['hello-past-invoices'] });
          toast.info('Early payment discount updated for the payment date.');
        }
      } catch (e) {
        console.error('Prepay discount check failed', e);
      }
    })();
  };

  // Early payment discount changes made when opening Pay are undone unless payment completes.
  const prepayPendingRef = useRef<Promise<void>>(Promise.resolve());
  const prepayRef = useRef<{ sessionId: string; studentId: string; invoiceIds: string[] } | null>(null);
  useEffect(() => {
    if (stage === 'pay_invoice' || !prepayRef.current) return;
    const p = prepayRef.current; prepayRef.current = null;
    prepayPendingRef.current = finishHelloAdjustment(prepayPendingRef.current, () => revertPrepayDiscount(p.sessionId, p.studentId, p.invoiceIds))
      .catch((e) => console.error('Prepay revert failed', e))
      .finally(() => queryClient.invalidateQueries({ queryKey: ['hello-past-invoices'] }));
  }, [stage, queryClient]);
  // Banking-app switches preserve checkout selections. Leaving this payment step discards
  // only the unissued selection; existing-invoice discount restoration remains separate.
  useEffect(() => {
    if (stage !== 'pay_invoice') setPendingMembership(null);
  }, [stage]);

  const handlePayInvoices = async () => {
    if (!creditReady) { toast.error('Please wait for your credit balance to load.'); return; }
    if (!sessionId || !branchId || !matched?.id || (payInvoices.length === 0 && !pendingMembership) || (!payInvProofFile && !payInvFullyCovered)) {
      toast.error('Missing required information');
      return;
    }
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await prepayPendingRef.current;
      // The family pays what this screen showed. If the invoices changed meanwhile (an unpaid membership
      // or early discount undone while they were in the banking app), put the choices back first.
      const shownTotal = payInvTotal;
      const owed = (list: ChatInvoice[]) => list.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0);
      let paying = payInvoices;
      let fresh = await getChatInvoices(sessionId, matched.id);
      const current = paying.map((c) => fresh.invoices.find((f) => f.id === c.id));
      if (current.some((c) => !c) || helloPayAmountChanged(shownTotal, owed(current as ChatInvoice[]) + (pendingMembership?.price ?? 0))) {
        const kept = paying.filter((c) => fresh.invoices.some((f) => f.id === c.id)).map((c) => c.id);
        if (kept.length) await applyPrepayDiscount(sessionId, matched.id, kept).catch(() => 0);
        const ids = kept;
        prepayRef.current = { sessionId, studentId: matched.id, invoiceIds: ids };
        fresh = await getChatInvoices(sessionId, matched.id);
        paying = ids.map((id) => fresh.invoices.find((f) => f.id === id)).filter(Boolean) as ChatInvoice[];
        setPayInvoices(paying);
        queryClient.invalidateQueries({ queryKey: ['hello-past-invoices'] });
        if ((!paying.length && !pendingMembership) || helloPayAmountChanged(shownTotal, owed(paying) + (pendingMembership?.price ?? 0))) {
          setPayInvProofFile(null);
          toast.error(`The amount to pay has changed to ${(owed(paying) + (pendingMembership?.price ?? 0)).toFixed(2)}. Please check the amount, then upload your proof again.`, { duration: 15000 });
          return;
        }
      }
      const paymentResult = await payChatInvoices({
        session_id: sessionId,
        student_id: matched.id,
        branch_id: branchId,
        invoice_ids: paying.map((i) => i.id),
        expected_total: shownTotal,
        membership: pendingMembership ? { tier: pendingMembership.tier, targetId: pendingMembership.targetId } : null,
        payment_method: payMethod,
        proof_file: payInvProofFile,
        client_ref: payInvClientRef.current,
        contact_first_name: firstName,
        contact_last_name: lastName,
      });
      prepayRef.current = null;
      setPendingMembership(null);
      void refetchMembershipOffer();
      void queryClient.invalidateQueries({ queryKey: ['hello-membership'] });
      if (payInvProofFile) void scanStoredPayments({ invoiceIds: paymentResult.invoice_ids ?? paying.map((i) => i.id) });
      toast.success('Thank you for your payment. Your payment will be verified by our staff.');
      setLastTxn({
        reference: (paymentResult.invoice_numbers?.length ? paymentResult.invoice_numbers : paying.map((i) => i.invoice_number)).filter(Boolean).join(', '),
        amount: payInvAmountDue,
        label: 'Invoice payment',
      });
      setPayInvoices([]);
      setPayInvProofFile(null);
      queryClient.invalidateQueries({ queryKey: ['hello-past-invoices'] });
      refetchCredit();
      goTo('payment_done');
    } catch (e: any) {
      toast.error(e?.message || 'Could not submit payment');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  // ---- School fees: plan lessons before paying ----
  const feeCartItem = useMemo(() => cart.find(c => !!c.termId) || null, [cart]);
  const planTerm = useMemo(
    () => (feeCartItem?.termId ? chatTerms.find(t => t.term_id === feeCartItem.termId) || null : null),
    [chatTerms, feeCartItem],
  );
  const planEnabled = !!sessionId && !!matched && stage === 'fees_schedule' && !!planTerm;

  const planWeeks = useMemo(() => {
    if (!planTerm) return 0;
    return feeCartItem?.plan === 'four_weeks' ? FOUR_WEEK_WEEKS : Math.max(1, planTerm.remaining_weeks ?? planTerm.total_weeks ?? 1);
  }, [planTerm, feeCartItem]);

  const planLessonsPerWeek = useMemo(() => {
    const raw = (feeCartItem?.product?.metadata as any)?.lessons_per_week;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }, [feeCartItem]);

  const planAllowance = planWeeks * planLessonsPerWeek;

  const { data: planSlots = [] } = useQuery({
    queryKey: ['hello-plan-timetable', sessionId, matched?.id],
    queryFn: () => import('@/services/publicChatService').then(m => m.getBranchTimetableSlots(sessionId!, matched!.id)),
    enabled: planEnabled,
  });

  const planSlotIds = useMemo(() => planSlots.map(s => s.id), [planSlots]);

  const { data: planCapRows = [] } = useQuery({
    queryKey: ['hello-plan-caps', sessionId, matched?.id, planTerm?.term_id, planSlotIds.join(',')],
    queryFn: () => import('@/services/publicChatService').then(m => m.getTermSlotCapacities(sessionId!, matched!.id, planSlotIds, planTerm!.term_id)),
    enabled: planEnabled && planSlotIds.length > 0,
  });

  const { data: planHolidays = [] } = useQuery({
    queryKey: ['hello-plan-holidays', sessionId, matched?.id, planTerm?.start_date, planTerm?.end_date],
    queryFn: () => import('@/services/publicChatService').then(m => m.getBranchHolidays(sessionId!, matched!.id, planTerm!.start_date, planTerm!.end_date)),
    enabled: planEnabled,
  });

  const planHolidaySet = useMemo(() => new Set(planHolidays), [planHolidays]);

  const planCapByDateSlot = useMemo(() => {
    const m: Record<string, number> = {};
    planCapRows.forEach(r => { m[`${r.scheduled_date}_${r.timetable_id}`] = r.booked_count; });
    return m;
  }, [planCapRows]);

  const normalise = (v: string) => v.trim().toLowerCase();

  // Class types / days this package actually pays for
  const planClassTypes = useMemo(() => {
    const raw = (feeCartItem?.product?.metadata as any)?.allowed_class_types;
    if (Array.isArray(raw) && raw.length > 0) {
      return new Set(raw.map((v: string) => normalise(String(v))));
    }
    // Fallback: derive from the package name when metadata is missing
    const name = normalise(feeCartItem?.product?.product_name || '');
    if (name.startsWith('little gaonhae')) return new Set(['little gaonhae']);
    return null;
  }, [feeCartItem]);

  // Team Gaonhae / Private Lesson slots are only bookable when the package
  // explicitly allows that class type (e.g. Little Gaonhae packages must not
  // expose Team Gaonhae classes; Private Lessons only for Private Lesson packages).
  const isSlotAllowedForPackage = (slot: { class_type?: string | null | undefined }) => {
    const ct = normalise(slot.class_type || '');
    if (!ct) return false;
    if (ct.startsWith('private lesson')) return !!planClassTypes?.has('private lesson');
    if (ct.startsWith('team gaonhae')) return !!planClassTypes?.has(ct);
    return !planClassTypes || planClassTypes.has(ct);
  };

  const planLessonDays = useMemo(() => {
    const raw = (feeCartItem?.product?.metadata as any)?.lesson_days;
    if (!Array.isArray(raw) || raw.length === 0) return null;
    return new Set(raw.map((v: string) => normalise(String(v))));
  }, [feeCartItem]);

  const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  const relevantPlanSlots = useMemo(
    () => planSlots.filter(isSlotAllowedForPackage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planSlots, planClassTypes],
  );

  const planSlotsByWeekday = useMemo(() => {
    const m: Record<number, typeof planSlots> = {};
    relevantPlanSlots.forEach(s => {
      if (s.weekday == null) return;
      if (planLessonDays && !planLessonDays.has(WEEKDAY_NAMES[s.weekday]!)) return;
      (m[s.weekday] ||= [] as any).push(s);
    });
    return m;
  }, [relevantPlanSlots, planLessonDays]);

  const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

  // Date range this payment covers
  const planPaidRange = useMemo(() => {
    if (!planTerm) return null;
    const start = new Date(`${planTerm.start_date}T00:00:00`);
    const end = new Date(`${planTerm.end_date}T00:00:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (feeCartItem?.plan === 'four_weeks') {
      const from = start > today ? start : today;
      const to = new Date(from); to.setDate(to.getDate() + 27);
      return { from, to: to > end ? end : to };
    }
    return { from: start > today ? start : today, to: end };
  }, [planTerm, feeCartItem]);

  const planSlotsForDate = (date: Date) => {
    const iso = isoOf(date);
    const all = [...(planSlotsByWeekday[date.getDay()] || []), ...relevantPlanSlots.filter(s => s.specific_dates?.includes(iso))];
    const now = new Date();
    return all.map(s => {
      const booked = (planCapByDateSlot[`${iso}_${s.id}`] || 0) + (plannedSlots[`${iso}_${s.id}`] ? 1 : 0);
      const isFull = booked >= s.max_capacity;
      const isTooLate = now.getTime() >= new Date(`${iso}T${s.start_time}`).getTime() - 60 * 60 * 1000;
      return { ...s, isFull, isTooLate, picked: !!plannedSlots[`${iso}_${s.id}`] };
    });
  };

  const isPlanDateDisabled = (date: Date) => {
    if (!planTerm || !planPaidRange) return true;
    const iso = isoOf(date);
    if (iso < planTerm.start_date || iso > planTerm.end_date) return true;
    if (date < planPaidRange.from || date > planPaidRange.to) return true;
    if (planHolidaySet.has(iso)) return true;
    return !planSlotsForDate(date).some(s => (!s.isFull && !s.isTooLate) || s.picked);
  };

  const isPlanDatePaid = (date: Date) => {
    if (!planPaidRange) return false;
    const iso = isoOf(date);
    if (date < planPaidRange.from || date > planPaidRange.to) return false;
    if (planHolidaySet.has(iso)) return false;
    return (planSlotsByWeekday[date.getDay()] || []).length > 0;
  };

  const plannedDateCounts = useMemo(() => {
    const m: Record<string, number> = {};
    Object.values(plannedSlots).forEach(v => { m[v.date] = (m[v.date] || 0) + 1; });
    return m;
  }, [plannedSlots]);

  const isPlanDatePicked = (date: Date) => !!plannedDateCounts[isoOf(date)];

  const togglePlannedSlot = (date: Date, slot: { id: string; start_time: string; end_time: string; class_type: string }) => {
    const iso = isoOf(date);
    const key = `${iso}_${slot.id}`;
    setPlannedSlots(prev => {
      const next = { ...prev };
      if (next[key]) { delete next[key]; return next; }
      if (Object.keys(next).length >= planAllowance) {
        toast.error(`You can plan up to ${planAllowance} lesson${planAllowance === 1 ? '' : 's'} for this payment`);
        return prev;
      }
      next[key] = {
        date: iso,
        start_time: slot.start_time,
        end_time: slot.end_time,
        timetable_id: slot.id,
        class_type: slot.class_type,
      };
      return next;
    });
  };

  const plannedList = useMemo(
    () => Object.entries(plannedSlots)
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time)),
    [plannedSlots],
  );

  /** Validate the picked fee/product rows and build the cart. Returns null when invalid. */
  const buildProductCart = (): CartItem[] | null => {
    const pickedEntries = products
      .map(p => ({ p, d: rowDrafts[p.product_id] }))
      .filter(x => x.d?.picked);
    if (pickedEntries.length === 0) {
      toast.error('Please select at least one item');
      return null;
    }
    const newCart: CartItem[] = [];
    for (const { p, d } of pickedEntries) {
      const sizes = p.requires_size ? (p.available_sizes || getVariantArray(p, 'sizes')) : [];
      const colors = getVariantArray(p, 'colors');
      const genders = getVariantArray(p, 'genders');
      const showTerms = p.is_term_based && (chatTerms || []).some(t => !t.is_paid);
      if (p.requires_size && sizes.length > 0 && !d!.size) { toast.error(`Pick size for ${p.product_name}`); return null; }
      if (colors.length > 0 && !d!.color) { toast.error(`Pick colour for ${p.product_name}`); return null; }
      if (genders.length > 0 && !d!.gender) { toast.error(`Pick gender for ${p.product_name}`); return null; }
      if (showTerms && !d!.termId) { toast.error(`Pick term for ${p.product_name}`); return null; }
      const selectedOptions = { size: d!.size || null, color: d!.color || null, gender: d!.gender || null };
      const sizeVariant = [d!.size, d!.color, d!.gender].filter(Boolean).join(' / ') || null;
      const term = showTerms ? (chatTerms.find(t => t.term_id === d!.termId) || null) : null;
      const termName = term?.term_name ?? null;
      const locked = d!.termId ? lockedPlans[d!.termId] : null;
      const plan: FeePaymentPlan = locked === 'four_weeks' ? 'four_weeks' : (d!.plan || 'term');
      const weeks = plan === 'four_weeks' ? FOUR_WEEK_WEEKS : Math.max(1, term?.remaining_weeks ?? term?.total_weeks ?? 1);
      const fullWeeks = term?.remaining_weeks ?? term?.total_weeks ?? null;
      const partialLine = !!fullWeeks && weeks < fullWeeks;
      const siblingForLine = showTerms && (partialLine || !(d!.termId && siblingUsedTerms[d!.termId])) ? siblingAmountFor(weeks, fullWeeks, siblingDiscount || 0) : 0;
      const planDiscount = showTerms
        ? (plan === 'term' ? earlyPaymentDiscountFor(term?.start_date, weeks, term?.total_weeks, undefined, branchId) : 0) + siblingForLine
        : 0;
      newCart.push({
        product: p,
        size: sizeVariant,
        selectedOptions,
        gradingSlotId: null,
        termId: showTerms ? d!.termId : null,
        termName,
        plan: showTerms ? plan : undefined,
        discount: planDiscount,
        qty: showTerms ? weeks : (payCategory?.id === SCHOOL_FEES_CATEGORY_ID ? Math.max(1, d!.qty || 1) : 1),
      });
    }
    return newCart;
  };

  const feesMembershipRef = useRef<MembershipOption | null>(null);
  useEffect(() => {
    if (stage !== 'matched') return;
    feesMembershipRef.current = null;
    feesSkipMembershipRef.current = false;
    setMembershipAsk(null);
  }, [stage]);
  const openTermFees = () => {
    const cat = CATEGORIES.find(c => c.id === SCHOOL_FEES_CATEGORY_ID);
    if (!cat) return;
    setPayCategory(cat); setCart([]); goTo('payment_products');
  };
  // The 2027 membership is offered once a 2027 term has been chosen, never with a 2026 term.
  const startPayTermFees = async () => {
    feesMembershipRef.current = null;
    feesSkipMembershipRef.current = false;
    void refetchMembershipOffer();
    openTermFees();
  };
  const startPayMembership = async () => {
    if (!sessionId || !matched?.id || membershipSaving) return;
    const version = navigationVersion.current;
    setMembershipSaving(true);
    try {
      const refreshed = await refetchMembershipOffer();
      if (version !== navigationVersion.current) return;
      const action = membershipPaymentAction(refreshed.data ?? membershipOffer);
      if (action.kind === 'hidden') {
        toast.info('Annual membership is not currently available for this student.');
        return;
      }
      if (action.kind === 'choose') {
        setMembershipAsk({ kind: 'standalone' });
        return;
      }
      const fresh = await getChatInvoices(sessionId, matched.id);
      if (version !== navigationVersion.current) return;
      const invoice = fresh.invoices.find(i => i.id === action.invoiceId);
      if (!invoice || Number(invoice.balance_due) <= 0.009) {
        await refetchMembershipOffer();
        queryClient.invalidateQueries({ queryKey: ['hello-past-invoices'] });
        toast.info('This membership has already been paid.');
        return;
      }
      openPayInvoices([invoice]);
    } catch (e: any) {
      toast.error(e?.message || 'Could not open membership payment');
    } finally {
      setMembershipSaving(false);
    }
  };
  const handleMembershipPick = async (tier: MembershipTier) => {
    const ask = membershipAsk; if (!ask || !sessionId || !matched?.id) return;
    if (ask.kind === 'fees') {
      const opt = membershipOffer?.options?.find(o => o.tier === tier);
      if (!opt?.product_id) { toast.error('Membership not available'); return; }
      feesMembershipRef.current = opt;
      setMembershipAsk(null);
      handleFeesContinue(ask.withSchedule, true);
      return;
    }
    const opt = membershipOffer?.options?.find(o => o.tier === tier);
    if (!opt?.product_id || !Number.isFinite(Number(opt.price))) { toast.error('Membership not available'); return; }
    const invoices = ask.kind === 'invoices' ? ask.invoices : [];
    const target = invoices.find(is2027ClassInvoice);
    if (ask.kind === 'invoices' && !target) { setMembershipAsk(null); openPayInvoices(invoices); return; }
    setMembershipAsk(null);
    setPendingMembership({ tier, price: Number(opt.price), name: opt.product_name || `${tier} membership`, targetId: target?.id ?? null });
    // This is only a quoted selection. The invoice and payment are created together at Submit.
    openPayInvoices(invoices, true);
  };

  const handleMembershipLater = () => {
    const ask = membershipAsk; if (!ask) return;
    setMembershipAsk(null);
    if (ask.kind === 'standalone') return;
    if (ask.kind === 'fees') handleFeesContinue(ask.withSchedule, true);
    else openPayInvoices(ask.invoices);
  };
  const handleFeesContinue = (withSchedule: boolean, skipMembership = false) => {
    if (!skipMembership && !isGradingMatched && membershipPromptAllowed && !feesMembershipRef.current && !feesSkipMembershipRef.current) {
      const draft = buildProductCart();
      const term = draft?.find(c => !!c.termId);
      const t = term ? chatTerms.find(x => x.term_id === term.termId) : undefined;
      if (t && String(t.start_date || '').startsWith('2027') && !draft!.some(c => c.product.metadata?.["membership_tier"])) {
        setMembershipAsk({ kind: 'fees', withSchedule });
        return;
      }
    }
    if (isGradingMatched) {
      if (selectedGradingProducts.length === 0) { toast.error('Please select at least one grading level'); return; }
      if (!selectedGradingSlotId) { toast.error('Please pick a grading slot'); return; }
      setCart(selectedGradingProducts.map(p => ({ product: p, size: null, qty: 1, gradingSlotId: selectedGradingSlotId })));
      goTo('payment_pay');
      return;
    }
    const built = buildProductCart();
    if (!built) return;
    const picked = feesMembershipRef.current; feesMembershipRef.current = null;
    // A 2027 membership only goes with a 2027 term (the checkout refuses it otherwise).
    const mem = picked && built.some(c => String(chatTerms.find(x => x.term_id === c.termId)?.start_date || '').startsWith('2027')) ? picked : null;
    const newCart: CartItem[] = mem ? [...built, {
      product: { product_id: mem.product_id!, product_name: mem.product_name || '2027 Membership', base_price: mem.price, branch_price: mem.price,
        requires_size: false, available_sizes: null, available_variants: null, metadata: { membership_tier: mem.tier } },
      size: null, qty: 1,
    }] : built;
    setCart(newCart);
    const feeItem = newCart.find(c => !!c.termId);
    if (withSchedule && feeItem) {
      const t = chatTerms.find(x => x.term_id === feeItem.termId);
      setPlanCalMonth(t?.start_date ? new Date(t.start_date) : undefined);
      setPlanPickedDate(undefined);
      goTo('fees_schedule');
      return;
    }
    if (!withSchedule) setPlannedSlots({});
    goTo('payment_pay');
  };


  // ---- Lesson calendar data ----
  const lessonEnabled = !!sessionId && !!matched && (stage === 'matched' || stage === 'lesson_action' || stage === 'lesson_request');

  const { data: invoicedTerms = [] } = useQuery({
    queryKey: ['hello-invoiced-terms', sessionId, matched?.id],
    queryFn: () => import('@/services/publicChatService').then(m => m.getStudentInvoicedTerms(sessionId!, matched!.id)),
    enabled: lessonEnabled,
  });

  // Default selection: current term (or earliest upcoming) from invoicedTerms
  useEffect(() => {
    if (selectedTermId) return;
    if (invoicedTerms.length === 0) return;
    const current = invoicedTerms.find(t => t.is_current) || invoicedTerms[0];
    setSelectedTermId(current!.term_id);
  }, [invoicedTerms, selectedTermId]);

  const { data: termCtx, isLoading: termCtxLoading, isError: termCtxError } = useQuery({
    queryKey: ['hello-lesson-term-ctx', sessionId, matched?.id, selectedTermId],
    queryFn: () => import('@/services/publicChatService').then(m => m.getStudentTermContext(sessionId!, matched!.id, selectedTermId)),
    enabled: lessonEnabled,
  });

  const { data: timetableSlots = [] } = useQuery({
    queryKey: ['hello-lesson-timetable', sessionId, matched?.id],
    queryFn: () => import('@/services/publicChatService').then(m => m.getBranchTimetableSlots(sessionId!, matched!.id)),
    enabled: lessonEnabled,
  });

  const { data: bookings = [] } = useQuery({
    queryKey: ['hello-lesson-bookings', sessionId, matched?.id, selectedTermId, stage],
    queryFn: () => import('@/services/publicChatService').then(m => m.getStudentTermBookings(sessionId!, matched!.id, selectedTermId)),
    enabled: lessonEnabled,
  });

  const timetableIds = useMemo(() => timetableSlots.map(s => s.id), [timetableSlots]);
  const { data: slotCapacityRows = [] } = useQuery({
    queryKey: ['hello-lesson-caps', sessionId, matched?.id, selectedTermId, timetableIds.join(',')],
    queryFn: () => import('@/services/publicChatService').then(m => m.getTermSlotCapacities(sessionId!, matched!.id, timetableIds, selectedTermId)),
    enabled: lessonEnabled && timetableIds.length > 0,
  });

  const { data: holidayDates = [] } = useQuery({
    queryKey: ['hello-lesson-holidays', sessionId, matched?.id, termCtx?.start_date, termCtx?.end_date],
    queryFn: () => import('@/services/publicChatService').then(m => m.getBranchHolidays(sessionId!, matched!.id, termCtx!.start_date, termCtx!.end_date)),
    enabled: lessonEnabled && !!termCtx,
  });

  // Reset picks + calendar position when the user switches term
  useEffect(() => {
    setNewBookings({});
    setCancellations({});
    setPickedDate(undefined);
    setCalMonth(termCtx?.start_date ? new Date(termCtx.start_date) : undefined);
  }, [selectedTermId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Build maps
  const bookingsByDate = useMemo(() => {
    const m: Record<string, typeof bookings> = {};
    bookings.forEach(b => { (m[b.scheduled_date] ||= [] as any).push(b); });
    return m;
  }, [bookings]);

  const capByDateSlot = useMemo(() => {
    const m: Record<string, number> = {};
    slotCapacityRows.forEach(r => { m[`${r.scheduled_date}_${r.timetable_id}`] = r.booked_count; });
    return m;
  }, [slotCapacityRows]);

  const slotsByWeekday = useMemo(() => {
    const m: Record<number, typeof timetableSlots> = {};
    timetableSlots.forEach(s => { if (s.weekday != null) (m[s.weekday] ||= [] as any).push(s); });
    return m;
  }, [timetableSlots]);

  const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

  // Eligible non-full slots for a given date (after considering picked changes)
  const slotsForDate = (date: Date) => {
    const iso = toIso(date);
    const wd = date.getDay();
    const all = [...(slotsByWeekday[wd] || []), ...timetableSlots.filter(s => s.specific_dates?.includes(iso))];
    const now = new Date();
    return all.map(s => {
      const baseCount = capByDateSlot[`${iso}_${s.id}`] || 0;
      const pickedHere = newBookings[`${iso}_${s.id}`] ? 1 : 0;
      const studentAlreadyBooked = (bookingsByDate[iso] || []).some(b => b.timetable_id === s.id);
      const effectiveCount = baseCount + pickedHere;
      const isFull = effectiveCount >= s.max_capacity;
      const startsAt = new Date(`${iso}T${s.start_time}`);
      const isTooLate = now.getTime() >= startsAt.getTime() - 60 * 60 * 1000;
      return { ...s, baseCount, effectiveCount, isFull, studentAlreadyBooked, isTooLate };
    });
  };

  const dateHasAvailable = (date: Date) => {
    const slots = slotsForDate(date);
    return slots.some(s => !s.isFull && !s.studentAlreadyBooked && !s.isTooLate);
  };

  const dateHasBooking = (date: Date) => {
    const iso = toIso(date);
    return (bookingsByDate[iso] || []).length > 0;
  };

  const holidaySet = useMemo(() => new Set(holidayDates), [holidayDates]);

  const isDateDisabled = (date: Date) => {
    if (!termCtx) return true;
    const iso = toIso(date);
    if (iso < termCtx.start_date || iso > termCtx.end_date) return true;
    // Existing lessons/attendance: always allow opening the dialog (even past dates)
    if (dateHasBooking(date)) return false;
    const today = new Date(); today.setHours(0,0,0,0);
    if (date < today) return true;
    if (holidaySet.has(iso)) return true;
    if (!dateHasAvailable(date)) return true;
    return false;
  };

  const netLessons = Object.keys(newBookings).length - Object.keys(cancellations).length;
  const maxNew = termCtx?.is_unlimited
    ? Number.POSITIVE_INFINITY
    : (termCtx?.unbooked_count ?? 0) + Object.keys(cancellations).length;

  const handleSubmitLessonRequest = async () => {
    if (!sessionId || !branchId || !matched) {
      toast.error('Missing student context');
      return;
    }
    if (Object.keys(newBookings).length === 0 && Object.keys(cancellations).length === 0) {
      toast.error('Pick at least one slot to book or cancel');
      return;
    }
    setSubmitting(true);
    try {
      await submitLessonRequest({
        session_id: sessionId,
        branch_id: branchId,
        branch_name: branch?.name || null,
        student_id: matched.id,
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob,
        contact_phone: phone || null,
        contact_email: email || null,
        cancellations: Object.values(cancellations),
        new_bookings: Object.values(newBookings),
        notes: lessonNotes.trim() || null,
      });
      await logChatEvent(sessionId, 'lesson_request_submitted', {
        student_id: matched.id,
        cancel_count: Object.keys(cancellations).length,
        book_count: Object.keys(newBookings).length,
      });
      goTo('lesson_request_done');
    } catch (e: any) {
      toast.error(e?.message || 'Could not submit lesson request');
    } finally {
      setSubmitting(false);
    }
  };


  const escapeHatch = (
    <Button

      type="button"
      variant="outline"
      size="sm"
      onClick={openCallback}
      className="gap-1 text-xs"
    >
      <MessageCircleQuestion className="h-3.5 w-3.5" />
      Help
    </Button>
  );


  const mainMenuCard = matched ? (
              <Card>
                <CardContent className="p-3 space-y-2">
                  {outstandingInvoices.length > 0 && (
                    <Button
                      onClick={() => startPayInvoices(outstandingInvoices)}
                      variant="destructive"
                      className="w-full h-11 justify-between"
                    >
                      <span>
                        Outstanding Invoice{outstandingInvoices.length > 1 ? 's' : ''} ({outstandingInvoices.length})
                        {' · '}{curSym}{outstandingInvoices.reduce((s, inv) => s + Number(inv.balance_due || 0), 0).toFixed(2)}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                  {(() => {
                    const cat = CATEGORIES.find(c => c.id === SCHOOL_FEES_CATEGORY_ID);
                    if (!cat || shopAvailability?.[SCHOOL_FEES_CATEGORY_ID] === false) return null;
                    return (
                      <Button
                        onClick={startPayTermFees}
                        variant="default"
                        className="w-full h-11 justify-between"
                      >
                        Pay Term Fees <ArrowRight className="h-4 w-4" />
                      </Button>
                    );
                  })()}
                  {membershipAction.kind !== 'hidden' && (
                    <Button
                      onClick={startPayMembership}
                      disabled={membershipSaving}
                      variant="outline"
                      className="w-full h-11 justify-between"
                    >
                      Pay Membership Fees <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                  {limitedEditions.length > 0 && (
                    <Button onClick={() => setLeOpenSignal((n) => n + 1)} variant="outline" className="w-full h-11 justify-between">
                      Order Limited Edition Products <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                  {shopAvailability?.[SCHOOL_FEES_CATEGORY_ID] !== false && <Button
                    disabled
                    variant="outline"
                    className="w-full h-11 justify-between opacity-60 cursor-not-allowed"
                  >
                    <span className="flex items-center gap-1.5">
                      <CalendarClock className="h-4 w-4" />
                      Schedule / Reschedule a lesson
                    </span>
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-muted text-muted-foreground">Coming soon</Badge>
                  </Button>}
                  {(() => {
                    const cat = CATEGORIES.find(c => c.id === GRADING_CATEGORY_ID);
                    if (!cat || !showGradingOption) return null;
                    return (
                      <Button
                        onClick={() => { setPayCategory(cat); setCart([]); goTo('payment_products'); }}
                        variant="outline"
                        className="w-full h-11 justify-between"
                      >
                        Register for grading <ArrowRight className="h-4 w-4" />
                      </Button>
                    );
                  })()}
                  {hasOpenCompetition && <Button
                    onClick={() => goTo('competition')}
                    variant="outline"
                    className="w-full h-11 justify-between"
                  >
                    Register for Competition <ArrowRight className="h-4 w-4" />
                  </Button>}
                  {[
                    { id: UNIFORMS_CATEGORY_ID, label: 'Order Uniforms and Apparel' },
                    { id: PROTECTION_CATEGORY_ID, label: 'Order Protection Guards and Accessories' },
                  ].map(btn => {
                    const cat = CATEGORIES.find(c => c.id === btn.id);
                    if (!cat || shopAvailability?.[btn.id] === false) return null;
                    return (
                      <Button
                        key={btn.id}
                        onClick={() => { setPayCategory(cat); setCart([]); goTo('payment_products'); }}
                        variant="outline"
                        className="w-full h-11 justify-between"
                      >
                        {btn.label}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    );
                  })}
                  <Button
                    onClick={() => {
                      if (sessionId) logChatEvent(sessionId, 'past_invoices_viewed').catch(() => {});
                      goTo('past_invoices');
                    }}
                    variant="outline"
                    className="w-full h-11 justify-between"
                  >
                    <span className="flex items-center gap-1.5">
                      <Receipt className="h-4 w-4" />
                      View Past Invoices
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  {matched?.id && sessionLinked && (
                    <>
                      <HelloHomeScreenPrompt
                        suppressed={showOutstandingPopup}
                        sessionId={sessionId}
                        studentId={matched.id}
                        branchId={branchId}
                        studentName={matched.first_name}
                      />
                    </>
                  )}
                  <Button
                    onClick={() => { setPiLoaded(false); setPiPending(null); goTo('personal_info'); }}
                    variant="outline"
                    className="w-full h-11 justify-between"
                  >
                    <span className="flex items-center gap-1.5">
                      <UserCog className="h-4 w-4" />
                      Update Personal Information
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  {sessionId && matched?.id && (
                    <Button onClick={() => setCertsOpen(true)} variant="outline" className="w-full h-11 justify-between">
                      Gradings &amp; certificates <ArrowRight className="h-4 w-4" />
                    </Button>
                  )}
                  {certsOpen && sessionId && matched?.id && (
                    <HelloCertificatesDialog open onOpenChange={setCertsOpen} sessionId={sessionId} studentId={matched.id} belt={(matched as any).current_belt}
                      progressCards={progressCards} onOpenCard={(id) => { const c = progressCards.find((x) => x.id === id); if (c) openCard(c); }} />
                  )}
                  <Button onClick={openCallback} variant="outline" className="w-full h-11 justify-between">
                    <span className="flex items-center gap-1.5">
                      <MessageCircleQuestion className="h-4 w-4" />
                      Others
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardContent>

              </Card>
  ) : null;

  const isTerminalStage = TERMINAL_STAGES.includes(stage);
  useEffect(() => {
    if (!isTerminalStage) return;
    setProofFile(null);
    setPayInvProofFile(null);
    queryClient.invalidateQueries();
  }, [isTerminalStage, queryClient]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-card border-b">
        <div className="max-w-md mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {(stageHistory.length > 0 || stage === 'matched' || (isTerminalStage && !!matched)) && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={goBack}
                aria-label="Back"
                className="h-8 w-8 -ml-1 shrink-0"
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            )}
            <img src={gaonhaeLogo} alt="Gaonhae Taekwondo" className="h-7 w-auto" />

          </div>
          {stage !== 'identify' && stage !== 'callback' && stage !== 'callback_done' && escapeHatch}
        </div>
      </header>


      {/* Chat scroll area */}
      <main
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
      >
        <div className="max-w-md mx-auto px-3 py-4 space-y-3 pb-6">
          <Bubble who="bot">Welcome to Gaonhae Taekwondo. Please share with me a few details for me to serve you better.</Bubble>

          {/* ---------- Identify ---------- */}
          {stage === 'identify' && (
            <Card>
              <CardContent className="p-3 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">First name *</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value.toUpperCase())} className="h-10" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Last name</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value.toUpperCase())} className="h-10" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Date of birth *</Label>
                  <div className="grid grid-cols-3 gap-2">
                    <Select value={dobDay} onValueChange={setDobDay}>
                      <SelectTrigger className="h-10"><SelectValue placeholder="Day" /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => (
                          <SelectItem key={d} value={String(d)}>{d}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={dobMonth} onValueChange={setDobMonth}>
                      <SelectTrigger className="h-10"><SelectValue placeholder="Month" /></SelectTrigger>
                      <SelectContent>
                        {MONTHS.map((m, i) => (
                          <SelectItem key={i} value={String(i)}>{m}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={dobYear} onValueChange={setDobYear}>
                      <SelectTrigger className="h-10"><SelectValue placeholder="Year" /></SelectTrigger>
                      <SelectContent>
                        {yearOptions.map(y => (
                          <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Branch *</Label>
                  <select
                    value={branchId}
                    onChange={(event) => setBranchId(event.target.value)}
                    disabled={branchesLoading || branchesError}
                    aria-label="Branch"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="" disabled>
                      {branchesLoading ? 'Loading branches…' : branchesError ? 'Branches unavailable' : 'Choose your branch'}
                    </option>
                    {localBranches.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                  {showAllBranches}
                  {branchesError && (
                    <button
                      type="button"
                      onClick={() => refetchBranches()}
                      className="text-xs font-medium text-primary underline underline-offset-2"
                    >
                      Could not load branches. Tap to retry.
                    </button>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Gender</Label>
                  <Select value={gender} onValueChange={setGender}>
                    <SelectTrigger className="h-10"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
                  {isBlockedEmail(email) && (
                    <p className="text-xs text-destructive">{BLOCKED_EMAIL_MESSAGE}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Contact number</Label>
                  <PhoneInput value={phone} onChange={setPhone} />
                </div>
                <Button onClick={handleIdentify} disabled={submitting} className="w-full h-11 mt-1">
                  {submitting ? 'Please wait…' : 'Continue'}
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
                
              </CardContent>
            </Card>
          )}

          {/* ---------- Identify echo + matched/no match ---------- */}
          {stage !== 'identify' && (
            <Bubble who="user">
              {firstName} {lastName} · {dobDisplay} · {branch?.name}
            </Bubble>
          )}

          {matched && (
            <MembershipChoiceDialog
              open={!!membershipAsk}
              studentName={matched.first_name}
              options={membershipOffer?.options}
              saving={membershipSaving}
              onPick={handleMembershipPick}
              onLater={handleMembershipLater}
            />
          )}
          {stage === 'matched' && matched && (
            <>
              <MembershipPopup
                enabled={noticesDoneFor === matched.id && !showOutstandingPopup && !showGradingReadyPopup && !showCardPopup}
                sessionId={sessionId}
                studentId={matched.id}
                studentName={matched.first_name}
                onVisible={setMembershipShowing}
                onPick={async (tier) => {
                  const version = navigationVersion.current;
                  const offer = await refetchMembershipOffer();
                  if (version !== navigationVersion.current) return;
                  const opt = offer.data?.options?.find(o => o.tier === tier);
                  if (!opt?.product_id) { toast.error('Membership is no longer available. Please refresh your invoices.'); return; }
                  setPendingMembership({ tier, price: Number(opt.price), name: opt.product_name || `${tier} membership`, targetId: null });
                  openPayInvoices([], true);
                }}
              />
              <HelloNoticesPopup
                enabled
                studentKey={matched.id}
                branchId={branchId}
                onDone={setNoticesDoneFor}
                onOrder={async (productId) => {
                  const { data } = await supabase.from('products').select('category_id').eq('id', productId).maybeSingle();
                  const cat = CATEGORIES.find((c) => c.id === (data as any)?.category_id);
                  if (cat) { setPayCategory(cat); setCart([]); goTo('payment_products'); }
                  else toast.error('Please choose this item from the Pay menu');
                }}
              />
              <LimitedEditionPopup
                enabled={noticesDoneFor === matched.id && !showOutstandingPopup && !showGradingReadyPopup && !showCardPopup && !membershipShowing}
                studentKey={matched.id}
                branchId={branchId}
                country={branch?.country}
                student={matched}
                dateOfBirth={dob}
                email={email}
                phone={phone}
                openSignal={leOpenSignal}
              />
              <Dialog open={showGradingReadyPopup} onOpenChange={(o) => { if (!o) setGradingPopupDismissed(matched.id); }}>
                <DialogContent className="max-w-[95vw] sm:max-w-md">
                  <DialogHeader><DialogTitle>Good work! You are now ready for Grading.</DialogTitle></DialogHeader>
                  <div className="flex flex-col gap-2">
                    <Button onClick={() => { setGradingPopupDismissed(matched.id); startGradingFlow(); }}>Register &amp; pay for grading</Button>
                    <Button variant="outline" onClick={() => setGradingPopupDismissed(matched.id)}>Later</Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog open={showCardPopup} onOpenChange={(o) => { if (!o && unviewedCard) setCardPopupDismissed(unviewedCard.id); }}>
                <DialogContent className="max-w-[95vw] sm:max-w-md">
                  <DialogHeader><DialogTitle>New progress card</DialogTitle></DialogHeader>
                  <p className="text-sm text-muted-foreground">Your {unviewedCard?.term_label || ''} progress report card is ready.</p>
                  <div className="flex flex-col gap-2">
                    <Button variant="outline" onClick={() => unviewedCard && openCard(unviewedCard)}>View progress card</Button>
                    {showGradingOption && (
                      <Button onClick={() => { if (unviewedCard) { setCardPopupDismissed(unviewedCard.id); openCard(unviewedCard).catch(() => {}); } startGradingFlow(); }}>
                        Register for grading &amp; upload payment proof
                      </Button>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
              <Dialog open={showOutstandingPopup} onOpenChange={(o) => { if (!o) setOutstandingDismissedFor(matched.id); }}>
                <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="text-base">Outstanding invoices</DialogTitle>
                  </DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    {matched.first_name} has {outstandingInvoices.length} unpaid invoice{outstandingInvoices.length === 1 ? '' : 's'}.
                    Please make payment to avoid disruption to classes.
                  </p>
                  <div className="space-y-2">
                    {outstandingInvoices.map((inv) => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => handleDownloadInvoice(inv)}
                        className="w-full flex items-center justify-between rounded-md border px-3 py-2 text-left hover:bg-muted"
                      >
                        <span>
                          <span className="block text-sm font-medium">{inv.invoice_number}</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {formatDate(inv.issue_date)}{inv.due_date ? ` · Due ${formatDate(inv.due_date)}` : ''}
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-destructive">{curSym}{Number(inv.balance_due).toFixed(2)}</span>
                          <Button
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={(e) => { e.stopPropagation(); startPayInvoices([inv]); }}
                          >
                            Pay
                          </Button>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground">Tap an invoice to download it, or Pay to settle it.</p>
                  <div className="flex flex-col gap-2">
                    <Button onClick={() => startPayInvoices(outstandingInvoices)}>
                      {outstandingInvoices.length > 1 ? `Pay all ${outstandingInvoices.length} invoices` : 'Pay now'} <ArrowRight className="h-4 w-4 ml-1" />
                    </Button>
                    <Button variant="outline" onClick={() => { setOutstandingDismissedFor(matched.id); goTo('past_invoices'); }}>
                      View all invoices
                    </Button>
                    <Button variant="ghost" onClick={() => setOutstandingDismissedFor(matched.id)}>Later</Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Bubble who="bot">
                Welcome back, <strong>{matched.first_name}</strong>! I found your record
                {matched.current_belt ? <> ({matched.current_belt} belt)</> : null}.
                {Number(availableCredit) > 0.01 && (
                  <div className="mt-2 rounded bg-green-50 px-2 py-1.5 text-[12px] text-green-800">
                    You have <strong>{curSym}{Number(availableCredit).toFixed(2)}</strong> in credit available. It will be used
                    automatically on your next payment.
                  </div>
                )}
              </Bubble>
              {mainMenuCard}
            </>
          )}

          {stage === 'competition' && matched && (
            <>
              <Bubble who="bot">
                Register <strong>{matched.first_name}</strong> for a competition below — your details are pre-filled.
              </Bubble>
              {!personalInfoFetching && !personalInfoLoading && <CompetitionRegistrationForm
                embedded
                lockBranch
                prefill={{
                  firstName: matched.first_name,
                  lastName: matched.last_name,
                  email: personalInfo?.email || '',
                  branchId,
                  dob,
                  belt: matched.current_belt,
                  gender: matched.gender || gender,
                }}
                creditContext={
                  sessionId && sessionLinked
                    ? { sessionId, studentId: matched.id, availableCredit: Number(availableCredit) || 0 }
                    : null
                }
                savedPhoto={sessionId && savedPhotoUrl && matched ? { sessionId, studentId: matched.id, previewUrl: savedPhotoUrl } : null}
                savedCertificate={sessionId && savedCertificateUrl && matched ? { sessionId, studentId: matched.id, previewUrl: savedCertificateUrl } : null}
                onSuccess={(ref) => {
                  refetchCredit();
                  if (sessionId) logChatEvent(sessionId, 'competition_registration_submitted', { reference: ref }).catch(() => {});
                  setLastTxn({ reference: ref, amount: null, label: 'Competition registration' });
                  goTo('payment_done');
                }}
              />}
              <Button variant="outline" className="w-full" onClick={() => goTo('matched')}>
                Back to menu
              </Button>
            </>
          )}

          {stage === 'personal_info' && (
            <>
              <Bubble who="bot">
                Update your details below. Contact numbers, emails and the certificate name order are saved right away.
                Changes to the name or birth date are sent to our staff for approval.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  {personalInfoLoading && (
                    <p className="text-sm text-muted-foreground text-center py-4">Loading your details…</p>
                  )}
                  {!personalInfoLoading && (
                    <>
                      {personalInfo?.has_pending_request && (
                        <div className="rounded bg-amber-50 px-2 py-1.5 text-[12px] text-amber-800">
                          You have an earlier change waiting for staff approval.
                        </div>
                      )}
                      <div className="space-y-1">
                        <Label className="text-xs">First name *</Label>
                        <Input value={piFirstName} onChange={(e) => setPiFirstName(e.target.value.toUpperCase())} className="h-10" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Last name</Label>
                        <Input value={piLastName} onChange={(e) => setPiLastName(e.target.value.toUpperCase())} className="h-10" />
                      </div>
                      <div className="flex items-center justify-between rounded-md border px-3 py-2">
                        <Label className="text-xs">Show last name first on certificate</Label>
                        <Switch checked={piLastNameFirst} onCheckedChange={setPiLastNameFirst} />
                      </div>
                      <p className="text-[11px] text-muted-foreground -mt-1">
                        Certificate name: {(piLastNameFirst
                          ? `${personalInfo?.last_name || ''} ${personalInfo?.first_name || ''}`
                          : `${personalInfo?.first_name || ''} ${personalInfo?.last_name || ''}`).trim().toUpperCase()}
                      </p>
                      <div className="space-y-1">
                        <Label className="text-xs">Date of birth</Label>
                        <div className="grid grid-cols-3 gap-2">
                          <Select value={piDobDay} onValueChange={setPiDobDay}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Day" /></SelectTrigger>
                            <SelectContent>
                              {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                                <SelectItem key={d} value={String(d)}>{d}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select value={piDobMonth} onValueChange={setPiDobMonth}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Month" /></SelectTrigger>
                            <SelectContent>
                              {MONTHS.map((m, i) => (
                                <SelectItem key={i} value={String(i)}>{m}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select value={piDobYear} onValueChange={setPiDobYear}>
                            <SelectTrigger className="h-10"><SelectValue placeholder="Year" /></SelectTrigger>
                            <SelectContent>
                              {yearOptions.map(y => (
                                <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Once approved, please use the new birth date next time so we can recognise you.
                        </p>
                      </div>
                      {[0, 1].map(idx => (
                        <div key={`pi-phone-${idx}`} className="space-y-1">
                          <Label className="text-xs">Contact {idx + 1}</Label>
                          <div className="flex items-center gap-2">
                            <div className="flex-1">
                              <PhoneInput
                                value={piPhones[idx] || ''}
                                onChange={(v) => setPiPhones(prev => prev.map((p, i) => (i === idx ? (v || '') : p)))}
                              />
                            </div>
                            {!!piPhones[idx] && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 shrink-0"
                                onClick={() => setPiPhones(prev => prev.map((p, i) => (i === idx ? '' : p)))}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                      {[0, 1].map(idx => (
                        <div key={`pi-email-${idx}`} className="space-y-1">
                          <Label className="text-xs">Email {idx + 1}</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="email"
                              className="h-10 flex-1"
                              value={piEmails[idx] || ''}
                              onChange={(e) => setPiEmails(prev => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                            />
                            {!!piEmails[idx] && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 shrink-0"
                                onClick={() => setPiEmails(prev => prev.map((v, i) => (i === idx ? '' : v)))}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                      <div className="space-y-2">
                        <Label className="text-xs">Passport-size photo</Label>
                        {savedPhotoUrl && !piPhotoFile && <img src={savedPhotoUrl} alt="Current passport-size photo" className="h-28 w-24 rounded-md border object-cover" />}
                        <ProofOfPaymentUpload value={piPhotoFile} onChange={setPiPhotoFile} acceptPdf={false} maxSizeMB={5} label={savedPhotoUrl ? 'Replace photo' : 'Upload photo'} disabled={piSaving} />
                        {piPhotoSaving && <p className="text-xs text-muted-foreground">Saving photo…</p>}
                      </div>
                      <div className="space-y-2">
                        <Label className="text-xs">Poom/Dan certificate</Label>
                        {savedCertificateUrl && !piCertificateFile && <img src={savedCertificateUrl} alt="Saved Poom/Dan certificate" className="h-28 w-24 rounded-md border object-cover" />}
                        <ProofOfPaymentUpload value={piCertificateFile} onChange={setPiCertificateFile} acceptPdf={false} maxSizeMB={5} label={savedCertificateUrl ? 'Replace certificate' : 'Upload certificate'} disabled={piSaving} />
                      </div>
                      {matched?.id && sessionLinked && (
                        <HelloNotificationButton sessionId={sessionId} studentId={matched.id} branchId={branchId} />
                      )}
                      {piPending && (
                        <div className="rounded bg-muted px-2 py-1.5 text-[12px]">
                          {piPending.length > 0
                            ? 'Saved. Your name / birth date change is waiting for staff approval.'
                            : 'Your details have been updated.'}
                        </div>
                      )}
                      <Button className="w-full h-11" disabled={piSaving || !piLoaded} onClick={handleSavePersonalInfo}>
                        {piSaving ? 'Saving…' : 'Save changes'}
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'past_invoices' && (
            <>
              <Bubble who="bot">
                Here are your past invoices. Tap one to download the PDF.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-2">
                  {pastInvoicesLoading && (
                    <p className="text-sm text-muted-foreground text-center py-4">Loading invoices…</p>
                  )}
                  {!pastInvoicesLoading && (pastInvoices?.invoices?.length ?? 0) === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">No invoices found.</p>
                  )}
                  {(pastInvoices?.invoices || []).map(inv => (
                    <button
                      key={inv.id}
                      onClick={() => handleDownloadInvoice(inv)}
                      className="w-full text-left rounded-md border px-3 py-2 hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{inv.invoice_number}</span>
                        <Badge
                          variant="outline"
                          className={cn(
                            'capitalize text-[10px]',
                            (inv.status === 'paid' || inv.status === 'verified') && 'bg-green-100 text-green-800 border-green-200',
                            (inv.status === 'partial' || inv.status === 'partially_paid') && 'bg-yellow-100 text-yellow-800 border-yellow-200',
                            (inv.status === 'unpaid' || inv.status === 'overdue' || inv.status === 'sent') && 'bg-red-100 text-red-800 border-red-200',
                          )}
                        >
                          {inv.status === 'verified' ? 'Paid & Verified' : inv.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground mt-0.5">
                        <span>{formatDate(inv.issue_date)}</span>
                        <span className="font-medium text-foreground">{curSym}{Number(inv.total_amount || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-primary mt-1">
                        <Download className="h-3 w-3" /> Download PDF
                      </div>
                    </button>
                  ))}
                  <Button variant="outline" className="w-full" onClick={goBack}>
                    <ChevronLeft className="h-4 w-4" /> Back
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'choice' && (
            <>
              <Bubble who="bot">
                We couldn't find your record with the details provided.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-2">
                  <p className="text-xs text-muted-foreground text-center">
                    Please check your name spelling, date of birth and branch.
                  </p>
                  <Button variant="outline" className="w-full h-11" onClick={goBack}>
                    <ChevronLeft className="h-4 w-4" /> Back – check my details
                  </Button>
                  <Button
                    className="w-full h-11"
                    onClick={() => { setHelpEmail(email); setHelpPhone(phone); goTo('help_find_account'); }}
                  >
                    Help find my account
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full h-11"
                    onClick={() => goTo('others')}
                  >
                    Others
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'help_find_account' && (
            <>
              <Bubble who="bot">
                Please share your email and/or contact number so our team can help find your account.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <Input
                    type="email"
                    value={helpEmail}
                    onChange={(e) => setHelpEmail(e.target.value)}
                    placeholder="Email"
                  />
                  <Input
                    type="tel"
                    value={helpPhone}
                    onChange={(e) => setHelpPhone(e.target.value)}
                    placeholder="Contact number"
                  />
                  <p className="text-[11px] text-muted-foreground">Please provide at least one.</p>
                  <Button
                    onClick={async () => {
                      if (!sessionId) return;
                      const em = helpEmail.trim();
                      const ph = helpPhone.trim();
                      if (!em && !ph) {
                        toast.error('Please provide your email or contact number');
                        return;
                      }
                      setSubmitting(true);
                      try {
                        await submitCallback({
                          session_id: sessionId,
                          branch_id: branchId || null,
                          branch_name: branch?.name || null,
                          first_name: firstName,
                          last_name: lastName,
                          date_of_birth: dob,
                          contact_phone: ph || phone || null,
                          contact_email: em || email || null,
                          message: `Help find my account. No student match. Gender: ${gender || '-'}. Email: ${em || '-'}. Contact number: ${ph || '-'}.`,
                          type: 'no_match_request',
                          notify_email: 'management@gaonhaetaekwondo.com',
                          email_subject_prefix: 'Help find my account',
                        });
                        goTo('callback_done');
                      } catch (e: any) {
                        toast.error(e?.message || 'Could not send your details');
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    disabled={submitting}
                    className="w-full h-11"
                  >
                    {submitting ? 'Sending…' : 'Send my details'}
                  </Button>
                  <Button variant="outline" className="w-full" onClick={goBack}>
                    <ChevronLeft className="h-4 w-4" /> Back
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'others' && (
            <>
              <Bubble who="bot">
                Leave any remarks below and our team will reach out to help.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <Textarea
                    value={cbMessage}
                    onChange={(e) => setCbMessage(e.target.value.slice(0, 500))}
                    rows={4}
                    placeholder="Remarks (optional) — e.g. preferred class, age, anything we should know…"
                    maxLength={500}
                  />
                  <div className="text-[11px] text-muted-foreground text-right">{cbMessage.length}/500</div>
                  <Button
                    onClick={async () => {
                      if (!sessionId) return;
                      setSubmitting(true);
                      try {
                        await submitCallback({
                          session_id: sessionId,
                          branch_id: branchId || null,
                          branch_name: branch?.name || null,
                          first_name: firstName,
                          last_name: lastName,
                          date_of_birth: dob,
                          contact_phone: phone || null,
                          contact_email: email || null,
                          message: `No student match. Gender: ${gender || '-'}. Remarks: ${cbMessage.trim() || '(none)'}`,
                          type: 'no_match_request',
                          notify_email: 'management@gaonhaetaekwondo.com',
                          email_subject_prefix: 'Others',
                        });
                        goTo('callback_done');
                      } catch (e: any) {
                        toast.error(e?.message || 'Could not send your details');
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    disabled={submitting}
                    className="w-full h-11"
                  >
                    {submitting ? 'Sending…' : 'Send my details'}
                  </Button>
                  <Button variant="outline" className="w-full" onClick={goBack}>
                    <ChevronLeft className="h-4 w-4" /> Back
                  </Button>
                </CardContent>
              </Card>
            </>
          )}


          {/* ---------- Callback ---------- */}
          {stage === 'callback' && (
            <>
              <Bubble who="bot">How can we help? Leave a message and we'll get back to you.</Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <Textarea
                    value={cbMessage}
                    onChange={(e) => setCbMessage(e.target.value.slice(0, 500))}
                    rows={4}
                    placeholder="Type your message…"
                    maxLength={500}
                  />
                  <div className="text-[11px] text-muted-foreground text-right">{cbMessage.length}/500</div>
                  <Button onClick={handleSubmitCallback} disabled={submitting} className="w-full h-11">
                    {submitting ? 'Sending…' : 'Send message'}
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'callback_done' && (
            <Bubble who="bot">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>Thank you for submitting your query. We strive to get back to you within 2 business days.</span>
              </div>
            </Bubble>
          )}

          {/* ---------- Register ---------- */}
          {stage === 'register' && (
            <>
              <Bubble who="bot">Great! Tell us anything we should know — class preference, day/time, age of student, etc.</Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <Textarea
                    value={regNotes}
                    onChange={(e) => setRegNotes(e.target.value)}
                    rows={4}
                    placeholder="e.g. prefers Saturday classes, 9 yrs old…"
                  />
                  <Button onClick={handleSubmitRegister} disabled={submitting} className="w-full h-11">
                    {submitting ? 'Submitting…' : 'Submit registration request'}
                  </Button>
                  <p className="text-[11px] text-muted-foreground">
                    A staff member will contact you to complete the full registration form (including signature).
                  </p>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'register_done' && (
            <Bubble who="bot">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>Thanks! We've received your registration request and will reach out shortly.</span>
              </div>
            </Bubble>
          )}

          {/* ---------- Free trial ---------- */}
          {stage === 'trial' && (
            <>
              <Bubble who="bot">We'll arrange a free trial for you. When is a good time to be contacted?</Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Preferred contact time (optional)</Label>
                    <Input value={trialTime} onChange={(e) => setTrialTime(e.target.value)} placeholder="e.g. weekday evenings" className="h-10" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Notes (optional)</Label>
                    <Textarea
                      value={trialNotes}
                      onChange={(e) => setTrialNotes(e.target.value)}
                      rows={3}
                      placeholder="Any specifics?"
                    />
                  </div>
                  <Button onClick={handleSubmitTrial} disabled={submitting} className="w-full h-11">
                    {submitting ? 'Submitting…' : 'Request a callback'}
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'trial_done' && (
            <Bubble who="bot">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>Thanks! We'll be in touch to schedule your free trial.</span>
              </div>
            </Bubble>
          )}

          {/* ---------- Payment ---------- */}
          {stage === 'payment_category' && (
            <>
              <Bubble who="bot">What would you like to pay for?</Bubble>
              <Card>
                <CardContent className="p-3 grid grid-cols-1 gap-2">
                  {CATEGORIES.filter(c => c.id !== GRADING_CATEGORY_ID || showGradingOption).map(c => (
                    <Button
                      key={c.id}
                      variant="outline"
                      className="w-full h-11 justify-between"
                      onClick={() => { setPayCategory(c); setCart([]); goTo('payment_products'); }}
                    >
                      {c.label} <ArrowRight className="h-4 w-4" />
                    </Button>
                  ))}
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'payment_products' && payCategory && (
            <>
              <Bubble who="bot">{payCategory.label} — pick item(s):</Bubble>
              <Card>
                <CardContent className="p-3 space-y-2">
                  {productsLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
                  {!productsLoading && products.length === 0 && (
                    <p className="text-xs text-muted-foreground">No items available for this branch right now.</p>
                  )}

                  {isGradingMatched && gradingDefault ? (
                    <div className="space-y-2">
                      <div className="rounded-md bg-muted/60 p-2 text-xs text-foreground">
                        {gradingDefault.message}
                      </div>
                      {gradingDefault.product || (isSGFoundation && (FOUNDATION_LEVELS as readonly string[]).some(l => !!findFoundationProduct(l))) ? (
                        <>
                          {/* Single (non-SG/non-Foundation) grading product preview */}
                          {!isSGFoundation && gradingDefault.product && (
                            <div className="border rounded-lg p-2.5">
                              <p className="text-sm font-medium">{gradingDefault.product.product_name}</p>
                              <p className="text-xs text-muted-foreground">${getDisplayPrice(gradingDefault.product, branch?.country).toFixed(2)}</p>
                            </div>
                          )}

                          {/* SG Foundation: show only the auto-selected (current belt) product */}
                          {isSGFoundation && (() => {
                            const levels = FOUNDATION_LEVELS as readonly string[];
                            const curIdx = levels.indexOf(matched!.current_belt as string);
                            const startIdx = foundationStartBelt ? levels.indexOf(foundationStartBelt) : levels.length;
                            return levels.map((level, idx) => {
                              if (idx < curIdx) return null;
                              const prod = findFoundationProduct(level);
                              if (idx < startIdx) {
                                if (!prod) return null;
                                return (
                                  <div key={level} className="flex items-center gap-2 border rounded-lg p-2.5 opacity-70">
                                    <input type="checkbox" className="h-4 w-4 accent-primary" checked disabled readOnly />
                                    <div className="flex-1">
                                      <p className="text-sm font-medium">{prod.product_name}</p>
                                      <p className="text-xs text-muted-foreground">Already paid</p>
                                    </div>
                                  </div>
                                );
                              }
                              if (!prod) return null;
                              const checked = selectedFoundationLevels.has(level);
                              const locked = idx === startIdx;
                              const toggle = () => {
                                if (locked) return;
                                const next = new Set<string>();
                                const upto = checked ? idx - 1 : idx;
                                for (let i = startIdx; i <= upto; i++) next.add(levels[i]!);
                                setSelectedFoundationLevels(next);
                              };
                              return (
                                <label key={level} className={`flex items-center gap-2 border rounded-lg p-2.5 ${locked ? '' : 'cursor-pointer'}`}>
                                  <input type="checkbox" className="h-4 w-4 accent-primary" checked={checked} disabled={locked} onChange={toggle} />
                                  <div className="flex-1">
                                    <p className="text-sm font-medium">{prod.product_name}</p>
                                    <p className="text-xs text-muted-foreground">${getDisplayPrice(prod, branch?.country).toFixed(2)}{locked ? ' · required' : ''}</p>
                                  </div>
                                </label>
                              );
                            });
                          })()}

                          {/* Grading Slot — below Foundation checkboxes, above Continue */}
                          <div className="space-y-1.5">
                            <Label className="text-xs">Grading Slot</Label>
                            <Select value={selectedGradingSlotId} onValueChange={setSelectedGradingSlotId} disabled={gradingSlotsLoading || selectedGradingProducts.length === 0}>
                              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder={gradingSlotsLoading ? 'Loading slots…' : 'Pick grading slot'} /></SelectTrigger>
                              <SelectContent>
                                {gradingSlots.map(slot => (
                                  <SelectItem key={slot.id} value={slot.id}>{formatGradingSlotLabel(slot)}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {!gradingSlotsLoading && selectedGradingProducts.length > 0 && gradingSlots.length === 0 && (
                              <p className="text-[11px] text-muted-foreground">No eligible grading slots available right now.</p>
                            )}
                          </div>

                          {/* Live total preview */}
                          {selectedGradingProducts.length > 0 && (
                            <div className="flex items-center justify-between text-sm font-semibold pt-1 border-t">
                              <span>Total</span>
                              <span className="tabular-nums">
                                ${selectedGradingProducts.reduce((s, p) => s + getDisplayPrice(p, branch?.country), 0).toFixed(2)}
                              </span>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">No eligible grading product available right now.</p>
                      )}
                    </div>
                  ) : (
                    sortedProducts.map(p => (
                      <ProductRow
                        key={p.product_id}
                        product={p}
                        branchCountry={branch?.country}
                        terms={p.is_term_based ? chatTerms : undefined}
                        defaultGender={matched?.gender || gender || ''}
                        isLessonCategory={payCategory?.id === SCHOOL_FEES_CATEGORY_ID}
                        isSchoolFees={payCategory?.id === SCHOOL_FEES_CATEGORY_ID}
                        siblingDiscount={siblingDiscount}
                        earlyBranch={branchId}
                        siblingUsedTerms={siblingUsedTerms}
                        lockedPlans={lockedPlans}
                        studentId={matched?.id || null}
                        draft={rowDrafts[p.product_id]}
                        onDraftChange={(d) => setRowDrafts(prev => {
                          // School fees: only one class may be selected at a time
                          if (payCategory?.id === SCHOOL_FEES_CATEGORY_ID && d.picked) {
                            const next: Record<string, RowDraft> = {};
                            Object.entries(prev).forEach(([k, v]) => {
                              next[k] = k === p.product_id ? v : { ...v, picked: false };
                            });
                            next[p.product_id] = d;
                            return next;
                          }
                          return { ...prev, [p.product_id]: d };
                        })}
                      />
                    ))
                  )}


                  <div className="space-y-2 pt-2">
                    {payCategory?.id === SCHOOL_FEES_CATEGORY_ID && !isGradingMatched && (
                      <Button
                        disabled
                        variant="outline"
                        className="w-full h-10 gap-2 opacity-60 cursor-not-allowed"
                      >
                        <CalendarClock className="h-4 w-4" />
                        Add / confirm schedule
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-muted text-muted-foreground ml-auto">Coming soon</Badge>
                      </Button>
                    )}
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={goBack} className="flex-1 h-10">Back</Button>
                      <Button
                        onClick={() => handleFeesContinue(false)}
                        disabled={isGradingMatched
                          ? (selectedGradingProducts.length === 0 || !selectedGradingSlotId)
                          : !Object.values(rowDrafts).some(d => d?.picked)}
                        variant={payCategory?.id === SCHOOL_FEES_CATEGORY_ID && !isGradingMatched ? 'outline' : 'default'}
                        className="flex-1 h-10"
                      >
                        {payCategory?.id === SCHOOL_FEES_CATEGORY_ID && !isGradingMatched ? 'Skip to payment' : 'Continue'}
                      </Button>
                    </div>
                  </div>

                </CardContent>
              </Card>
            </>
          )}

          {stage === 'fees_schedule' && (
            <>
              <Bubble who="bot">
                Pick the lesson days you'd like for {planTerm?.term_name || 'this term'}. You can choose up to {planAllowance} lesson{planAllowance === 1 ? '' : 's'}.
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Lessons planned</span>
                    <Badge variant={plannedList.length ? 'default' : 'secondary'}>
                      {plannedList.length} / {planAllowance}
                    </Badge>
                  </div>

                  <Calendar
                    mode="single"
                    selected={loose(planPickedDate)}
                    month={loose(planCalMonth)}
                    onMonthChange={setPlanCalMonth}
                    onSelect={(d) => setPlanPickedDate(d ?? undefined)}
                    disabled={isPlanDateDisabled}
                    modifiers={{ paid: isPlanDatePaid, picked: isPlanDatePicked }}
                    modifiersClassNames={{
                      paid: 'bg-primary/10 text-foreground rounded-md',
                      picked: 'ring-2 ring-primary font-semibold rounded-md',
                    }}
                    className="rounded-md border p-2 pointer-events-auto"
                  />

                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm bg-primary/20 inline-block" /> Paid period
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-sm ring-2 ring-primary inline-block" /> Lesson picked
                    </span>
                  </div>

                  {planPickedDate && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium">{formatDate(isoOf(planPickedDate))}</p>
                      {planSlotsForDate(planPickedDate).length === 0 && (
                        <p className="text-[11px] text-muted-foreground">No classes covered by this package on this day.</p>
                      )}
                      {planSlotsForDate(planPickedDate).map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => togglePlannedSlot(planPickedDate, s)}
                          disabled={!s.picked && (s.isFull || s.isTooLate)}
                          className={cn(
                            'w-full flex items-center justify-between rounded-md border px-2.5 py-2 text-xs',
                            s.picked ? 'border-primary bg-primary/10' : 'bg-background',
                            (!s.picked && (s.isFull || s.isTooLate)) && 'opacity-50',
                          )}
                        >
                          <span className="text-left">
                            {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                            <span className="text-muted-foreground"> · {s.class_type}</span>
                          </span>
                          <span className="text-[11px]">
                            {s.picked ? 'Remove' : s.isFull ? 'Full' : s.isTooLate ? 'Closed' : 'Add'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {plannedList.length > 0 && (
                    <div className="space-y-1 border-t pt-2">
                      <p className="text-xs font-medium">Your planned lessons</p>
                      {plannedList.map(l => (
                        <div key={l.key} className="flex items-center justify-between text-[11px]">
                          <span>{formatDate(l.date)} · {l.start_time.slice(0, 5)}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => setPlannedSlots(prev => {
                              const next = { ...prev };
                              delete next[l.key];
                              return next;
                            })}
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                      <p className="text-[11px] text-muted-foreground pt-1">
                        These lessons show as unpaid until your payment is verified.
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <Button variant="outline" onClick={goBack} className="flex-1 h-10">Back</Button>
                    <Button onClick={() => goTo('payment_pay')} className="flex-1 h-10">
                      Continue to payment
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}


          {stage === 'payment_pay' && (
            <>
              <Bubble who="bot">
                {fullyCoveredByCredit
                  ? 'Your credit covers this in full — no payment needed.'
                  : 'Choose payment method and upload your proof.'}
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Total</span>
                      <span className="tabular-nums">{curSym}{payableTotal.toFixed(2)}</span>
                    </div>
                    {GST_RATE > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{gstLabel}</span>
                        <span className="tabular-nums">${gstAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {cartHasMembership && <p className="text-[11px] text-muted-foreground">Membership: GST included. No extra GST is added to its price.</p>}
                    {creditToUse > 0 && (
                      <>
                        <div className="flex items-center justify-between text-green-700">
                          <span>Credit used</span>
                          <span className="tabular-nums">−{curSym}{creditToUse.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Credit remaining after this</span>
                          <span className="tabular-nums">{curSym}{creditRemaining.toFixed(2)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1 text-destructive">
                      <span className="text-base font-semibold">Amount to pay</span>
                      <span className="text-lg font-bold tabular-nums shrink-0">{creditReady ? `${curSym}${amountDue.toFixed(2)}` : creditError ? 'Credit unavailable' : 'Checking credit…'}</span>
                    </div>
                  </div>

                  {creditError && <Button variant="outline" onClick={() => void refetchCredit()}>Retry credit balance</Button>}
                  {creditReady && !fullyCoveredByCredit && (
                    <>
                      <Select value={payMethod} onValueChange={(v) => setPayMethod(v as any)}>
                        <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {allowedPayMethods.map(m => (
                            <SelectItem key={m} value={m}>
                              {m === 'paynow' ? 'PayNow' : 'Bank Transfer'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <PaymentInfoDisplay
                        paymentMethod={payMethod}
                        bankTransferInfo={paymentOptions?.bank_transfer_info}
                        paynowQrUrl={paynowAllowed ? paymentOptions?.paynow_qr_url : null}
                        paynow={paynowAllowed ? { amount: amountDue, branchId, clientRef: checkoutClientRef.current, onRefresh: refetchCredit } : null}
                      />

                      <ProofOfPaymentUpload value={proofFile} onChange={(f) => { setProofFile(f); void proofScan.scan(f, Number(amountDue || 0)); }} required label="Please upload your payment proof to complete payment process." labelClassName="text-base" />
                      <PaymentProofScanNotice scanning={proofScan.scanning} result={proofScan.result} expectedAmount={Number(amountDue || 0)} />
                    </>
                  )}
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={goBack} className="flex-1 h-10">Back</Button>
                    <Button
                      onClick={handleSubmitPayment}
                      disabled={!creditReady || submitting || (!proofFile && !fullyCoveredByCredit)}
                      className="flex-1 h-10"
                    >
                      {submitting ? 'Submitting…' : fullyCoveredByCredit ? 'Confirm using credit' : 'Submit payment'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'pay_invoice' && (
            <>
              <Bubble who="bot">
                {payInvFullyCovered
                  ? 'Your credit covers this in full — no payment needed.'
                  : 'Review the payment details, choose a payment method and upload your proof.'}
              </Bubble>
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="space-y-2">
                    {pendingMembership && (
                      <div className="rounded-md border px-3 py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium">{pendingMembership.name}</span>
                          <span className="text-sm font-semibold tabular-nums">{curSym}{pendingMembership.price.toFixed(2)}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">GST included. Invoice issued when payment is submitted.</p>
                      </div>
                    )}
                    {payInvoices.map((inv) => (
                      <div key={inv.id} className="rounded-md border px-3 py-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium">{inv.invoice_number}</span>
                          <span className="text-sm font-semibold tabular-nums">{curSym}{Number(inv.balance_due).toFixed(2)}</span>
                        </div>
                        <div className="space-y-0.5">
                          {(inv.items || []).map((item) => (
                            <div key={item.id} className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
                              <span className="min-w-0 break-words">
                                {item.description}
                                {item.quantity > 1 ? ` ×${item.quantity}` : ''}
                                {item.term_info ? ` · ${item.term_info}` : ''}
                              </span>
                              <span className="shrink-0 tabular-nums">${Number(item.total_amount).toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1 text-sm border-t pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Total</span>
                      <span className="tabular-nums">{curSym}{payInvTotal.toFixed(2)}</span>
                    </div>
                    {payInvCredit > 0 && (
                      <>
                        <div className="flex items-center justify-between text-green-700">
                          <span>Credit used</span>
                          <span className="tabular-nums">−{curSym}{payInvCredit.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Credit remaining after this</span>
                          <span className="tabular-nums">{curSym}{payInvCreditRemaining.toFixed(2)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1 text-destructive">
                      <span className="text-base font-semibold">Amount to pay</span>
                      <span className="text-lg font-bold tabular-nums shrink-0">{creditReady ? `${curSym}${payInvAmountDue.toFixed(2)}` : creditError ? 'Credit unavailable' : 'Checking credit…'}</span>
                    </div>
                  </div>

                  {creditError && <Button variant="outline" onClick={() => void refetchCredit()}>Retry credit balance</Button>}
                  {creditReady && !payInvFullyCovered && (
                    <>
                      <Select value={payMethod} onValueChange={(v) => setPayMethod(v as any)}>
                        <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {allowedPayMethods.map(m => (
                            <SelectItem key={m} value={m}>
                              {m === 'paynow' ? 'PayNow' : 'Bank Transfer'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <PaymentInfoDisplay
                        paymentMethod={payMethod}
                        bankTransferInfo={paymentOptions?.bank_transfer_info}
                        paynowQrUrl={paynowAllowed ? paymentOptions?.paynow_qr_url : null}
                        paynow={paynowAllowed ? { amount: payInvAmountDue, branchId, clientRef: payInvClientRef.current, onRefresh: refetchCredit } : null}
                      />
                      <ProofOfPaymentUpload
                        value={payInvProofFile}
                        onChange={(f) => { setPayInvProofFile(f); void payInvScan.scan(f, Number(payInvAmountDue || 0)); }}
                        required
                        label="Please upload your payment proof to complete payment process." labelClassName="text-base"
                      />
                      <PaymentProofScanNotice scanning={payInvScan.scanning} result={payInvScan.result} expectedAmount={Number(payInvAmountDue || 0)} />
                    </>
                  )}
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={goBack} className="flex-1 h-10">Back</Button>
                    <Button
                      onClick={handlePayInvoices}
                      disabled={!creditReady || submitting || (!payInvProofFile && !payInvFullyCovered)}
                      className="flex-1 h-10"
                    >
                      {submitting ? 'Submitting…' : payInvFullyCovered ? 'Confirm using credit' : 'Submit payment'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'payment_done' && (
            <Bubble who="bot">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>Thanks! Your payment has been received and is pending verification.</span>
              </div>
              {lastTxn?.reference && (
                <div className="mt-2 rounded-md border bg-muted/40 p-2 text-sm">
                  <div className="text-xs text-muted-foreground">{lastTxn.label} · transaction code</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold break-all">{lastTxn.reference}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0"
                      onClick={() => {
                        navigator.clipboard?.writeText(lastTxn.reference).then(
                          () => toast.success('Copied'),
                          () => toast.error('Could not copy'),
                        );
                      }}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" /> Copy
                    </Button>
                  </div>
                  {lastTxn.amount != null && (
                    <div className="text-xs text-muted-foreground mt-1">Amount: ${lastTxn.amount.toFixed(2)}</div>
                  )}
                  <div className="text-[11px] text-muted-foreground mt-1">Please keep this code. You don't need to submit again.</div>
                </div>
              )}
            </Bubble>
          )}

          {/* ---------- Lesson schedule / reschedule ---------- */}
          {stage === 'lesson_action' && (
            <>
              <Bubble who="bot">Would you like to schedule a new lesson or reschedule an existing one?</Bubble>
              <Card>
                <CardContent className="p-3 space-y-2">
                  <Button
                    variant="outline"
                    className="w-full h-11 justify-between"
                    onClick={() => goTo('lesson_request')}
                  >
                    Schedule a new lesson <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full h-11 justify-between"
                    onClick={() => goTo('lesson_request')}
                  >
                    Reschedule an existing lesson <ArrowRight className="h-4 w-4" />
                  </Button>
                  <p className="text-[11px] text-muted-foreground pt-1">
                    You can do both on the next screen — pick a date to add or cancel a class.
                  </p>
                </CardContent>
              </Card>
            </>
          )}

          {stage === 'lesson_request' && (
            <>
              <Bubble who="bot">
                Pick a date to see your kids class times. Tap an open time to <span className="text-emerald-600 font-medium">book it</span>, or tap one of your booked classes to <span className="text-destructive font-medium">cancel it</span>.
              </Bubble>

              {/* Term switcher: current + future invoiced terms */}
              {invoicedTerms.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                  {invoicedTerms.map(t => {
                    const active = t.term_id === selectedTermId;
                    return (
                      <button
                        key={t.term_id}
                        type="button"
                        onClick={() => setSelectedTermId(t.term_id)}
                        className={cn(
                          'shrink-0 rounded-full border px-3 py-1 text-[11px] whitespace-nowrap transition',
                          active
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background hover:bg-muted border-border'
                        )}
                      >
                        {t.term_name}{t.is_current ? ' · current' : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Term context strip */}
              {termCtx ? (
                <Card>
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium truncate">{termCtx.term_name}</p>
                      <Badge variant="secondary" className="text-[11px]">
                        {termCtx.is_unlimited
                          ? '∞ unbooked'
                          : `${Math.max(0, termCtx.unbooked_count - Object.keys(newBookings).length + Object.keys(cancellations).length)} unbooked`}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDate(termCtx.start_date)} – {formatDate(termCtx.end_date)}
                    </p>
                    <div className="flex gap-3 flex-wrap text-[10px] pt-1">
                      <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-blue-500" /> your class</span>
                      <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> to book</span>
                      <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-full bg-destructive" /> to cancel</span>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card><CardContent className="p-3 text-xs text-muted-foreground">
                  {termCtxLoading
                    ? 'Loading term…'
                    : termCtxError
                      ? 'Could not load term right now. Please try again shortly.'
                      : 'No active term found for your branch yet. Our team will set this up — please reach out if urgent.'}
                </CardContent></Card>
              )}

              {/* Calendar */}
              {termCtx && (
                <Card>
                  <CardContent className="p-0">
                    <Calendar
                      mode="single"
                      selected={pickedDate}
                      month={calMonth || (pickedDate || new Date(termCtx.start_date))}
                      onMonthChange={setCalMonth}
                      onSelect={(d) => {
                        if (!d) return;
                        setPickedDate(d);
                        setSlotDialogOpen(true);
                      }}
                      disabled={isDateDisabled}
                      fromDate={new Date(termCtx.start_date)}
                      toDate={new Date(termCtx.end_date)}
                      modifiers={{
                        booked: (d) => dateHasBooking(d),
                        hasNewPick: (d) => Object.keys(newBookings).some(k => k.startsWith(toIso(d) + '_')),
                        hasCancelPick: (d) => Object.values(cancellations).some(c => c.date === toIso(d)),
                      }}
                      modifiersClassNames={{
                        booked: 'relative after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-blue-500',
                        hasNewPick: 'ring-2 ring-emerald-500 ring-inset rounded-md',
                        hasCancelPick: 'ring-2 ring-destructive ring-inset rounded-md',
                      }}
                      className="p-2 pointer-events-auto"
                    />
                  </CardContent>
                </Card>
              )}

              {/* Picked changes summary */}
              {(Object.keys(cancellations).length > 0 || Object.keys(newBookings).length > 0) && (
                <Card>
                  <CardContent className="p-3 space-y-2">
                    <p className="text-xs font-medium">Your changes</p>
                    {Object.entries(cancellations).map(([id, c]) => (
                      <div key={id} className="flex items-center justify-between gap-2 text-xs p-2 rounded border border-destructive/40 bg-destructive/5">
                        <span className="text-destructive">
                          Cancel {formatDate(c.date)} · {c.start_time.slice(0,5)}–{c.end_time.slice(0,5)}
                        </span>
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs"
                          onClick={() => setCancellations(prev => { const n = { ...prev }; delete n[id]; return n; })}>
                          Undo
                        </Button>
                      </div>
                    ))}
                    {Object.entries(newBookings).map(([key, b]) => (
                      <div key={key} className="flex items-center justify-between gap-2 text-xs p-2 rounded border border-emerald-500/40 bg-emerald-500/5">
                        <span className="text-emerald-700 dark:text-emerald-400">
                          Book {formatDate(b.date)} · {b.start_time.slice(0,5)}–{b.end_time.slice(0,5)}{b.class_type ? ` · ${b.class_type}` : ''}
                        </span>
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs"
                          onClick={() => setNewBookings(prev => { const n = { ...prev }; delete n[key]; return n; })}>
                          Undo
                        </Button>
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground pt-1">
                      Net: {netLessons >= 0 ? '+' : ''}{netLessons} lesson{Math.abs(netLessons) === 1 ? '' : 's'}
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Notes + Submit */}
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Remarks (optional)</Label>
                    <Textarea
                      value={lessonNotes}
                      onChange={(e) => setLessonNotes(e.target.value.slice(0, 500))}
                      rows={2}
                      placeholder="Anything we should know?"
                      maxLength={500}
                      className="min-h-0"
                    />
                  </div>
                  <Button onClick={handleSubmitLessonRequest} disabled={submitting} className="w-full h-11">
                    {submitting ? 'Submitting…' : 'Submit request'}
                  </Button>
                  <p className="text-[11px] text-muted-foreground">
                    Our team will confirm your booking and update your attendance shortly.
                  </p>
                </CardContent>
              </Card>

              {/* Slot dialog */}
              <Dialog open={slotDialogOpen} onOpenChange={setSlotDialogOpen}>
                <DialogContent className="max-w-md max-h-[85vh]">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      {pickedDate ? formatDate(toIso(pickedDate)) : ''}
                    </DialogTitle>
                  </DialogHeader>
                  {pickedDate && (() => {
                    const iso = toIso(pickedDate);
                    const dayBookings = bookingsByDate[iso] || [];
                    const slots = slotsForDate(pickedDate);
                    const openSlots = slots.filter(s => !s.studentAlreadyBooked);
                    const _today = new Date(); _today.setHours(0,0,0,0);
                    const isPastDate = pickedDate < _today;

                    return (
                      <div className="space-y-3">
                        {dayBookings.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-medium text-muted-foreground">Your booked classes</p>
                            {dayBookings.map(b => {
                              const picked = !!cancellations[b.id];
                              const now = new Date();
                              const lessonStart = new Date(`${b.scheduled_date}T${b.start_time}`);
                              const isPast = now.getTime() >= lessonStart.getTime();
                              const isAttendanceOnly = b.status === 'attended';
                              const cancellable = !isAttendanceOnly && now.getTime() < lessonStart.getTime() - 60 * 60 * 1000;
                              const att = b.attendance_status;
                              const attLabel =
                                att === 'present' ? 'Present'
                                : att === 'late' ? 'Late'
                                : att === 'absent' ? 'Absent'
                                : att === 'makeup' ? 'Makeup'
                                : att === 'trial' ? 'Trial'
                                : null;
                              const attClass =
                                att === 'present' || att === 'late' || att === 'makeup' || att === 'trial'
                                  ? 'text-emerald-600'
                                  : att === 'absent'
                                    ? 'text-destructive'
                                    : 'text-muted-foreground';
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  disabled={!cancellable}
                                  className={cn(
                                    'w-full text-left rounded border min-h-11 px-3 py-1.5 text-sm flex items-center justify-between gap-2 transition-colors',
                                    picked
                                      ? 'border-destructive bg-destructive/10 text-destructive'
                                      : 'border-blue-500/40 bg-blue-500/5',
                                    cancellable ? 'hover:border-destructive/60' : 'cursor-default opacity-90',
                                  )}
                                  onClick={() => {
                                    if (!cancellable) return;
                                    setCancellations(prev => {
                                      const n = { ...prev };
                                      if (n[b.id]) { delete n[b.id]; }
                                      else {
                                        n[b.id] = {
                                          date: b.scheduled_date,
                                          start_time: b.start_time,
                                          end_time: b.end_time,
                                          class_type: b.class_type,
                                          timetable_id: b.timetable_id,
                                          scheduled_class_id: b.id,
                                        };
                                      }
                                      return n;
                                    });
                                  }}
                                >
                                  <span className="flex flex-col">
                                    <span>{b.start_time.slice(0,5)}–{b.end_time.slice(0,5)}{b.class_type ? ` · ${b.class_type}` : ''}</span>
                                    {attLabel && (
                                      <span className={cn('text-[11px]', attClass)}>{attLabel}</span>
                                    )}
                                    {b.status === 'requested' && (
                                      <span className="text-[11px] text-muted-foreground">Awaiting staff approval</span>
                                    )}
                                  </span>
                                  <span className="text-[11px] shrink-0">
                                    {picked
                                      ? 'Cancelling'
                                      : cancellable
                                        ? 'Tap to cancel'
                                        : isAttendanceOnly || (isPast && attLabel)
                                          ? (att === 'absent' ? 'Marked' : 'Attended')
                                          : isPast
                                            ? 'Past'
                                            : 'Closed'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-muted-foreground">Available class times</p>
                          {isPastDate ? (
                            <p className="text-xs text-muted-foreground">Booking closed for past dates.</p>
                          ) : openSlots.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No open slots for this date.</p>
                          ) : null}
                          {!isPastDate && openSlots.map(s => {
                            const key = `${iso}_${s.id}`;
                            const picked = !!newBookings[key];
                            const full = s.isFull && !picked;
                            const tooLate = s.isTooLate && !picked;
                            const disabled = full || tooLate;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                disabled={disabled}
                                className={cn(
                                  'w-full text-left rounded border h-11 px-3 text-sm flex items-center justify-between transition-colors',
                                  picked
                                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                    : disabled
                                      ? 'opacity-50 cursor-not-allowed border-border'
                                      : 'border-border hover:border-emerald-500/60'
                                )}
                                onClick={() => {
                                  if (picked) {
                                    setNewBookings(prev => { const n = { ...prev }; delete n[key]; return n; });
                                    return;
                                  }
                                  if (disabled) return;
                                  if (Object.keys(newBookings).length + 1 > maxNew) {
                                    toast.error(`You only have ${maxNew} lesson${maxNew === 1 ? '' : 's'} left to book. Cancel an existing one first.`);
                                    return;
                                  }
                                  setNewBookings(prev => ({
                                    ...prev,
                                    [key]: {
                                      date: iso,
                                      start_time: s.start_time,
                                      end_time: s.end_time,
                                      class_type: s.class_type,
                                      timetable_id: s.id,
                                    },
                                  }));
                                }}
                              >
                                <span>
                                  {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)} · {s.class_type}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {picked ? 'Booking' : full ? 'Full' : tooLate ? 'Closed' : `${s.effectiveCount}/${s.max_capacity}`}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex justify-between gap-2 pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const iso2 = toIso(pickedDate);
                              setCancellations(prev => {
                                const n = { ...prev };
                                Object.keys(n).forEach(k => { if (n[k]!.date === iso2) delete n[k]; });
                                return n;
                              });
                              setNewBookings(prev => {
                                const n = { ...prev };
                                Object.keys(n).forEach(k => { if (k.startsWith(iso2 + '_')) delete n[k]; });
                                return n;
                              });
                            }}
                          >
                            Clear day
                          </Button>
                          <Button type="button" size="sm" onClick={() => setSlotDialogOpen(false)}>Done</Button>
                        </div>
                      </div>
                    );
                  })()}
                </DialogContent>
              </Dialog>
            </>
          )}


          {stage === 'lesson_request_done' && (
            <Bubble who="bot">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>Thanks! Your lesson request has been received. We'll confirm and update your attendance shortly.</span>
              </div>
            </Bubble>
          )}

          {isTerminalStage && (
            <>
              <Bubble who="bot">Is there anything else I can help you with?</Bubble>
              {matched ? mainMenuCard : (
                <Card>
                  <CardContent className="p-3 space-y-2">
                    <Button variant="outline" className="w-full h-11 justify-between" onClick={() => goTo('identify')}>
                      Start again <ArrowRight className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" className="w-full h-11 justify-between" onClick={() => goTo('choice')}>
                      Other options <ArrowRight className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              )}
            </>
          )}

        </div>
      </main>
      <AlertDialog open={!!pendingPreorder} onOpenChange={(open) => !open && setPendingPreorder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Preorder item</AlertDialogTitle>
            <AlertDialogDescription>
              Please allow 3–4 weeks for delivery. Do you want to add this preorder item to your cart?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingPreorder) {
                  commitCartItem(
                    pendingPreorder.product,
                    pendingPreorder.size,
                    pendingPreorder.selectedOptions,
                    pendingPreorder.gradingSlotId,
                    pendingPreorder.termId,
                    pendingPreorder.termName,
                    pendingPreorder.qty,
                  );
                }
                setPendingPreorder(null);
              }}
            >
              Add to cart
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

type RowDraftShape = { picked: boolean; size: string; color: string; gender: string; termId: string; qty: number; plan?: FeePaymentPlan | undefined };

const ProductRow: React.FC<{
  product: ChatProduct;
  branchCountry?: string | null | undefined;
  terms?: ChatTerm[] | undefined;
  defaultGender?: string | undefined;
  isLessonCategory?: boolean | undefined;
  isSchoolFees?: boolean | undefined;
  siblingDiscount?: number | undefined;
  earlyBranch?: string | undefined;
  siblingUsedTerms?: Record<string, boolean> | undefined;
  lockedPlans?: Record<string, FeePaymentPlan | null> | undefined;
  studentId?: string | null | undefined;
  draft?: RowDraftShape | undefined;
  onDraftChange: (d: RowDraftShape) => void;
}> = ({ product, branchCountry, terms, defaultGender, isLessonCategory, isSchoolFees, siblingDiscount: siblingDiscountRaw = 0, earlyBranch, siblingUsedTerms = {}, lockedPlans = {}, studentId, draft, onDraftChange }) => {
  const sizes = product.requires_size ? (product.available_sizes || getVariantArray(product, 'sizes')) : [];
  const colors = getVariantArray(product, 'colors');
  const genders = getVariantArray(product, 'genders');
  // Hide already-paid terms entirely
  const selectableTerms = useMemo(() => (terms || []).filter(t => !t.is_paid), [terms]);
  const showTerms = selectableTerms.length > 0;
  // Default to the next upcoming term, unless the student is locked into the
  // 4-week plan for the term currently running.
  const defaultTerm = useMemo(() => {
    if (selectableTerms.length === 0) return null;
    const today = toISODate(new Date());
    const current = selectableTerms.find(t => t.start_date <= today && t.end_date >= today);
    if (current && lockedPlans[current.term_id] === 'four_weeks') return current;
    return selectableTerms.find(t => t.start_date > today) || selectableTerms[0];
  }, [selectableTerms, lockedPlans]);

  // Normalize defaultGender against allowed variant genders (case-insensitive)
  const normalizedDefaultGender = useMemo(() => {
    if (!defaultGender || genders.length === 0) return '';
    const match = genders.find(g => g.toLowerCase() === defaultGender.toLowerCase());
    return match || '';
  }, [defaultGender, genders]);

  const d = draft || {
    picked: false,
    size: '',
    color: '',
    gender: normalizedDefaultGender,
    termId: defaultTerm?.term_id || '',
    qty: Math.max(1, defaultTerm?.remaining_weeks ?? defaultTerm?.total_weeks ?? 1),
  };

  // Initialise draft on first mount so parent has a record (for defaults)
  useEffect(() => {
    if (!draft) onDraftChange(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If matched defaults arrive after first render, fill them in once
  useEffect(() => {
    if (!draft) return;
    let next = draft;
    if (!next.gender && normalizedDefaultGender) {
      next = { ...next, gender: normalizedDefaultGender };
    }
    if (showTerms && !next.termId && defaultTerm) {
      next = { ...next, termId: defaultTerm.term_id, qty: Math.max(1, defaultTerm.remaining_weeks ?? defaultTerm.total_weeks ?? 1) };
    }
    if (next !== draft) onDraftChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedDefaultGender, defaultTerm?.term_id]);

  const update = (patch: Partial<typeof d>) => onDraftChange({ ...d, ...patch });
  const togglePicked = () => update({ picked: !d.picked });
  const selectedTerm = selectableTerms.find(t => t.term_id === d.termId) || null;
  const allTermsPaid = !!terms && terms.length > 0 && selectableTerms.length === 0;

  return (
    <div
      className={cn(
        'border rounded-lg p-2.5 space-y-2 cursor-pointer transition-colors',
        d.picked ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'hover:border-primary/40',
        allTermsPaid && 'opacity-60 cursor-not-allowed',
      )}
      onClick={(e) => {
        if (allTermsPaid) return;
        // Don't toggle when clicking on inner controls
        const target = e.target as HTMLElement;
        if (target.closest('[data-row-control]')) return;
        togglePicked();
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium line-clamp-2 break-words text-left">{product.product_name}</p>
          {!isLessonCategory && !isSchoolFees && (
            <p className="text-xs text-muted-foreground text-left">${getDisplayPrice(product, branchCountry).toFixed(2)}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          {product.requires_size && <Badge variant="secondary" className="text-[10px]">Size required</Badge>}
          {isPreorderProduct(product) && <Badge variant="outline" className="text-[10px]">Preorder</Badge>}
          {allTermsPaid && <Badge variant="outline" className="text-[10px]">All terms paid</Badge>}
        </div>
      </div>

      {d.picked && !allTermsPaid && (
        <div className="space-y-2" data-row-control onClick={(e) => e.stopPropagation()}>
          {showTerms && (
            <div className="space-y-2">
              <Select value={d.termId} onValueChange={(v) => {
                const t = selectableTerms.find(x => x.term_id === v);
                update({ termId: v, qty: Math.max(1, t?.remaining_weeks ?? t?.total_weeks ?? 1) });
              }}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Pick term" /></SelectTrigger>
                <SelectContent>
                  {selectableTerms.map(t => (
                    <SelectItem key={t.term_id} value={t.term_id}>{t.term_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(() => {
                const weekly = getDisplayPrice(product, branchCountry, d.termId);
                const termWeeks = Math.max(1, selectedTerm?.remaining_weeks ?? selectedTerm?.total_weeks ?? 1);
                const locked = d.termId ? lockedPlans[d.termId] : null;
                const plan: FeePaymentPlan = locked === 'four_weeks' ? 'four_weeks' : (d.plan || 'term');
                const siblingDiscount = d.termId && siblingUsedTerms[d.termId] ? 0 : siblingDiscountRaw;
                const early = earlyPaymentDiscountFor(selectedTerm?.start_date, termWeeks, selectedTerm?.total_weeks, undefined, earlyBranch);
                const fullW = selectedTerm?.remaining_weeks ?? selectedTerm?.total_weeks ?? null;
                const sib4 = siblingAmountFor(FOUR_WEEK_WEEKS, fullW, siblingDiscountRaw || 0);
                const fourWeekTotal = Math.max(0, weekly * FOUR_WEEK_WEEKS - sib4);
                const termTotal = Math.max(0, weekly * termWeeks - early - (siblingDiscount || 0));
                return (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => update({ plan: 'four_weeks' })}
                        className={cn(
                          'rounded-md border p-2 text-left',
                          plan === 'four_weeks' ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'hover:border-primary/40',
                        )}
                      >
                        <p className="text-xs font-medium">4 weeks</p>
                        <p className="text-[11px] text-muted-foreground">4 × ${weekly.toFixed(2)}</p>
                        <p className="text-xs font-semibold">${fourWeekTotal.toFixed(2)}</p>
                      </button>
                      <button
                        type="button"
                        disabled={locked === 'four_weeks'}
                        onClick={() => update({ plan: 'term' })}
                        className={cn(
                          'rounded-md border p-2 text-left disabled:opacity-50',
                          plan === 'term' ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'hover:border-primary/40',
                        )}
                      >
                        <p className="text-xs font-medium">{(selectedTerm?.paid_weeks ?? 0) > 0 ? 'Rest of term' : 'Full term'}</p>
                        <p className="text-[11px] text-muted-foreground">{termWeeks} × ${weekly.toFixed(2)}</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-semibold">${termTotal.toFixed(2)}</p>
                          {(early + (siblingDiscount || 0)) > 0 && (
                            <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                              Save ${(early + (siblingDiscount || 0)).toFixed(0)}
                            </span>
                          )}
                        </div>
                        {(early > 0 || siblingDiscount > 0) && (
                          <p className="text-[10px] text-green-700">
                            {[early > 0 ? 'early payment' : null, siblingDiscount > 0 ? 'sibling' : null]
                              .filter(Boolean).join(' + ')} discount
                          </p>
                        )}
                      </button>
                    </div>
                    {studentId && d.termId && (
                      <TermWeekStrip studentId={studentId} termId={d.termId} weeks={plan === 'four_weeks' ? FOUR_WEEK_WEEKS : termWeeks} always />
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {locked === 'four_weeks'
                        ? 'You are on the 4-week plan for this term, so only that option is available.'
                        : FOUR_WEEK_NOTE}
                    </p>
                  </div>
                );
              })()}
            </div>
          )}
          {!showTerms && isLessonCategory && (
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {isSchoolFees ? 'Number of lessons' : 'Quantity'}
              </Label>
              <Input
                type="number"
                min={1}
                value={d.qty || 1}
                onChange={(e) => update({ qty: Math.max(1, parseInt(e.target.value) || 1) })}
                className="h-9 text-xs"
                placeholder="Quantity"
              />
              {isSchoolFees && (
                <p className="text-xs font-semibold">
                  ${(getDisplayPrice(product, branchCountry, d.termId) * Math.max(1, d.qty || 1)).toFixed(2)}
                  <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                    ({Math.max(1, d.qty || 1)} × ${getDisplayPrice(product, branchCountry, d.termId).toFixed(2)})
                  </span>
                </p>
              )}
            </div>
          )}
          {product.requires_size && sizes.length > 0 && (
            <Select value={d.size} onValueChange={(v) => update({ size: v })}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Pick size" /></SelectTrigger>
              <SelectContent>
                {sizes.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {colors.length > 0 && (
            <Select value={d.color} onValueChange={(v) => update({ color: v })}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Pick colour" /></SelectTrigger>
              <SelectContent>{colors.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {genders.length > 0 && (
            <Select value={d.gender} onValueChange={(v) => update({ gender: v })}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Pick gender" /></SelectTrigger>
              <SelectContent>{genders.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </div>
      )}
    </div>
  );
};

export default PublicHelloChat;
