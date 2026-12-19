/**
 * Service for the public /hello chat workflow.
 */
import { supabase } from '@/integrations/supabase/client';
import { assertValidPaymentProof, assertValidDateOfBirth } from '@/utils/publicPaymentValidation';
import type { InvoiceTemplate } from '@/utils/invoicePDFGenerator';

export interface ChatSessionInput {
  first_name: string;
  last_name: string;
  date_of_birth: string | null; // yyyy-MM-dd or null
  branch_id: string;
  gender?: string | null | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
}

export interface MatchedStudent {
  id: string;
  first_name: string;
  last_name: string;
  current_belt: string | null;
  status: string;
  gender?: string | null | undefined;
}

export interface ChatProduct {
  product_id: string;
  product_name: string;
  base_price: number;
  branch_price: number;
  requires_size: boolean;
  available_sizes: string[] | null;
  available_variants: any;
  metadata?: Record<string, any> | null | undefined;
  is_term_based?: boolean | undefined;
}

export interface ChatTerm {
  term_id: string;
  term_name: string;
  start_date: string;
  end_date: string;
  total_weeks: number;
  is_paid: boolean;
  paid_weeks?: number | undefined;
  remaining_weeks?: number | undefined;
  covered_until?: string | null | undefined;
}

export interface ChatFeePreference {
  product_id: string;
  product_name: string;
  payment_plan: 'four_weeks' | 'term';
}

