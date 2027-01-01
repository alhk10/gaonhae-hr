import { loose } from "@/lib/legacyTypes";
import TermWeekStrip from '@/components/shared/TermWeekStrip';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { formatDate, formatMonthShort, toISODate } from '@/utils/dateFormat';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Calendar, CreditCard, Upload, CheckCircle, AlertCircle, GraduationCap, ArrowRight, Info } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { parseISO, differenceInYears, differenceInMonths, subDays } from 'date-fns';
import { Term, calculateTeachingWeeks, calculateRemainingTeachingWeeks, isInsideTerm } from '@/services/termCalendarService';
import { createInvoice, getSiblingDiscount } from '@/services/invoiceService';
import { siblingAmountFor, siblingDiscountUsed, earlyPaymentDiscountFor } from '@/utils/schoolFeePlan';
import { FOUR_WEEK_NOTE, FOUR_WEEK_WEEKS, getLockedPlanForTerm, type FeePaymentPlan } from '@/utils/schoolFeePlan';
import { createPayment } from '@/services/paymentService';

import ClassScheduleSelector from './ClassScheduleSelector';
import { getInvoiceTemplates, InvoiceTemplate } from '@/services/invoiceTemplateService';
import PaymentInfoDisplay from '@/components/payment/PaymentInfoDisplay';
import { newClientRef } from '@/utils/publicPaymentValidation';
import ProofOfPaymentUpload from '@/components/payment/ProofOfPaymentUpload';
import { GradingSlot } from '@/services/gradingService';
import { formatBeltLevel } from '@/constants/beltLevels';
import { getNextBelt } from './QuickActionsSection';
import { calculateAgeDecimal } from '@/utils/birthDate';

interface PaySchoolFeesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentId: string;
  student: {
    id: string;
    first_name: string;
    last_name: string;
    branch_id?: string | undefined;
    date_of_birth?: string | undefined;
    current_belt?: string | undefined;
  };
  availableTerms: Term[];
  previousEnrollment: any | null;
  gradingSlots?: GradingSlot[] | undefined;
  readOnly?: boolean | undefined;
}

// Calculate age in decimal years (e.g., 4.5 for 4 years 6 months)
function calculateAge(dateOfBirth: string): number {
  return calculateAgeDecimal(dateOfBirth);
}

