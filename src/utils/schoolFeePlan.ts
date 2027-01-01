/**
 * School fee payment plans.
 *
 * Fees can be paid one of two ways:
 *  - four_weeks: weekly price x 4, no discounts
 *  - term:       weekly price x term teaching weeks, discounts apply
 *
 * Once a student has paid a 4-week plan inside a term, the same plan applies
 * for the rest of that term.
 */
import { supabase } from '@/integrations/supabase/client';

export type FeePaymentPlan = 'four_weeks' | 'term';

export const FOUR_WEEK_WEEKS = 4;
export const EARLY_PAYMENT_DISCOUNT = 10;
export const EARLY_PAYMENT_DISCOUNT_YISHUN = 5;
/** Early payment amount per child for a branch (Yishun $5, others $10). Mirrors SQL `_early_base`. */
export const earlyDiscountForBranch = (branch?: string | null): number =>
  (branch || '').toLowerCase().includes('yishun') ? EARLY_PAYMENT_DISCOUNT_YISHUN : EARLY_PAYMENT_DISCOUNT;
/** 2027 Term 1 = a term starting in January 2027. Mirrors SQL `_is_2027_t1`. */
export const is2027Term1 = (start?: string | null): boolean => !!start && start.slice(0, 7) === '2027-01';
export const SIBLING_DISCOUNT_DEFAULT = 20;
export const SIBLING_DISCOUNT_YISHUN = 10;

export const FOUR_WEEK_NOTE =
  'Paying for 4 weeks means you continue on the 4-week plan for the rest of this term.';

export const siblingDiscountForBranch = (branchId?: string | null): number =>
  (branchId || '').toLowerCase().includes('yishun')
    ? SIBLING_DISCOUNT_YISHUN
    : SIBLING_DISCOUNT_DEFAULT;

/** Early payment discount needs a full 10- or 12-week term. */
export const EARLY_TERM_WEEKS = [10, 12];
export const earlyTermWeeksOk = (weeks: number, termWeeks: number | null | undefined): boolean =>
  !!termWeeks && EARLY_TERM_WEEKS.includes(Number(termWeeks)) && Number(weeks || 0) >= Number(termWeeks);

/** $10 off a full 10/12-week term paid on or before the term start date. */
/** One-time 2027 Term 1 deadline, inclusive in Singapore time. */
export const EARLY_2027_DEADLINE = '2027-01-04';
export const EARLY_2027_EXTRA = 10;
const sgToday = (now: Date) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
/** Other terms retain their normal deadline; never shorten a later Term 1 start. */
export const earlyPaymentDeadlineFor = (start: string): string =>
  is2027Term1(start) && start < EARLY_2027_DEADLINE ? EARLY_2027_DEADLINE : start;

/** Full-term early payment, including the one-time 04/01/2027 exception. Mirrors SQL `_hello_allowed_discounts`. */
export const earlyPaymentDiscountFor = (termStartDate: string | null | undefined, weeks: number, termWeeks: number | null | undefined, now: Date = new Date(), branch?: string | null): number => {
  if (!termStartDate || !earlyTermWeeksOk(weeks, termWeeks)) return 0;
  if (sgToday(now) > earlyPaymentDeadlineFor(termStartDate)) return 0;
  const extra = is2027Term1(termStartDate) && sgToday(now) <= EARLY_2027_DEADLINE ? EARLY_2027_EXTRA : 0;
  return earlyDiscountForBranch(branch) + extra;
};

/** Sibling / family discount needs at least 4 paid weeks on the line. */
export const SIBLING_MIN_WEEKS = 4;
export const siblingEligible = (weeks: number): boolean => Number(weeks || 0) >= SIBLING_MIN_WEEKS;

/** Sibling discount paid monthly / 4 weeks (less than the full term). */
export const SIBLING_DISCOUNT_PARTIAL = 5;
/** Full-term lines get the full sibling discount; 4+ weeks short of the term get $5; under 4 weeks get 0. */
export const siblingAmountFor = (weeks: number, termWeeks: number | null | undefined, fullAmount: number): number => {
  if (!siblingEligible(weeks) || !(fullAmount > 0)) return 0;
  if (termWeeks && Number(weeks) < Number(termWeeks)) return Math.min(SIBLING_DISCOUNT_PARTIAL, fullAmount);
  return fullAmount;
};
/** Monthly / partial-term lines may get the sibling discount on every invoice in the term. */
export const isPartialTerm = (weeks: number, termWeeks: number | null | undefined): boolean =>
  !!termWeeks && Number(weeks) < Number(termWeeks);

/** Early payment discount: full term's weeks, paid on or before the term start date. */
export const earlyEligible = (weeks: number, termWeeks: number, termStartDate?: string | null, payDate: Date = new Date()): boolean => {
  if (!termStartDate || !earlyTermWeeksOk(weeks, termWeeks)) return false;
  return sgToday(payDate) <= earlyPaymentDeadlineFor(termStartDate);
};