export const getChatLatestFeePreference = async (
  session_id: string,
  student_id: string,
  branch_id: string,
): Promise<ChatFeePreference | null> => {
  const { data, error } = await supabase.rpc('get_public_chat_latest_fee_preference' as any, {
    p_session_id: session_id,
    p_student_id: student_id,
    p_branch_id: branch_id,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !['four_weeks', 'term'].includes(row.payment_plan)) return null;
  return row as ChatFeePreference;
};

export const getChatTermsForStudent = async (
  session_id: string,
  student_id: string,
  branch_id: string,
): Promise<ChatTerm[]> => {
  const { data, error } = await supabase.rpc('get_public_chat_terms_for_student' as any, {
    p_session_id: session_id,
    p_student_id: student_id,
    p_branch_id: branch_id,
  });
  if (error) throw error;
  return (data || []) as ChatTerm[];
};

export const createChatSession = async (input: ChatSessionInput): Promise<string> => {
  const { data, error } = await supabase.rpc('create_public_chat_session' as any, {
    p_first_name: input.first_name.trim().toUpperCase(),
    p_last_name: input.last_name.trim().toUpperCase(),
    p_date_of_birth: input.date_of_birth || null,
    p_branch_id: input.branch_id,
    p_gender: input.gender ?? null,
    p_email: input.email?.trim().toLowerCase() || null,
    p_phone: input.phone?.trim() || null,
  });
  if (error) throw error;
  return data as unknown as string;
};

export const updateSessionMatchAndOutcome = async (
  sessionId: string,
  matchedStudentId: string | null,
  outcome: string | null,
) => {
  // Visitors are anonymous, so the write goes through a SECURITY DEFINER RPC.
  const { error } = await supabase.rpc('set_public_chat_session_match' as any, {
    p_session_id: sessionId,
    p_matched_student_id: matchedStudentId,
    p_outcome: outcome,
  });
  if (error) throw error;
};

export const logChatEvent = async (sessionId: string, step: string, payload?: any) => {
  try {
    await supabase.from('public_chat_events').insert({
      session_id: sessionId,
      step,
      payload: payload ?? null,
    });
  } catch (e) {
    // Best effort
    console.warn('logChatEvent failed', e);
  }
};

export const matchStudentByIdentity = async (
  first_name: string,
  last_name: string,
  date_of_birth: string | null,
  branch_id: string,
  extras?: { gender?: string | null | undefined; email?: string | null | undefined; phone?: string | null | undefined },
): Promise<MatchedStudent | null> => {
  const { data, error } = await supabase.rpc('match_student_by_identity' as any, {
    p_first_name: first_name,
    p_last_name: last_name,
    p_dob: date_of_birth,
    p_branch_id: branch_id,
    p_gender: extras?.gender ?? null,
    p_email: extras?.email ?? null,
    p_phone: extras?.phone ?? null,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as MatchedStudent) ?? null;
};

export const getStudentCompletedGradingStages = async (
  studentId: string,
): Promise<number[]> => {
  const { data, error } = await supabase.rpc(
    'get_student_completed_grading_stages' as any,
    { p_student_id: studentId },
  );
  if (error) {
    console.warn('get_student_completed_grading_stages failed', error);
    return [];
  }
  return ((data || []) as Array<{ stage_number: number }>)
    .map(r => Number(r.stage_number))
    .filter(n => Number.isFinite(n));
};

export const getChatProducts = async (
  branch_id: string,
  category_id: string,
  session_id?: string | null,
  student_id?: string | null,
): Promise<ChatProduct[]> => {
  if (session_id && student_id) {
    const { data, error } = await supabase.rpc('get_public_chat_products_for_student' as any, {
      p_session_id: session_id,
      p_student_id: student_id,
      p_branch_id: branch_id,
      p_category_id: category_id,
    });
    if (error) throw error;
    return (data || []) as ChatProduct[];
  }

  const { data, error } = await supabase.rpc('get_public_chat_products' as any, {
    p_branch_id: branch_id,
    p_category_id: category_id,
  });
  if (error) throw error;
  return (data || []) as ChatProduct[];
};

export interface SubmitCallbackInput {
  session_id: string;
  branch_id: string | null;
  branch_name: string | null;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  message: string;
  type?: 'general_callback' | 'trial_lead' | 'lesson_schedule_request' | 'no_match_request' | undefined;
  preferred_time?: string | null | undefined;
  matched_student_id?: string | null | undefined;
  /** Override the notification recipient (defaults to hello@gaonhaetaekwondo.com) */
  notify_email?: string | undefined;
  /** When set, the email subject becomes "<prefix> - <Name>" */
  email_subject_prefix?: string | undefined;
}

export interface LessonChangeItem {
  date: string; // yyyy-MM-dd
  start_time: string;
  end_time: string;
  class_type?: string | null | undefined;
  timetable_id?: string | null | undefined;
  scheduled_class_id?: string | null | undefined;
}

export interface SubmitLessonRequestInput {
  session_id: string;
  branch_id: string;
  branch_name: string | null;
  student_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  cancellations: LessonChangeItem[];
  new_bookings: LessonChangeItem[];
  notes: string | null;
}

const fmtDM = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const submitLessonRequest = async (input: SubmitLessonRequestInput): Promise<string> => {
  // Requests are saved as pending lesson bookings; staff approve them in /access → Attendance.
  const { data, error } = await supabase.rpc('hello_submit_lesson_request' as any, {
    p_session_id: input.session_id,
    p_student_id: input.student_id,
    p_bookings: input.new_bookings as any,
    p_cancellations: input.cancellations as any,
    p_notes: input.notes ?? null,
  });
  if (error) throw new Error(error.message);
  return JSON.stringify(data ?? {});
};

// ---------- Calendar data RPCs ----------

export interface StudentTermContext {
  term_id: string;
  term_name: string;
  start_date: string;
  end_date: string;
  enrollment_id: string;
  class_type: string | null;
  sessions_total: number;
  sessions_remaining: number;
  active_scheduled_count: number;
  unbooked_count: number;
  class_type_scopes: string[] | null;
  age: number | null;
  current_belt: string | null;
  branch_id: string;
  country: string | null;
  attended_this_month: number;
  missed_this_month: number;
  is_unlimited: boolean;
}

export const getStudentTermContext = async (sessionId: string, studentId: string, termId?: string | null): Promise<StudentTermContext | null> => {
  const args: any = { p_session_id: sessionId, p_student_id: studentId };
  if (termId) args.p_term_id = termId;
  const { data, error } = await supabase.rpc('get_public_student_term_context' as any, args);
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as StudentTermContext) ?? null;
};

export interface InvoicedTerm {
  term_id: string;
  term_name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  is_unlimited: boolean;
  sessions_total: number;
  sessions_remaining: number;
}

export const getStudentInvoicedTerms = async (sessionId: string, studentId: string): Promise<InvoicedTerm[]> => {
  const { data, error } = await supabase.rpc('get_public_student_invoiced_terms' as any, {
    p_session_id: sessionId, p_student_id: studentId,
  });
  if (error) throw error;
  return (data || []) as InvoicedTerm[];
};

export interface ChatInvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  metadata: { term_id?: string | undefined; grading_slot_id?: string | undefined } | null;
  term_info?: string | null | undefined;
  grading_info?: string | null | undefined;
}