const PaySchoolFeesDialog: React.FC<PaySchoolFeesDialogProps> = ({
  open,
  onOpenChange,
  studentId,
  student,
  availableTerms,
  previousEnrollment,
  gradingSlots = [],
  readOnly = false,
}) => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'select' | 'success'>('select');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [isRemainingWeeks, setIsRemainingWeeks] = useState<boolean>(false);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedClassSlots, setSelectedClassSlots] = useState<string[]>([]);
  
  // Payment form state
  const [paymentMethod, setPaymentMethod] = useState<string>('paynow');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  // One checkout per opened window: the payment ID on the PayNow QR is reserved against it.
  const checkoutRef = useRef(newClientRef());
  const [isUploading, setIsUploading] = useState(false);

  // Grading opt-in state
  const [includeGrading, setIncludeGrading] = useState(false);
  const [selectedGradingSlotId, setSelectedGradingSlotId] = useState('');
  const [wasGradingIncluded, setWasGradingIncluded] = useState(false);

  const nextBelt = getNextBelt(student.current_belt);

  // Calculate student's age
  const studentAge = useMemo(() => {
    if (!student.date_of_birth) return 0;
    return calculateAge(student.date_of_birth);
  }, [student.date_of_birth]);

  // Fetch previous invoice metadata for prefilling package and class slots
  const { data: previousInvoiceMetadata } = useQuery({
    queryKey: ['student-previous-invoice-metadata', studentId],
    queryFn: async () => {
      const { data: invoices } = await supabase
        .from('invoices')
        .select('id')
        .eq('student_id', studentId)
        .in('status', ['paid', 'draft', 'verified'])
        .order('created_at', { ascending: false });

      if (!invoices || invoices.length === 0) return null;

      const invoiceIds = invoices.map(inv => inv.id);
      const { data: items } = await supabase
        .from('invoice_items')
        .select('metadata, product_id, products(name)')
        .in('invoice_id', invoiceIds)
        .order('created_at', { ascending: false });

      if (!items) return null;

      // Find the most recent item that has term-related metadata (only require term_id)
      for (const item of items) {
        const metadata = (item as any).metadata as any;
        if (metadata?.term_id) {
          const productNameFallback = (item as any).products?.name;
          const productName = metadata.product_name || productNameFallback;
          let selectedClassSlots = metadata.selected_class_slots as string[] | undefined;

          // Fallback: reuse the student's recent lesson bookings as slot suggestions
          if (!selectedClassSlots || selectedClassSlots.length === 0) {
            const { data: recent } = await (supabase
              .from('lesson_bookings' as any)
              .select('timetable_id, lesson_date') as any)
              .eq('student_id', studentId)
              .neq('status', 'rejected')
              .not('timetable_id', 'is', null)
              .order('lesson_date', { ascending: false })
              .limit(100);
            if (recent && recent.length > 0) {
              selectedClassSlots = recent.map((r: any) => `${r.timetable_id}_${r.lesson_date}`);
            }
          }

          return {
            product_name: productName as string | undefined,
            selected_class_slots: selectedClassSlots,
          };
        }
      }
      return null;
    },
    enabled: !!studentId,
  });

  // Fetch paid term IDs for this student
  const { data: paidTermIds = [] } = useQuery({
    queryKey: ['student-paid-terms', studentId],
    queryFn: async () => {
      // Hide terms that are fully paid (weeks cover the term) or already have a draft.
      const [{ data: cov }, { data: drafts }] = await Promise.all([
        supabase.rpc('student_term_coverage' as any, { p_student_id: studentId } as any),
        supabase.from('invoices').select('id').eq('student_id', studentId).eq('status', 'draft'),
      ]);
      const termIds = new Set<string>(((cov as any[]) || []).filter(c => c.fully_paid).map(c => c.term_id));
      const draftIds = (drafts || []).map(d => d.id);
      if (draftIds.length) {
        const { data: items } = await supabase.from('invoice_items').select('metadata').in('invoice_id', draftIds);
        (items || []).forEach(it => { const m = it.metadata as any; if (m?.term_id) termIds.add(m.term_id); });
      }
      return [...termIds];
    },
    enabled: !!studentId,
  });

  // Filter available terms to show only unpaid ones
  const unpaidTerms = useMemo(() => {
    const today = toISODate(new Date());
    return availableTerms
      .filter(term => !paidTermIds.includes(term.id))
      .filter(term => term.end_date >= today)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [availableTerms, paidTermIds]);

  const currentTermForRemaining = useMemo(() => {
    return unpaidTerms.find(term => isInsideTerm(term));
  }, [unpaidTerms]);

  const selectedTerm = unpaidTerms.find(t => t.id === selectedTermId);

  const remainingWeeksForCurrentTerm = useMemo(() => {
    if (!currentTermForRemaining) return 0;
    return calculateRemainingTeachingWeeks(currentTermForRemaining.end_date, currentTermForRemaining.breaks || []);
  }, [currentTermForRemaining]);

  // Fetch branch for country-specific payment methods
  const { data: branch } = useQuery({
    queryKey: ['branch-details', student.branch_id],
    queryFn: async () => {
      if (!student.branch_id) return null;
      const { data } = await supabase
        .from('branches')
        .select('*')
        .eq('id', student.branch_id)
        .single();
      return data;
    },
    enabled: !!student.branch_id,
  });

  // Fetch invoice template for payment info display
  const { data: invoiceTemplate } = useQuery({
    queryKey: ['invoice-template-for-payment', branch?.country],
    queryFn: async () => {
      const countryCodeMap: Record<string, string> = {
        'Singapore': 'SG',
        'Australia': 'AU'
      };
      const countryCode = countryCodeMap[branch?.country || 'Singapore'] || 'SG';
      
      const templates = await getInvoiceTemplates(true);
      return templates.find(t => t.country === countryCode) || null;
    },
    enabled: !!branch?.country,
  });

  // Fetch class products from the Classes category with branch-specific pricing
  const { data: classProducts = [] } = useQuery({
    queryKey: ['class-products-with-pricing', student.branch_id],
    queryFn: async () => {
      if (!student.branch_id) return [];
      
      const { data: categories } = await supabase
        .from('product_categories')
        .select('id')
        .eq('name', 'Classes')
        .single();
      
      if (!categories) return [];
      
      const { data: products } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .eq('category_id', categories.id);
      
      if (!products || products.length === 0) return [];
      
      const productIds = products.map(p => p.id);
      const { data: priceRules } = await supabase
        .from('price_rules')
        .select('*')
        .in('product_id', productIds)
        .eq('branch_id', student.branch_id);
      
      const priceRuleMap = new Map(priceRules?.map(r => [r.product_id, r]) || []);
      
      return products
        .filter(product => {
          const rule = priceRuleMap.get(product.id);
          if (!rule) return true;
          return rule.is_active === true;
        })
        .map(product => {
          const branchRule = priceRuleMap.get(product.id);
          return {
            ...product,
            effective_price: branchRule?.price_override ?? product.base_price,
            has_branch_price: !!branchRule?.price_override,
          };
        });
    },
    enabled: !!student.branch_id,
  });

  // Fetch grading fee product based on belt transition
  const { data: gradingProduct } = useQuery({
    queryKey: ['grading-product-fees', student.current_belt, nextBelt, student.branch_id],
    queryFn: async () => {
      if (!student.current_belt || !nextBelt) return null;
      
      const productName = `${formatBeltLevel(student.current_belt)} >> ${formatBeltLevel(nextBelt)}`;
      
      const { data } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .eq('name', productName)
        .maybeSingle();
      
      if (!data) return null;
      
      if (student.branch_id) {
        const { data: priceRule } = await supabase
          .from('price_rules')
          .select('price_override, is_active')
          .eq('product_id', data.id)
          .eq('branch_id', student.branch_id)
          .maybeSingle();
        
        if (priceRule?.is_active === false) return null;
        
        return {
          ...data,
          effective_price: priceRule?.price_override ?? data.base_price,
        };
      }
      
      return { ...data, effective_price: data.base_price };
    },
    enabled: !!student.current_belt && !!nextBelt,
  });

  // Check for duplicate grading invoice (60-day rule)
  const { data: existingGradingInvoice } = useQuery({
    queryKey: ['grading-duplicate-check-fees', studentId, gradingProduct?.id],
    queryFn: async () => {
      if (!gradingProduct?.id) return null;
      
      const sixtyDaysAgo = toISODate(subDays(new Date(), 60));
      
      const { data } = await supabase
        .from('invoice_items')
        .select(`
          id,
          invoice_id,
          invoices!inner(id, status, created_at, student_id)
        `)
        .eq('product_id', gradingProduct.id)
        .eq('invoices.student_id', studentId)
        .neq('invoices.status', 'cancelled')
        .gte('invoices.created_at', sixtyDaysAgo)
        .limit(1)
        .maybeSingle();

      return data;
    },
    enabled: !!gradingProduct?.id,
  });

  // Check if student is marked as ready for grading by branch admin
  const { data: isReadyForGrading } = useQuery({
    queryKey: ['student-ready-for-grading', studentId],
    queryFn: async () => {
      const { data } = await supabase
        .from('grading_registrations')
        .select('id, ready_for_grading')
        .eq('student_id', studentId)
        .eq('ready_for_grading', true)
        .limit(1)
        .maybeSingle();
      return !!data;
    },
    enabled: !!studentId,
  });

  // Check for sibling discount
  const { data: siblingDiscountBase = 0 } = useQuery({
    queryKey: ['sibling-discount', studentId],
    queryFn: () => getSiblingDiscount(studentId),
    enabled: !!studentId,
  });

  // Payment plan: 4 weeks or full term. Once a 4-week plan is paid inside a
  // term, that plan is locked for the rest of the term.
  const [feePlan, setFeePlan] = useState<FeePaymentPlan>('term');
  const { data: lockedPlan = null } = useQuery({
    queryKey: ['fee-plan-lock', studentId, selectedTermId],
    queryFn: () => getLockedPlanForTerm(studentId, selectedTermId),
    enabled: !!studentId && !!selectedTermId,
  });
  useEffect(() => {
    if (lockedPlan === 'four_weeks') setFeePlan('four_weeks');
  }, [lockedPlan]);

  // Lock state of the term currently running (drives the default term choice)
  const { data: currentTermLock = null } = useQuery({
    queryKey: ['fee-plan-lock-current', studentId, currentTermForRemaining?.id],
    queryFn: () => getLockedPlanForTerm(studentId, currentTermForRemaining!.id),
    enabled: !!studentId && !!currentTermForRemaining?.id,
  });

  // Is grading opt-in eligible?
  const gradingEligible = gradingSlots.length > 0 && !!gradingProduct && !existingGradingInvoice && !!isReadyForGrading;

  // Get selected product
  // Scheduled "new price from term" overrides the branch price for that term onward.
  const { data: termPriceMap } = useQuery({
    queryKey: ['term-unit-prices', student.branch_id],
    queryFn: async () => {
      const { data } = await supabase.rpc('get_term_unit_prices' as any, { p_branch_id: student.branch_id });
      return new Map<string, number>(((data as any[]) || []).map(r => [`${r.product_id}:${r.term_id}`, Number(r.unit_price)]));
    },
    enabled: !!student.branch_id,
  });
  const baseSelectedProduct = classProducts.find(p => p.id === selectedProductId);
  const termPrice = baseSelectedProduct && selectedTermId ? termPriceMap?.get(`${baseSelectedProduct.id}:${selectedTermId}`) : undefined;
  const selectedProduct = baseSelectedProduct && termPrice != null ? { ...baseSelectedProduct, effective_price: termPrice } : baseSelectedProduct;
  const selectedGradingSlot = gradingSlots.find(s => s.id === selectedGradingSlotId);

  // Auto-fill from previous enrollment or previous invoice metadata
  useEffect(() => {
    if (selectedProductId || classProducts.length === 0) return;
    
    // Try previousEnrollment first
    if (previousEnrollment) {
      const matchingProduct = classProducts.find(p => 
        p.name?.toLowerCase() === previousEnrollment.tier_name?.toLowerCase()
      );
      if (matchingProduct) {
        setSelectedProductId(matchingProduct.id);
        return;
      }
    }
    
    // Fallback: match by previous invoice metadata product_name
    if (previousInvoiceMetadata?.product_name) {
      const matchingProduct = classProducts.find(p => 
        p.name?.toLowerCase() === previousInvoiceMetadata.product_name?.toLowerCase()
      );
      if (matchingProduct) {
        setSelectedProductId(matchingProduct.id);
      }
    }
  }, [previousEnrollment, previousInvoiceMetadata, classProducts, selectedProductId]);

  // Auto-fill class timeslots from previous invoice
  useEffect(() => {
    if (
      !selectedTermId ||
      !selectedTerm ||
      !student.branch_id ||
      selectedClassSlots.length > 0 ||
      !previousInvoiceMetadata?.selected_class_slots?.length
    ) return;

    const prefillSlots = async () => {
      // Extract unique timetable IDs from previous slots (format: "timetableId_YYYY-MM-DD")
      const prevTimetableIds = [...new Set(
        previousInvoiceMetadata.selected_class_slots!.map(s => s.split('_')[0])
      )];

      if (prevTimetableIds.length === 0) return;

      // Fetch timetable weekdays for those IDs
      const { data: timetables } = await supabase
        .from('branch_timetables')
        .select('id, weekday')
        .in('id', loose(prevTimetableIds))
        .eq('branch_id', student.branch_id!)
        .eq('is_active', true);

      if (!timetables || timetables.length === 0) return;

      // Build a map of timetableId -> weekday
      const timetableWeekdays = new Map(timetables.map(t => [t.id, t.weekday]));

      // Generate new slot strings for the selected term's date range
      const termStart = new Date(selectedTerm.start_date);
      const termEnd = new Date(selectedTerm.end_date);
      
      // Collect break dates for exclusion
      const breakDates = new Set<string>();
      if (selectedTerm.breaks) {
        for (const brk of selectedTerm.breaks) {
          const bStart = new Date(brk.start_date);
          const bEnd = new Date(brk.end_date);
          for (let d = new Date(bStart); d <= bEnd; d.setDate(d.getDate() + 1)) {
            breakDates.add(toISODate(d));
          }
        }
      }

      const newSlots: string[] = [];
      for (let d = new Date(termStart); d <= termEnd; d.setDate(d.getDate() + 1)) {
        const dateStr = toISODate(d);
        if (breakDates.has(dateStr)) continue;
        
        const dayOfWeek = d.getDay(); // 0=Sun, 1=Mon, ...
        
        for (const [timetableId, weekday] of timetableWeekdays) {
          if (weekday === dayOfWeek) {
            newSlots.push(`${timetableId}_${dateStr}`);
          }
        }
      }

      if (newSlots.length > 0) {
        setSelectedClassSlots(newSlots);
      }
    };

    prefillSlots();
  }, [selectedTermId, selectedTerm, student.branch_id, previousInvoiceMetadata, selectedClassSlots.length]);

  // Clear selected class slots when package changes
  useEffect(() => {
    setSelectedClassSlots([]);
  }, [selectedProductId]);

  // Auto-select the next upcoming term, unless the student is locked into the
  // 4-week plan for the term that is currently running.
  useEffect(() => {
    if (unpaidTerms.length === 0 || selectedTermId) return;
    if (currentTermLock === 'four_weeks' && currentTermForRemaining) {
      setSelectedTermId(currentTermForRemaining.id);
      return;
    }
    const today = toISODate(new Date());
    const upcoming = unpaidTerms.find(t => t.start_date > today);
    setSelectedTermId((upcoming || unpaidTerms[0])!.id);
  }, [unpaidTerms, selectedTermId, currentTermLock, currentTermForRemaining]);

  // Auto-reset grading opt-in when not eligible
  useEffect(() => {
    if (!gradingEligible) setIncludeGrading(false);
  }, [gradingEligible]);

  // Auto-select first grading slot when opting in
  useEffect(() => {
    if (includeGrading && gradingSlots.length > 0 && !selectedGradingSlotId) {
      setSelectedGradingSlotId(gradingSlots[0]!.id);
    }
  }, [includeGrading, gradingSlots, selectedGradingSlotId]);

  // Set default payment method based on country
  useEffect(() => {
    if (branch?.country === 'Australia') {
      setPaymentMethod('bank_transfer');
    } else {
      setPaymentMethod('paynow');
    }
  }, [branch?.country]);

  // Calculate price based on selected product and term weeks
  const fullTermWeeks = useMemo(() => {
    if (!selectedTerm) return 0;
    if (isRemainingWeeks && currentTermForRemaining && selectedTerm.id === currentTermForRemaining.id) {
      return remainingWeeksForCurrentTerm;
    }
    return calculateTeachingWeeks(selectedTerm.start_date, selectedTerm.end_date, selectedTerm.breaks || []);
  }, [selectedTerm, isRemainingWeeks, currentTermForRemaining, remainingWeeksForCurrentTerm]);

  // Billed weeks depend on the chosen plan.
  const termWeeks = feePlan === 'four_weeks' ? FOUR_WEEK_WEEKS : fullTermWeeks;

  const calculatedPrice = selectedProduct 
    ? termWeeks * selectedProduct.effective_price
    : 0;

  const gradingFee = gradingProduct?.effective_price ?? 0;
  
  // Early payment discount: $10 off if paying on or before term start date
  // (full-term plan only)
  const earlyPaymentDiscount = useMemo(() => {
    if (!selectedTerm || feePlan !== 'term') return 0;
    return earlyPaymentDiscountFor(selectedTerm.start_date, termWeeks, (selectedTerm as any).total_weeks ?? fullTermWeeks, undefined, student.branch_id);
  }, [selectedTerm, feePlan, termWeeks, fullTermWeeks]);

  // Sibling discount: 4+ paid weeks, once per student per term.
  const { data: siblingUsedThisTerm = false } = useQuery({
    queryKey: ['sibling-used', studentId, selectedTermId],
    queryFn: () => siblingDiscountUsed(studentId, selectedTermId),
    enabled: !!studentId && !!selectedTermId,
  });
  const partialPlan = termWeeks < fullTermWeeks;
  const siblingAvailable = siblingUsedThisTerm && !partialPlan ? 0 : siblingDiscountBase;
  const siblingDiscount = siblingAmountFor(termWeeks, fullTermWeeks, siblingAvailable);

  // Savings shown on the full-term option (regardless of the plan selected)
  const earlyDiscountBase = useMemo(() => {
    if (!selectedTerm) return 0;
    return earlyPaymentDiscountFor(selectedTerm.start_date, fullTermWeeks, (selectedTerm as any).total_weeks ?? fullTermWeeks, undefined, student.branch_id);
  }, [selectedTerm, fullTermWeeks]);
  const termSavings = earlyDiscountBase + siblingAvailable;

  const fullTermPrice = selectedProduct
    ? Math.max(0, fullTermWeeks * selectedProduct.effective_price - termSavings)
    : 0;
  const fourWeekPrice = selectedProduct ? Math.max(0, FOUR_WEEK_WEEKS * selectedProduct.effective_price - siblingAvailable) : 0;

  const combinedTotal = Math.max(0, calculatedPrice + (includeGrading ? gradingFee : 0) - earlyPaymentDiscount - siblingDiscount);

  // Payment methods based on country
  const getPaymentMethods = () => {
    const country = branch?.country;
    if (country === 'Australia') {
      return [
        { value: 'bank_transfer', label: 'Bank Transfer' },
      ];
    }
    return [
      { value: 'paynow', label: 'PayNow' },
      { value: 'bank_transfer', label: 'Bank Transfer' },
    ];
  };

  // Handle file upload
  const uploadProofOfPayment = async (file: File): Promise<string> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${studentId}.${fileExt}`;
    const filePath = `payment-proofs/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('receipts')
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage
      .from('receipts')
      .getPublicUrl(filePath);

    return publicUrl;
  };

  // Combined create invoice and payment mutation
  const createInvoiceAndPayMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTerm || !selectedProduct || !student.branch_id) {
        throw new Error('Missing required data');
      }

      if (!proofFile) {
        throw new Error('Proof of payment is required');
      }

      // Step 1: Create school fees invoice
      const weeksLabel = isRemainingWeeks ? 'remaining weeks' : 'weeks';
      const invoice = await createInvoice({
        student_id: studentId,
        branch_id: student.branch_id,
        payment_terms_days: 7,
        internal_notes: `Term enrollment: ${selectedTerm.name} - ${selectedProduct.name}${isRemainingWeeks ? ' (Remaining weeks)' : ''}`,
        items: [
          {
            product_id: selectedProduct.id,
            description: `${selectedTerm.name} - ${selectedProduct.name} - ${termWeeks} ${weeksLabel}`,
            quantity: termWeeks,
            unit_price: selectedProduct.effective_price,
            total_override: (earlyPaymentDiscount > 0 || siblingDiscount > 0) ? Math.max(0, termWeeks * selectedProduct.effective_price - earlyPaymentDiscount - siblingDiscount) : undefined,
            metadata: {
              term_id: selectedTerm.id,
              term_name: selectedTerm.name,
              product_name: selectedProduct.name,
              weeks: termWeeks,
              payment_plan: feePlan,
              is_remaining_weeks: isRemainingWeeks,
              selected_class_slots: selectedClassSlots,
              early_payment_discount: earlyPaymentDiscount > 0,
              early_payment_discount_amount: earlyPaymentDiscount > 0 ? earlyPaymentDiscount : undefined,
              sibling_discount_amount: siblingDiscount > 0 ? siblingDiscount : undefined,
              sibling_discount: siblingDiscount > 0 ? siblingDiscount : undefined,
            },
          },
        ],
      });

      // Step 2: Upload proof of payment (shared for both)
      setIsUploading(true);
      const proofUrl = await uploadProofOfPayment(proofFile);

      // Step 3: Create school fees payment
      await createPayment({
        invoice_id: invoice.id,
        amount: invoice.total_amount,
        payment_date: toISODate(new Date()),
        payment_method: paymentMethod as any,
        reference_number: referenceNumber || undefined,
        proof_of_payment_url: proofUrl,
        client_ref: `${checkoutRef.current}:${invoice.id}`,
      });

      // Step 4: Enrollment and scheduled classes are now automatically created by createInvoice

      // Step 5: If grading opted in, create grading invoice + payment
      if (includeGrading && selectedGradingSlot && gradingProduct && student.current_belt) {
        const gradingInvoice = await createInvoice({
          student_id: studentId,
          branch_id: student.branch_id,
          payment_terms_days: 7,
          internal_notes: `Grading registration: ${formatBeltLevel(student.current_belt)} → ${formatBeltLevel(nextBelt)} on ${formatDate(parseISO(selectedGradingSlot.grading_date))}`,
          items: [{
            product_id: gradingProduct.id,
            description: gradingProduct.name,
            quantity: 1,
            unit_price: gradingProduct.effective_price || gradingProduct.base_price || 0,
            metadata: {
              grading_slot_id: selectedGradingSlot.id,
              grading_date: selectedGradingSlot.grading_date,
              current_belt: student.current_belt,
              target_belt: nextBelt,
            },
          }],
        });

        await createPayment({
          invoice_id: gradingInvoice.id,
          amount: gradingInvoice.total_amount,
          payment_date: toISODate(new Date()),
          payment_method: paymentMethod as any,
          reference_number: referenceNumber || undefined,
          proof_of_payment_url: proofUrl,
          client_ref: `${checkoutRef.current}:${gradingInvoice.id}`,
        });
      }

      return { invoice, gradingIncluded: includeGrading };
    },
    onSuccess: (result) => {
      setWasGradingIncluded(result.gradingIncluded);
      setStep('success');
      queryClient.invalidateQueries({ queryKey: ['student-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['student-paid-terms'] });
      queryClient.invalidateQueries({ queryKey: ['student-my-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['student-all-scheduled-classes'] });
      queryClient.invalidateQueries({ queryKey: ['student-entitlements'] });
      if (result.gradingIncluded) {
        queryClient.invalidateQueries({ queryKey: ['grading-registrations'] });
        toast.success('Enrollment and grading registration confirmed!');
      } else {
        toast.success('Invoice created and payment recorded successfully!');
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to create invoice and payment');
    },
    onSettled: () => {
      setIsUploading(false);
    },
  });

  const handleClose = () => {
    checkoutRef.current = newClientRef();
    setStep('select');
    setSelectedTermId('');
    setSelectedProductId('');
    setSelectedClassSlots([]);
    setIsRemainingWeeks(false);
    setFeePlan('term');
    setProofFile(null);
    setReferenceNumber('');
    setIncludeGrading(false);
    setSelectedGradingSlotId('');
    setWasGradingIncluded(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-full max-w-3xl max-h-[85vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg">
            {step === 'select' && 'Pay School Fees'}
          </DialogTitle>
          <DialogDescription>
            {step === 'select' && 'Select your term and class enrollment'}
          </DialogDescription>
        </DialogHeader>

        {step === 'select' && (
          <div className="space-y-3 sm:space-y-4">
            {/* Previous Enrollment Info */}
            {previousEnrollment && (
              <Card className="bg-muted/50">
                <CardContent className="p-3">
                  <p className="text-sm text-muted-foreground">
                    Previous enrollment: <strong>{previousEnrollment.class_type}</strong> ({previousEnrollment.tier_name})
                  </p>
                </CardContent>
              </Card>
            )}

            {/* No unpaid terms available */}
            {unpaidTerms.length === 0 && (
              <Card className="bg-amber-50 border-amber-200">
                <CardContent className="p-4 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-amber-800">All terms are paid</p>
                    <p className="text-sm text-amber-700 mt-1">
                      You have already enrolled for all available terms. Check back later for new terms.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {unpaidTerms.length > 0 && (
              <>
                {/* Term Selection */}
                <div className="space-y-2">
                  <Label>Select Term *</Label>
                  <Select 
                    value={isRemainingWeeks ? `${selectedTermId}:remaining` : selectedTermId} 
                    onValueChange={(value) => {
                      if (value.endsWith(':remaining')) {
                        setSelectedTermId(value.replace(':remaining', ''));
                        setIsRemainingWeeks(true);
                      } else {
                        setSelectedTermId(value);
                        setIsRemainingWeeks(false);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Choose a term" />
                    </SelectTrigger>
                    <SelectContent>
                      {currentTermForRemaining && remainingWeeksForCurrentTerm > 0 && (
                        <SelectItem key={`${currentTermForRemaining.id}:remaining`} value={`${currentTermForRemaining.id}:remaining`}>
                          {currentTermForRemaining.name} - Remaining {remainingWeeksForCurrentTerm} weeks
                          <Badge variant="outline" className="ml-2 text-xs bg-primary/10 text-primary">Now</Badge>
                        </SelectItem>
                      )}
                      {unpaidTerms.map((term, index) => {
                        const isCurrentTerm = currentTermForRemaining?.id === term.id;
                        return (
                          <SelectItem key={term.id} value={term.id}>
                            {term.name} ({formatMonthShort(parseISO(term.start_date))} - {formatDate(parseISO(term.end_date))})
                            {index === 0 && !isCurrentTerm && <Badge variant="secondary" className="ml-2 text-xs">Next</Badge>}
                            {isCurrentTerm && <Badge variant="secondary" className="ml-2 text-xs">Full Term</Badge>}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* Package */}
                <div className="space-y-2">
                  <Label>Package *</Label>
                  {classProducts.length === 0 ? (
                    <div className="text-sm text-muted-foreground p-3 border border-dashed rounded-md bg-muted/30">
                      No packages available for this branch. Please contact your administrator to configure class pricing.
                    </div>
                  ) : (
                    <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select package" />
                      </SelectTrigger>
                      <SelectContent>
                        {classProducts
                          .filter((product) => {
                            // Filter by student's belt level
                            if (product.allowed_belt_levels && product.allowed_belt_levels.length > 0 && student.current_belt) {
                              return product.allowed_belt_levels.includes(student.current_belt);
                            }
                            return true; // No restriction if allowed_belt_levels is null/empty or student has no belt
                          })
                          .map((product) => (
                          <SelectItem key={product.id} value={product.id}>
                            {product.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {/* Payment plan */}
                {selectedTerm && selectedProduct && (
                  <div className="space-y-2">
                    <Label>Payment Option *</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFeePlan('four_weeks')}
                        className={`rounded-lg border p-3 text-left transition-colors ${feePlan === 'four_weeks' ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'hover:border-primary/40'}`}
                      >
                        <p className="text-sm font-medium">4 Weeks</p>
                        <p className="text-xs text-muted-foreground">
                          {FOUR_WEEK_WEEKS} weeks × ${selectedProduct.effective_price.toFixed(2)}
                        </p>
                        <p className="text-sm font-semibold mt-1">${fourWeekPrice.toFixed(2)}</p>
                      </button>
                      <button
                        type="button"
                        disabled={lockedPlan === 'four_weeks'}
                        onClick={() => setFeePlan('term')}
                        className={`rounded-lg border p-3 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${feePlan === 'term' ? 'border-primary ring-1 ring-primary/40 bg-primary/5' : 'hover:border-primary/40'}`}
                      >
                        <p className="text-sm font-medium">Full Term</p>
                        <p className="text-xs text-muted-foreground">
                          {fullTermWeeks} weeks × ${selectedProduct.effective_price.toFixed(2)}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <p className="text-sm font-semibold">${fullTermPrice.toFixed(2)}</p>
                          {termSavings > 0 && (
                            <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                              Save ${termSavings.toFixed(0)}
                            </span>
                          )}
                        </div>
                        {termSavings > 0 && (
                          <p className="text-[11px] text-green-700">
                            {[earlyDiscountBase > 0 ? 'early payment' : null, siblingDiscountBase > 0 ? 'sibling' : null]
                              .filter(Boolean).join(' + ')} discount
                          </p>
                        )}
                      </button>
                    </div>
                    {selectedTerm && <TermWeekStrip studentId={studentId} termId={selectedTerm.id} weeks={termWeeks} always />}
                    <p className="text-xs text-muted-foreground">
                      {lockedPlan === 'four_weeks'
                        ? 'You are on the 4-week plan for this term, so only that option is available.'
                        : FOUR_WEEK_NOTE}
                    </p>
                  </div>
                )}



                {/* Class Schedule Selection */}
                {selectedTerm && selectedProductId && student.branch_id && student.date_of_birth && (
                  <div className="space-y-2">
                    <Label>Select Your Classes</Label>
                    <ClassScheduleSelector
                      branchId={student.branch_id}
                      studentAge={studentAge}
                      selectedSlots={selectedClassSlots}
                      onSlotsChange={setSelectedClassSlots}
                      term={selectedTerm}
                      lessonsPerWeek={selectedProduct?.lessons_per_week!}
                      allowedClassTypes={selectedProduct?.allowed_class_types!}
                      allowedDays={selectedProduct?.lesson_days!}
                    />
                  </div>
                )}

                {/* Grading Opt-In */}
                {gradingEligible && selectedTerm && selectedProduct && (
                  <Card className="border-primary/30 bg-primary/5">
                    <CardContent className="p-3 sm:p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          id="include-grading"
                          checked={includeGrading}
                          onCheckedChange={(v) => setIncludeGrading(!!v)}
                          className="mt-0.5"
                        />
                        <div className="flex-1">
                          <label htmlFor="include-grading" className="font-medium text-foreground cursor-pointer flex items-center gap-2">
                            <GraduationCap className="w-4 h-4" />
                            Your child is ready for the grading, would you like to pay for it together?
                          </label>
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-xs text-muted-foreground">{formatBeltLevel(student.current_belt)}</span>
                            <ArrowRight className="w-3 h-3 text-muted-foreground" />
                            <span className="text-xs font-medium text-foreground">{formatBeltLevel(nextBelt)}</span>
                            {gradingProduct && (
                              <span className="text-xs text-muted-foreground ml-1">— ${gradingFee.toFixed(2)}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {includeGrading && (
                        <div className="space-y-2">
                          <Select value={selectedGradingSlotId} onValueChange={setSelectedGradingSlotId}>
                            <SelectTrigger>
                              <SelectValue placeholder="Choose a grading session" />
                            </SelectTrigger>
                            <SelectContent>
                              {gradingSlots.map(slot => (
                                <SelectItem key={slot.id} value={slot.id}>
                                  {slot.title || `Grading Session`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Summary */}
                {selectedTerm && selectedProduct && (
                  <Card className="bg-primary/5 border-primary/20">
                    <CardContent className="p-2.5 sm:p-4 space-y-1">
                      <div className="flex justify-between text-xs sm:text-sm">
                        <span className="text-muted-foreground">Term</span>
                        <span className="font-medium text-right truncate ml-2">
                          {selectedTerm.name}
                          {isRemainingWeeks && <span className="text-primary ml-1">(Remaining)</span>}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs sm:text-sm">
                        <span className="text-muted-foreground">Duration</span>
                        <span className="font-medium text-right">{termWeeks} {isRemainingWeeks ? 'remaining weeks' : 'weeks'}</span>
                      </div>
                      {selectedClassSlots.length > 0 && (
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="text-muted-foreground">Classes Selected</span>
                          <span className="font-medium">{selectedClassSlots.length}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-xs sm:text-sm">
                        <span className="text-muted-foreground">School Fees</span>
                        <span className="font-medium">${calculatedPrice.toFixed(2)}</span>
                      </div>
                      {includeGrading && gradingProduct && (
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="text-muted-foreground">Grading Fee</span>
                          <span className="font-medium">${gradingFee.toFixed(2)}</span>
                        </div>
                      )}
                      {earlyPaymentDiscount > 0 && (
                        <div className="flex justify-between text-xs sm:text-sm text-green-600">
                          <span>Early Payment Discount</span>
                          <span className="font-medium">-${earlyPaymentDiscount.toFixed(2)}</span>
                        </div>
                      )}
                      {siblingDiscount > 0 && (
                        <div className="flex justify-between text-xs sm:text-sm text-green-600">
                          <span>Sibling Discount</span>
                          <span className="font-medium">-${siblingDiscount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="border-t pt-1.5 flex justify-between">
                        <span className="font-semibold text-sm">Total</span>
                        <span className="font-bold text-sm sm:text-lg">${combinedTotal.toFixed(2)}</span>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Payment Section */}
                {selectedTerm && selectedProduct && (
                  <Card>
                    <CardContent className="p-3 sm:p-4 space-y-3 sm:space-y-4">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <CreditCard className="w-4 h-4" />
                        Payment Details
                        {includeGrading && (
                          <span className="text-xs text-muted-foreground font-normal">(covers both school fees & grading)</span>
                        )}
                      </div>

                      {!readOnly && (
                        <>
                          {/* Payment Method */}
                          <div className="space-y-2">
                            <Label>Payment Method *</Label>
                            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {getPaymentMethods().map((method) => (
                                  <SelectItem key={method.value} value={method.value}>
                                    {method.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Payment Info Display */}
                          <PaymentInfoDisplay
                            paymentMethod={paymentMethod}
                            bankTransferInfo={invoiceTemplate?.bank_transfer_info}
                            paynowQrUrl={invoiceTemplate?.paynow_qr_url}
                            paynow={branch?.country === 'Singapore' ? { amount: combinedTotal, branchId: student.branch_id, clientRef: checkoutRef.current } : null}
                          />

                          {/* Reference Number */}
                          <div className="space-y-2">
                            <Label>Reference Number (Optional)</Label>
                            <Input
                              value={referenceNumber}
                              onChange={(e) => setReferenceNumber(e.target.value)}
                              placeholder="Transaction reference"
                            />
                          </div>

                          {/* Proof of Payment */}
                          <ProofOfPaymentUpload
                            value={proofFile}
                            onChange={setProofFile}
                            required
                          />
                        </>
                      )}

                      {readOnly && (
                        <Alert className="mt-2">
                          <Info className="h-4 w-4" />
                          <AlertDescription>
                            To create invoices and collect payments, please use the Invoice & Payment tab in the Branch Dashboard.
                          </AlertDescription>
                        </Alert>
                      )}
                    </CardContent>
                  </Card>
                )}
              </>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-2">
              <Button variant="outline" onClick={handleClose} className="w-full sm:w-auto">
                {readOnly ? 'Close' : 'Cancel'}
              </Button>
              {!readOnly && (
                <Button
                  onClick={() => createInvoiceAndPayMutation.mutate()}
                  disabled={
                    !selectedTermId || 
                    !selectedProductId || 
                    !proofFile ||
                    (includeGrading && !selectedGradingSlotId) ||
                    createInvoiceAndPayMutation.isPending || 
                    isUploading ||
                    unpaidTerms.length === 0
                  }
                  className="w-full sm:w-auto"
                >
                  {(createInvoiceAndPayMutation.isPending || isUploading) && (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  )}
                  <span className="sm:hidden">{includeGrading ? 'Pay Both' : 'Pay'}</span>
                  <span className="hidden sm:inline">
                    {includeGrading ? 'Create Invoices & Pay Both' : 'Create Invoice & Pay'}
                  </span>
                </Button>
              )}
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="text-center py-4 sm:py-6 space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="font-semibold text-lg">Enrollment Confirmed!</h3>
            {wasGradingIncluded && (
              <p className="text-sm text-purple-700 flex items-center justify-center gap-1.5">
                <GraduationCap className="w-4 h-4" />
                Grading registration also confirmed.
              </p>
            )}
            <Button onClick={handleClose}>
              Done
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PaySchoolFeesDialog;