/** True when the student already received a sibling discount for this term. */
export const siblingDiscountUsed = async (studentId?: string | null, termId?: string | null): Promise<boolean> => {
  if (!studentId || !termId) return false;
  try {
    const { data, error } = await supabase.rpc('sibling_discount_used' as any, { p_student_id: studentId, p_term_id: termId });
    if (error) throw error;
    return !!data;
  } catch (e) {
    console.warn('siblingDiscountUsed failed', e);
    return false;
  }
};

export interface PlanQuoteInput {
  weeklyPrice: number;
  termWeeks: number;
  termStartDate?: string | null | undefined;
  /** $20 / $10 sibling discount already resolved for this student, or 0. */
  siblingDiscount?: number | undefined;
}

export interface PlanQuote {
  plan: FeePaymentPlan;
  weeks: number;
  subtotal: number;
  earlyPaymentDiscount: number;
  siblingDiscount: number;
  total: number;
}

export const quotePlan = (plan: FeePaymentPlan, input: PlanQuoteInput): PlanQuote => {
  const weeks = plan === 'four_weeks' ? FOUR_WEEK_WEEKS : Math.max(1, input.termWeeks || 1);
  const subtotal = Number(input.weeklyPrice || 0) * weeks;
  // Discounts are term-plan only.
  const early = plan === 'term' ? earlyPaymentDiscountFor(input.termStartDate, weeks, input.termWeeks) : 0;
  const sibling = siblingAmountFor(weeks, input.termWeeks, Math.max(0, input.siblingDiscount || 0));
  return {
    plan,
    weeks,
    subtotal,
    earlyPaymentDiscount: early,
    siblingDiscount: sibling,
    total: Math.max(0, subtotal - early - sibling),
  };
};

/**
 * Order school-fee products so students see the progression clearly:
 * 1. Little Gaonhae, 2. Foundation to Red, 3. Black Tip & Above, 4. everything else.
 */
export const getSchoolFeeProductSortGroup = (productName: string): number => {
  const name = productName.trim();
  if (name.startsWith('Little Gaonhae')) return 1;
  if (name.startsWith('Foundation to Red')) return 2;
  if (name.startsWith('Black Tip & Above')) return 3;
  if (name.startsWith('Kang Klass') || name.startsWith("Kang's")) return 4;
  if (name.startsWith('Ad-Hoc Lesson') || name.startsWith('Per Lesson')) return 5;
  return 6;
};

export const compareSchoolFeeProducts = (a: { product_name: string }, b: { product_name: string }): number => {
  const groupDiff = getSchoolFeeProductSortGroup(a.product_name) - getSchoolFeeProductSortGroup(b.product_name);
  if (groupDiff !== 0) return groupDiff;
  return a.product_name.localeCompare(b.product_name);
};

/**
 * Returns 'four_weeks' when the student already paid a 4-week plan for this
 * term (so only that plan may be offered), otherwise null.
 */
export const getLockedPlanForTerm = async (
  studentId?: string | null,
  termId?: string | null,
): Promise<FeePaymentPlan | null> => {
  if (!studentId || !termId) return null;
  try {
    const { data, error } = await supabase.rpc('get_student_fee_plan_for_term' as any, {
      p_student_id: studentId,
      p_term_id: termId,
    });
    if (error) throw error;
    return (data as any) === 'four_weeks' ? 'four_weeks' : null;
  } catch (e) {
    console.warn('getLockedPlanForTerm failed', e);
    return null;
  }
};

/** Sibling discount for a student, readable from public (anonymous) pages. */
export const getPublicSiblingDiscount = async (studentId?: string | null): Promise<number> => {
  if (!studentId) return 0;
  try {
    const { data, error } = await supabase.rpc('get_public_sibling_discount' as any, {
      p_student_id: studentId,
    });
    if (error) throw error;
    return Number(data || 0);
  } catch (e) {
    console.warn('getPublicSiblingDiscount failed', e);
    return 0;
  }
};


/** Product whose price is charged per lesson when only 1 week of a class plan is paid. */
export const AD_HOC_LESSON_PRODUCT = 'Ad-Hoc Lesson';
/** Price of a 1-week class line: one ad-hoc lesson per weekly lesson. */
export const adHocWeekPrice = (lessonsPerWeek: number | null | undefined, adHocUnitPrice: number): number =>
  Math.round(Math.max(1, Number(lessonsPerWeek) || 1) * Number(adHocUnitPrice || 0) * 100) / 100;
/** Unit price for a class line: ad-hoc week price at 1 week, otherwise the normal weekly price. */
export const classLineUnitPrice = (weeks: number, weeklyPrice: number, adHocPrice: number | null | undefined): number =>
  Number(weeks) === 1 && adHocPrice != null ? adHocPrice : weeklyPrice;