export interface ChatInvoice {
  id: string;
  invoice_number: string;
  issue_date: string;
  due_date: string | null;
  status: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  notes: string | null;
  items: ChatInvoiceItem[];
  template: InvoiceTemplate | null;
}

export interface ChatInvoicesResult {
  student: { name: string; address: string | null; phone: string | null; email: string | null } | null;
  template: InvoiceTemplate | null;
  invoices: ChatInvoice[];
}

export const getChatInvoices = async (sessionId: string, studentId: string): Promise<ChatInvoicesResult> => {
  const { data, error } = await supabase.rpc('get_public_chat_invoices' as any, {
    p_session_id: sessionId, p_student_id: studentId,
  });
  if (error) throw error;
  const row = (data || {}) as Partial<ChatInvoicesResult>;
  return { student: row.student ?? null, template: row.template ?? null, invoices: row.invoices ?? [] };
};

export interface PayChatInvoicesInput {
  session_id: string;
  student_id: string;
  branch_id: string;
  invoice_ids: string[];
  payment_method: 'paynow' | 'bank_transfer';
  proof_file: File | null;
  client_ref: string;
  membership?: { tier: string; targetId: string | null } | null | undefined;
  /** Total the pay screen showed; the server refuses when the invoices no longer add up to it. */
  expected_total?: number | undefined;
  contact_first_name?: string | undefined;
  contact_last_name?: string | undefined;
}

export interface PayChatInvoicesResult {
  invoice_ids?: string[] | undefined;
  invoice_numbers?: string[] | undefined;
  payment_count: number;
  total_amount: number;
  credit_used: number;
  cash_amount: number;
}

/** Pay one or more existing outstanding invoices (credit first, then PayNow/bank transfer with proof). */
export const payChatInvoices = async (input: PayChatInvoicesInput): Promise<PayChatInvoicesResult> => {
  let proofUrl: string | null = null;

  if (input.proof_file) {
    assertValidPaymentProof(input.proof_file);
    const ext = input.proof_file.name.split('.').pop() || 'jpg';
    const ts = Date.now();
    const fn = (input.contact_first_name || '').trim().toUpperCase();
    const ln = (input.contact_last_name || '').trim().toUpperCase();
    const safeName = `${fn}_${ln}`.replace(/[^A-Z0-9_]/gi, '_');
    const path = `public-hello/${input.branch_id}/${ts}_${safeName}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(path, input.proof_file, { upsert: false, contentType: input.proof_file.type });
    if (uploadError) throw uploadError;

    const { data: signed } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
    proofUrl = signed?.signedUrl ?? path;
  }

  const { data, error } = await supabase.rpc((input.membership ? 'hello_submit_membership_payment' : 'pay_public_chat_invoice') as any, {
    p_session_id: input.session_id,
    p_student_id: input.student_id,
    p_invoice_ids: input.invoice_ids,
    p_payment_method: input.payment_method,
    p_proof_url: proofUrl,
    p_client_ref: input.client_ref,
    p_expected_total: input.expected_total ?? null,
    ...(input.membership ? { p_tier: input.membership.tier, p_target_invoice_id: input.membership.targetId } : {}),
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  await logChatEvent(input.session_id, 'invoice_payment_submitted', { invoice_ids: row?.invoice_ids ?? input.invoice_ids });
  return {
    payment_count: Number(row?.payment_count ?? 0),
    total_amount: Number(row?.total_amount ?? 0),
    credit_used: Number(row?.credit_used ?? 0),
    cash_amount: Number(row?.cash_amount ?? 0),
    invoice_ids: row?.invoice_ids ?? input.invoice_ids,
    invoice_numbers: row?.invoice_numbers ?? [],
  };
};

export interface TimetableSlot {
  id: string;
  weekday: number | null;
  specific_dates?: string[] | null | undefined;
  start_time: string;
  end_time: string;
  class_type: string;
  max_capacity: number;
}

export const getBranchTimetableSlots = async (sessionId: string, studentId: string): Promise<TimetableSlot[]> => {
  const { data, error } = await supabase.rpc('get_public_branch_timetable_slots' as any, {
    p_session_id: sessionId, p_student_id: studentId,
  });
  if (error) throw error;
  return (data || []) as TimetableSlot[];
};

export interface StudentBooking {
  id: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  timetable_id: string | null;
  status: string;
  class_type: string | null;
  attendance_status: string | null;
}

export const getStudentTermBookings = async (sessionId: string, studentId: string, termId?: string | null): Promise<StudentBooking[]> => {
  const args: any = { p_session_id: sessionId, p_student_id: studentId };
  if (termId) args.p_term_id = termId;
  const { data, error } = await supabase.rpc('get_public_student_term_bookings' as any, args);
  if (error) throw error;
  return (data || []) as StudentBooking[];
};

export interface SlotCapacityRow {
  scheduled_date: string;
  timetable_id: string;
  booked_count: number;
}

export const getTermSlotCapacities = async (sessionId: string, studentId: string, timetableIds: string[], termId?: string | null): Promise<SlotCapacityRow[]> => {
  if (timetableIds.length === 0) return [];
  const args: any = { p_session_id: sessionId, p_student_id: studentId, p_timetable_ids: timetableIds };
  if (termId) args.p_term_id = termId;
  const { data, error } = await supabase.rpc('get_public_term_slot_capacities' as any, args);
  if (error) throw error;
  return (data || []) as SlotCapacityRow[];
};

export const getBranchHolidays = async (sessionId: string, studentId: string, from: string, to: string): Promise<string[]> => {
  const { data, error } = await supabase.rpc('get_public_branch_holidays' as any, {
    p_session_id: sessionId, p_student_id: studentId, p_from: from, p_to: to,
  });
  if (error) return [];
  return ((data || []) as Array<{ holiday_date: string }>).map(r => r.holiday_date);
};


export const submitCallback = async (input: SubmitCallbackInput): Promise<string> => {
  const name = `${input.first_name} ${input.last_name}`.trim();
  const { data, error } = await supabase.rpc('create_public_chat_callback' as any, {
    p_session_id: input.session_id,
    p_branch_id: input.branch_id,
    p_name: name,
    p_type: input.type ?? 'general_callback',
    p_message: input.message,
    p_contact_phone: input.contact_phone,
    p_contact_email: input.contact_email,
    p_preferred_time: input.preferred_time ?? null,
    p_first_name: input.first_name || null,
    p_last_name: input.last_name || null,
    p_date_of_birth: input.date_of_birth || null,
    p_gender: null,
    p_matched_student_id: input.matched_student_id ?? null,
    p_outcome: input.type === 'trial_lead' ? 'trial_lead' : 'callback',
  });
  if (error) throw error;
  const callbackId = data as unknown as string;


  await logChatEvent(input.session_id, 'callback_submitted', { callback_id: callbackId, type: input.type });

  // Fire-and-forget email notification — never block the user UX
  try {
    const submittedAt = new Date().toLocaleString('en-GB', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    await supabase.functions.invoke('send-transactional-email', {
      body: {
        templateName: 'hello-callback-request',
        recipientEmail: input.notify_email || 'hello@gaonhaetaekwondo.com',
        idempotencyKey: `hello-callback-${callbackId}`,
        templateData: {
          firstName: input.first_name,
          lastName: input.last_name,
          dateOfBirth: input.date_of_birth ?? '',
          branchName: input.branch_name ?? '',
          phone: input.contact_phone ?? '',
          email: input.contact_email ?? '',
          message: input.message,
          submittedAt,
          subjectPrefix: input.email_subject_prefix ?? '',
        },
      },
    });
    await supabase.rpc('mark_public_chat_callback_email_sent' as any, { p_id: callbackId });
    await logChatEvent(input.session_id, 'callback_email_sent', { callback_id: callbackId });
  } catch (err) {
    console.warn('Callback email send failed (non-blocking)', err);
  }

  return callbackId;
};

export interface SubmitChatPaymentInput {
  session_id: string;
  branch_id: string;
  category: string;
  items: {
    product_id: string | null;
    package_key?: string | null | undefined;
    product_name: string;
    size?: string | null | undefined;
    variant?: string | null | undefined;
    size_variant?: string | null | undefined;
    selected_options?: Record<string, string | null> | undefined;
    grading_slot_id?: string | null | undefined;
    term_id?: string | null | undefined;
    term_name?: string | null | undefined;
    qty: number;
    unit_price: number;
    /** 'four_weeks' | 'term' for school fee items */
    payment_plan?: string | null | undefined;
    /** Term-plan discounts (early payment + sibling) applied to this line */
    discount?: number | undefined;
  }[];
  amount: number;
  payment_method: 'paynow' | 'bank_transfer';
  matched_student_id: string;
  /** Not required when student credit covers the whole amount */
  proof_file: File | null;
  contact_first_name: string;
  contact_last_name: string;
  /** Stable checkout reference: retries return the same invoice instead of a duplicate. */
  client_ref?: string | undefined;
  /** Lessons the student planned before paying (school fees only) */
  planned_schedule?: {
    term_id: string;
    product_id: string;
    slots: PlannedSlot[];
  } | null | undefined;
}

export interface PlannedSlot {
  date: string;
  start_time: string;
  end_time: string;
  timetable_id: string | null;
}


export const getChatStudentCredit = async (sessionId: string, studentId: string): Promise<number> => {
  const { data, error } = await supabase.rpc('get_public_chat_student_credit' as any, {
    p_session_id: sessionId,
    p_student_id: studentId,
  });
  if (error) {
    console.warn('Could not read student credit', error);
    throw error;
  }
  return Number(data ?? 0);
};

export interface SubmitChatPaymentResult {
  invoice_id: string | null;
  invoice_number: string | null;
  /** False when the chosen lesson times could not be saved after payment. */
  schedule_saved: boolean;
}

export const submitChatPayment = async (input: SubmitChatPaymentInput): Promise<SubmitChatPaymentResult> => {
  let proofUrl: string | null = null;

  if (input.proof_file) {
    assertValidPaymentProof(input.proof_file);
    const ext = input.proof_file.name.split('.').pop() || 'jpg';
    const ts = Date.now();
    const fn = (input.contact_first_name || '').trim().toUpperCase();
    const ln = (input.contact_last_name || '').trim().toUpperCase();
    const safeName = `${fn}_${ln}`.replace(/[^A-Z0-9_]/gi, '_');
    const path = `public-hello/${input.branch_id}/${ts}_${safeName}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-proofs')
      .upload(path, input.proof_file, { upsert: false, contentType: input.proof_file.type });
    if (uploadError) throw uploadError;

    const { data: signed } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
    proofUrl = signed?.signedUrl ?? path;
  }

  const { data, error } = await supabase.rpc('submit_public_chat_invoice' as any, {
    p_session_id: input.session_id,
    p_student_id: input.matched_student_id,
    p_branch_id: input.branch_id,
    p_category: input.category,
    p_items: input.items as any,
    p_amount: input.amount,
    p_payment_method: input.payment_method,
    p_proof_url: proofUrl,
    p_client_ref: input.client_ref ?? null,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  await logChatEvent(input.session_id, 'payment_submitted', { invoice_id: row?.invoice_id });

  let scheduleSaved = true;
  const planned = input.planned_schedule;
  if (planned && planned.slots.length > 0 && (row as any)?.invoice_id) {
    try {
      const { error: schedErr } = await supabase.rpc('attach_public_chat_planned_schedule' as any, {
        p_session_id: input.session_id,
        p_student_id: input.matched_student_id,
        p_branch_id: input.branch_id,
        p_invoice_id: (row as any).invoice_id,
        p_term_id: planned.term_id,
        p_product_id: planned.product_id,
        p_slots: planned.slots as any,
      });
      if (schedErr) throw schedErr;
      await logChatEvent(input.session_id, 'planned_schedule_saved', {
        invoice_id: (row as any).invoice_id,
        count: planned.slots.length,
      });
    } catch (err) {
      console.warn('Planned schedule could not be saved', err);
      scheduleSaved = false;
      try {
        await logChatEvent(input.session_id, 'planned_schedule_failed', {
          invoice_id: (row as any).invoice_id,
          error: (err as any)?.message ?? String(err),
        });
      } catch {
        /* logging must never block the payment result */
      }
    }
  }

  return {
    invoice_id: ((row as any)?.invoice_id as string) ?? null,
    invoice_number: ((row as any)?.invoice_number as string) ?? null,
    schedule_saved: scheduleSaved,
  };

};

export interface SubmitInlineRegistrationInput {
  session_id: string;
  branch_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string | null;
  email: string | null;
  phone: string | null;
  notes?: string | null | undefined;
}

/**
 * Inline registration creates a chat callback row (type=registration) for staff to action,
 * since the formal /register form has many required fields (signature, etc) not gathered in chat.
 */
export const submitInlineRegistration = async (input: SubmitInlineRegistrationInput): Promise<string> => {
  const msg = [
    `Inline registration request from chat:`,
    `Name: ${input.first_name} ${input.last_name}`,
    `DOB: ${input.date_of_birth}`,
    input.gender ? `Gender: ${input.gender}` : null,
    input.email ? `Email: ${input.email}` : null,
    input.phone ? `Phone: ${input.phone}` : null,
    input.notes ? `Notes: ${input.notes}` : null,
  ].filter(Boolean).join('\n');

  const { data, error } = await supabase.rpc('create_public_chat_callback' as any, {
    p_session_id: input.session_id,
    p_branch_id: input.branch_id,
    p_name: `${input.first_name} ${input.last_name}`.trim(),
    p_type: 'registration_request',
    p_message: msg,
    p_contact_phone: input.phone,
    p_contact_email: input.email,
    p_preferred_time: null,
    p_first_name: input.first_name || null,
    p_last_name: input.last_name || null,
    p_date_of_birth: input.date_of_birth || null,
    p_gender: input.gender || null,
    p_matched_student_id: null,
    p_outcome: 'register',
  });
  if (error) throw error;
  const newId = data as unknown as string;
  await logChatEvent(input.session_id, 'registration_submitted', { id: newId });
  return newId;
};

export interface ChatStudentPersonalInfo {
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  email: string | null;
  alt_emails: string[];
  phone: string | null;
  alt_phones: string[];
  certificate_name: string | null;
  last_name_first: boolean;
  has_pending_request: boolean;
  has_passport_photo: boolean;
  has_poom_dan_certificate: boolean;
}

export const getChatStudentPersonalInfo = async (
  session_id: string,
  student_id: string,
): Promise<ChatStudentPersonalInfo> => {
  const { data, error } = await supabase.rpc('get_public_chat_student_personal_info' as any, {
    p_session_id: session_id,
    p_student_id: student_id,
  });
  if (error) throw error;
  const d = (data || {}) as any;
  return {
    first_name: d.first_name || '',
    last_name: d.last_name ?? null,
    date_of_birth: d.date_of_birth ?? null,
    email: d.email ?? null,
    alt_emails: Array.isArray(d.alt_emails) ? d.alt_emails : [],
    phone: d.phone ?? null,
    alt_phones: Array.isArray(d.alt_phones) ? d.alt_phones : [],
    certificate_name: d.certificate_name ?? null,
    last_name_first: !!d.last_name_first,
    has_pending_request: !!d.has_pending_request,
    has_passport_photo: !!d.has_passport_photo,
    has_poom_dan_certificate: !!d.has_poom_dan_certificate,
  };
};

export interface UpdateChatPersonalInfoInput {
  session_id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  last_name_first: boolean;
  emails: string[];
  phones: string[];
}

export const updateChatStudentPersonalInfo = async (
  input: UpdateChatPersonalInfoInput,
): Promise<{ pendingFields: string[] }> => {
  const { data, error } = await supabase.rpc('update_chat_student_personal_info' as any, {
    p_session_id: input.session_id,
    p_student_id: input.student_id,
    p_first_name: input.first_name || null,
    p_last_name: input.last_name ?? null,
    p_date_of_birth: input.date_of_birth,
    p_last_name_first: input.last_name_first,
    p_emails: input.emails,
    p_phones: input.phones,
  });
  if (error) throw error;
  const pending = ((data as any)?.pending_fields || {}) as Record<string, unknown>;
  return { pendingFields: Object.keys(pending) };
};

/** Adds (before term start) or removes (after term start) early payment discount lines while paying in /hello. Reverted if payment isn't finished. */
export const applyPrepayDiscount = async (sessionId: string, studentId: string, invoiceIds: string[]): Promise<number> => {
  const { data, error } = await supabase.rpc('hello_apply_prepay_discount' as any, {
    p_session_id: sessionId, p_student_id: studentId, p_invoice_ids: invoiceIds,
  });
  if (error) throw error;
  return Number(data) || 0;
};

export const revertPrepayDiscount = async (sessionId: string, studentId: string, invoiceIds: string[]): Promise<void> => {
  const { error } = await supabase.rpc('hello_revert_prepay_discount' as any, {
    p_session_id: sessionId, p_student_id: studentId, p_invoice_ids: invoiceIds,
  });
  if (error) throw error;
};

