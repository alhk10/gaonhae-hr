/**
 * Service for the public grading payment module.
 * Used by the public /pay and /access pages (no auth required).
 */
import { accessPassword } from '@/utils/accessBranchScope';
import { supabase } from '@/integrations/supabase/client';
import { assertValidPaymentProof, assertValidDateOfBirth, newClientRef } from '@/utils/publicPaymentValidation';

export interface PublicBranch {
  id: string;
  name: string;
  country: string | null;
}

export interface PublicPaymentOptions {
  branch_country: string | null;
  paynow_qr_url: string | null;
  bank_transfer_info: string | null;
  product_id: string | null;
  product_name: string | null;
  product_price: number | null;
  slot_id: string | null;
  slot_date: string | null;
  slot_start: string | null;
  slot_end: string | null;
  slot_location: string | null;
}

export interface PublicGradingListRow {
  /** 'invoice' / 'hello' = a paid grading invoice line not joined to a grading entry (extra step, duplicate or no slot). */
  source: 'registration' | 'submission' | 'hello' | 'invoice';
  /** Invoice number of an earlier live charge for the same student and belt step, if any. */
  duplicate_of?: string | null | undefined;
  /** The invoice has a payment still awaiting verification. */
  payment_pending?: boolean | null | undefined;
  balance_due?: number | null | undefined;
  scorecard?: { label: string; value: string }[] | null | undefined;
  submission_id: string | null;
  registration_id: string | null;
  slot_id: string | null;
  branch_id: string | null;
  branch_name: string | null;
  branch_country: string | null;
  grading_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  slot_title: string | null;
  student_name: string;
  current_belt: string | null;
  target_belt: string | null;
  paid_status: string;
  amount: number | null;
  proof_url: string | null;
  result: string | null;
  remark: string | null;
  student_id: string | null;
  certificate_name: string | null;
  first_name: string | null;
  last_name: string | null;
  student_current_belt: string | null;
  invoice_id: string | null;
  invoice_status: string | null;
  invoice_number?: string | null | undefined;
}

export const adminUpdateGradingResult = async (
  registrationId: string,
  result: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_result', {
    p_registration_id: registrationId,
    p_result: result!,
  });
  if (error) throw error;

  // Belt promotion: pass → up one belt, double → up two belts.
  // confirmed/fail/null → no change. The belt is only ever moved UP,
  // computed from the belt recorded on the registration, so re-saving
  // a result never demotes or double-promotes a student.
  if (result !== 'pass' && result !== 'double') return;
  try {
    const { data: reg, error: regErr } = await supabase
      .from('grading_registrations')
      .select('student_id, current_belt, branch_id')
      .eq('id', registrationId)
      .maybeSingle();
    if (regErr || !reg?.student_id) return;

    const { data: student, error: stuErr } = await supabase
      .from('students')
      .select('current_belt, branch_id')
      .eq('id', reg.student_id)
      .maybeSingle();
    if (stuErr || !student) return;

    const { getNextBeltLevel, getDoubleBeltLevel, compareBeltLevels } = await import('@/constants/beltLevels');

    // Country comes from the student's branch (belt ladders differ SG/AU).
    let country: string | null = null;
    const branchId = student.branch_id || reg.branch_id;
    if (branchId) {
      const { data: branch } = await supabase
        .from('branches')
        .select('country')
        .eq('id', branchId)
        .maybeSingle();
      country = branch?.country ?? null;
    }

    const baseBelt = reg.current_belt || student.current_belt;
    if (!baseBelt) return;
    const targetBelt = result === 'double'
      ? getDoubleBeltLevel(baseBelt, country)
      : getNextBeltLevel(baseBelt, country);
    if (!targetBelt) return;

    const liveBelt = student.current_belt || null;
    // Only promote: skip when the student is already on the target or higher.
    if (liveBelt && compareBeltLevels(liveBelt, targetBelt, country) >= 0) return;

    const { error: updErr } = await supabase
      .from('students')
      .update({ current_belt: targetBelt })
      .eq('id', reg.student_id);
    if (updErr) throw updErr;

    await supabase.from('student_change_logs').insert({
      student_id: reg.student_id,
      action: 'update',
      field_name: 'current_belt',
      old_value: liveBelt,
      new_value: targetBelt,
      changed_by: null,
      changed_by_email: 'system:grading_result_promotion',
    });
  } catch (promoteErr) {
    // Result is already saved — never fail the result update because of promotion.
    console.error('Belt promotion after grading result failed:', promoteErr);
  }
};

export const adminUpdateGradingRegistrationSlot = async (
  registrationId: string,
  slotId: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_registration_slot' as any, {
    p_registration_id: registrationId,
    p_slot_id: slotId,
  });
  if (error) throw error;
};

/**
 * Saves the branch on the registration and moves it to a slot at that branch on
 * the same grading date when one exists. Resolves to true when the slot moved,
 * false when the branch was saved but no matching slot was found.
 */
export const adminUpdateGradingRegistrationBranch = async (
  registrationId: string,
  branchId: string | null,
): Promise<boolean> => {
  const { data, error } = await supabase.rpc('admin_update_grading_registration_branch' as any, {
    p_registration_id: registrationId,
    p_branch_id: branchId,
  });
  if (error) throw error;
  return data === true;
};

/** Moves a grading registration (and its invoice) onto a different student. */
export const adminUpdateGradingRegistrationStudent = async (
  registrationId: string,
  studentId: string,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_registration_student' as any, {
    p_registration_id: registrationId,
    p_student_id: studentId,
  });
  if (error) throw error;
};

export const adminUpdateGradingRegistrationDisplayName = async (
  registrationId: string,
  displayName: string,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_registration_display_name' as any, {
    p_registration_id: registrationId,
    p_display_name: displayName,
  });
  if (error) throw error;
};

export const adminUpdateStudentCertificateName = async (
  studentId: string,
  certificateName: string,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_student_certificate_name' as any, {
    p_student_id: studentId,
    p_certificate_name: certificateName,
  });
  if (error) throw error;
};


export interface PendingGradingSubmission {
  id: string;
  reference_number: string;
  first_name: string;
  last_name: string;
  student_name: string;
  email: string | null;
  branch_id: string;
  date_of_birth: string | null;
  current_belt: string | null;
  resolved_product_id: string | null;
  resolved_grading_slot_id: string | null;
  amount: number | null;
  payment_method: string;
  proof_url: string | null;
  status: string;
  matched_student_id: string | null;
  matched_invoice_id: string | null;
  notes: string | null;
  created_at: string;
  branch_name?: string | null | undefined;
  product_name?: string | null | undefined;
  slot_label?: string | null | undefined;
}

export interface SubmissionStudentMatch {
  student_id: string;
  student_number: string | null;
  full_name: string;
  email: string | null;
  date_of_birth: string | null;
  branch_id: string | null;
  current_belt: string | null;
  score: number;
  reason: string | null;
}

export const getPendingGradingSubmissions = async (branchId?: string): Promise<PendingGradingSubmission[]> => {
  let q = supabase
    .from('grading_payment_submissions')
    .select('*')
    .in('status', ['pending_verification', 'verified'])
    .is('matched_invoice_id', null)
    .order('created_at', { ascending: false });
  if (branchId) q = q.eq('branch_id', branchId);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data || []) as any[];
  if (rows.length === 0) return [];

  const branchIds = Array.from(new Set(rows.map(r => r.branch_id).filter(Boolean)));
  const productIds = Array.from(new Set(rows.map(r => r.resolved_product_id).filter(Boolean)));
  const slotIds = Array.from(new Set(rows.map(r => r.resolved_grading_slot_id).filter(Boolean)));

  const [branchesRes, productsRes, slotsRes] = await Promise.all([
    branchIds.length
      ? supabase.from('branches').select('id, name').in('id', branchIds)
      : Promise.resolve({ data: [] as any[] }),
    productIds.length
      ? supabase.from('products').select('id, name').in('id', productIds)
      : Promise.resolve({ data: [] as any[] }),
    slotIds.length
      ? supabase.from('grading_slots').select('id, grading_date, start_time, end_time, title, location').in('id', slotIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const branchMap = new Map<string, any>((branchesRes.data || []).map((b: any) => [b.id, b]));
  const productMap = new Map<string, any>((productsRes.data || []).map((p: any) => [p.id, p]));
  const slotMap = new Map<string, any>((slotsRes.data || []).map((s: any) => [s.id, s]));

  return rows.map((r: any) => {
    const slot = r.resolved_grading_slot_id ? slotMap.get(r.resolved_grading_slot_id) : null;
    const composed = `${(r.first_name || '').trim()} ${(r.last_name || '').trim()}`.trim();
    return {
      ...r,
      first_name: r.first_name,
      last_name: r.last_name,
      student_name: composed,
      branch_name: branchMap.get(r.branch_id)?.name ?? null,
      product_name: r.resolved_product_id ? (productMap.get(r.resolved_product_id)?.name ?? null) : null,
      slot_label: slot
        ? `${slot.grading_date}${slot.start_time ? ' ' + String(slot.start_time).slice(0, 5) : ''}${slot.title ? ' — ' + slot.title : ''}`
        : null,
    };
  });
};

export const getPendingGradingSubmissionsCount = async (branchId?: string): Promise<number> => {
  let q = supabase
    .from('grading_payment_submissions')
    .select('*', { count: 'exact', head: true })
    .in('status', ['pending_verification', 'verified'])
    .is('matched_invoice_id', null);
  if (branchId) q = q.eq('branch_id', branchId);
  const { count, error } = await q;
  if (error) return 0;
  return count || 0;
};

export const verifyGradingSubmission = async (submissionId: string, verifiedBy: string): Promise<void> => {
  const { error } = await supabase.rpc('admin_verify_grading_submission' as any, { p_id: submissionId, p_verified_by: verifiedBy });
  if (error) throw error;
};

/** Turn a duplicate pending grading payment into student credit (marks it rejected). */
export const convertDuplicateGradingToCredit = async (submissionId: string, actor: string): Promise<number> => {
  const { data, error } = await supabase.rpc('admin_convert_duplicate_grading_to_credit' as any, { p_id: submissionId, p_actor: actor });
  if (error) throw error;
  return Number(data ?? 0);
};

/** Submission dates / references for pending grading payments (Summary list). */
export const getPendingGradingSubmissionMeta = async (): Promise<Array<{ id: string; created_at: string; reference_number: string | null }>> => {
  const { data, error } = await supabase.rpc('get_pending_grading_submission_meta' as any);
  if (error) throw error;
  return (data || []) as any[];
};

export const findStudentMatches = async (submissionId: string): Promise<SubmissionStudentMatch[]> => {
  const { data, error } = await supabase.rpc('find_grading_submission_student_matches' as any, { p_id: submissionId });
  if (error) throw error;
  return (data || []) as SubmissionStudentMatch[];
};

export const matchGradingSubmission = async (submissionId: string, studentId: string): Promise<void> => {
  const { error } = await supabase.rpc('admin_match_grading_submission' as any, { p_id: submissionId, p_student_id: studentId });
  if (error) throw error;
};

export const importGradingSubmission = async (submissionId: string, verifiedBy: string): Promise<string> => {
  const { data, error } = await supabase.rpc('admin_import_grading_submission' as any, { p_id: submissionId, p_verified_by: verifiedBy });
  if (error) throw error;
  return data as string;
};

export const rejectGradingSubmission = async (submissionId: string, reason: string, reviewedBy: string): Promise<void> => {
  const { error } = await supabase.rpc('admin_reject_grading_submission' as any, { p_id: submissionId, p_reason: reason, p_reviewed_by: reviewedBy });
  if (error) throw error;
};

export const adminUpdateGradingSubmissionSlot = async (id: string, slotId: string) => {
  const { error } = await supabase.rpc('admin_update_grading_submission_slot' as any, {
    p_id: id,
    p_slot_id: slotId,
  });
  if (error) throw error;
};

export const adminUpdateGradingSubmissionBranch = async (id: string, branchId: string | null) => {
  const { error } = await supabase.rpc('admin_update_grading_submission_branch' as any, {
    p_submission_id: id,
    p_branch_id: branchId,
  });
  if (error) throw error;
};

export const adminUpdateGradingSubmissionDisplayName = async (id: string, displayName: string) => {
  const { error } = await supabase.rpc('admin_update_grading_submission_display_name' as any, {
    p_submission_id: id,
    p_display_name: displayName,
  });
  if (error) throw error;
};

export const adminUpdateGradingSubmissionResult = async (id: string, result: string | null) => {
  const { error } = await supabase.rpc('admin_update_grading_submission_result' as any, {
    p_submission_id: id,
    p_result: result,
  });
  if (error) throw error;
};

export const adminUpdateGradingRemark = async (
  registrationId: string,
  remark: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_remark' as any, {
    p_registration_id: registrationId,
    p_remark: remark,
  });
  if (error) throw error;
};

export const adminUpdateGradingSubmissionRemark = async (
  id: string,
  remark: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_update_grading_submission_remark' as any, {
    p_submission_id: id,
    p_remark: remark,
  });
  if (error) throw error;
};

export interface GradingMedicalMove {
  registration_id: string | null;
  submission_id: string | null;
  /** No later suitable slot exists yet; the entry moves by itself once one is created. */
  awaiting: boolean;
  from_date: string | null;
  to_date: string | null;
}

/** Medical Certificate entries that were moved to the next grading slot or are waiting for one. */
export const getGradingMedicalMoves = async (): Promise<GradingMedicalMove[]> => {
  const { data, error } = await supabase.rpc('get_grading_medical_moves' as any);
  if (error) throw error;
  return (data || []) as GradingMedicalMove[];
};

export const adminDeleteGradingSubmission = async (id: string) => {
  const { error } = await supabase.rpc('admin_delete_grading_submission' as any, { p_id: id });
  if (error) throw error;
};

export const adminDeleteGradingRegistration = async (id: string) => {
  const { error } = await supabase.rpc('admin_delete_grading_registration' as any, { p_id: id });
  if (error) throw error;
};

export interface DeleteRowContext {
  student_matched: boolean;
  student_name: string | null;
  invoice_number: string | null;
}

export const getGradingRowDeleteContext = async (
  source: 'registration' | 'submission',
  id: string,
): Promise<DeleteRowContext> => {
  const { data, error } = await supabase.rpc('admin_grading_row_delete_context' as any, {
    p_source: source,
    p_id: id,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    student_matched: !!row?.student_matched,
    student_name: row?.student_name ?? null,
    invoice_number: row?.invoice_number ?? null,
  };
};

/** Allow superadmin to edit captured submission contact details before matching. */
export const updateGradingSubmissionDetails = async (
  id: string,
  patch: {
    first_name?: string | undefined;
    last_name?: string | undefined;
    email?: string | null | undefined;
    date_of_birth?: string | null | undefined;
    current_belt?: string | null | undefined;
    branch_id?: string | undefined;
  },
): Promise<void> => {
  const clean: any = { ...patch };
  if (typeof clean.first_name === 'string') clean.first_name = clean.first_name.trim().toUpperCase();
  if (typeof clean.last_name === 'string') clean.last_name = clean.last_name.trim().toUpperCase();
  if (typeof clean.email === 'string') clean.email = clean.email.trim().toLowerCase() || null;
  if (clean.current_belt === '') clean.current_belt = null;
  const { error } = await supabase
    .from('grading_payment_submissions')
    .update(clean)
    .eq('id', id);
  if (error) throw error;
};

export interface PublicGradingProduct {
  current_belt: string;
  product_id: string;
  product_name: string;
  base_price: number;
  branch_price: number;
}

export interface SubmitGradingPaymentItem {
  product_id: string;
  /** Total collected for this item, including GST. */
  amount: number | null;
  /** Fee before GST. */
  amount_net?: number | null | undefined;
  /** GST charged on top of the fee. */
  gst_amount?: number | null | undefined;
  current_belt: string;
}

export interface SubmitGradingPaymentInput {
  first_name: string;
  last_name: string;
  email: string;
  branch_id: string;
  date_of_birth: string; // ISO yyyy-MM-dd
  current_belt: string;
  items: SubmitGradingPaymentItem[];
  resolved_grading_slot_id: string | null;
  payment_method: 'paynow' | 'bank_transfer';
  proof_file: File;
  /** Stable id per form attempt — retries with the same ref return the original rows. */
  client_ref?: string | undefined;
}

export interface PublicGradingSlot {
  id: string;
  branch_id: string;
  branch_name: string;
  branch_address: string | null;
  grading_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  title: string | null;
  stage_product_id?: string | null | undefined;
  stage_product_name?: string | null | undefined;
  stage_product_branch_price?: number | null | undefined;
}

export const getPublicGradingSlots = async (
  branchId: string,
  productIds: string[],
  dob?: string | null,
  currentBelt?: string | null,
): Promise<PublicGradingSlot[]> => {
  if (!branchId) return [];
  const { data, error } = await supabase.rpc('get_public_grading_slots', {
    p_branch_id: branchId,
    p_product_ids: productIds.length > 0 ? productIds : null,
    p_dob: dob ?? null,
    p_current_belt: currentBelt ?? null,
  } as any);
  if (error) throw error;
  return (data || []) as PublicGradingSlot[];
};

export interface PublicGradingSlotByDate {
  id: string;
  branch_id: string;
  branch_name: string;
  grading_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string | null;
  is_hidden?: boolean | undefined;
  slot_kind?: string | undefined;
}

/** Label for staff slot pickers; hidden slots are marked so they are not picked by mistake. */
export const staffSlotLabel = (s: PublicGradingSlotByDate, fallback: string): string => {
  if (!s.is_hidden) return s.title || fallback;
  const time = s.start_time ? ` · ${s.start_time.slice(0, 5)}` : '';
  return `${s.title || 'Hidden slot'}${time} · ${s.branch_name} (hidden)`;
};

export const getPublicGradingSlotsByDate = async (
  date: string,
): Promise<PublicGradingSlotByDate[]> => {
  if (!date) return [];
  const { data, error } = await supabase.rpc('get_staff_grading_slots_by_date' as any, {
    p_date: date,
  });
  if (error) throw error;
  return (data || []) as PublicGradingSlotByDate[];
};

// 'Centralised Grading' is a grading venue, not a real school branch — keep it
// out of student-facing branch pickers. Use getPublicGradingVenues where it
// should be selectable (grading event settings).
export const getPublicBranches = async (): Promise<PublicBranch[]> => {
  const { data, error } = await supabase.rpc('get_public_branches');
  if (error) throw error;
  return ((data || []) as PublicBranch[]).filter(b => b.name !== 'Centralised Grading');
};

/** Branches plus pseudo-venues such as 'Centralised Grading' — for grading event/slot pickers. */
export const getPublicGradingVenues = async (): Promise<PublicBranch[]> => {
  const { data, error } = await supabase.rpc('get_public_branches');
  if (error) throw error;
  return (data || []) as PublicBranch[];
};

export interface StudentCountByMonth {
  branch_name: string;
  month: number;
  student_count: number;
}

export const getPublicStudentCountsByMonth = async (
  year: number,
): Promise<StudentCountByMonth[]> => {
  const { data, error } = await (supabase as any).rpc('get_public_student_counts_by_month', {
    p_year: year,
  });
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    branch_name: r.branch_name || '—',
    month: Number(r.month),
    student_count: Number(r.student_count || 0),
  }));
};

export const getPublicPaymentOptions = async (
  branchId: string,
  currentBelt: string,
): Promise<PublicPaymentOptions | null> => {
  const { data, error } = await supabase.rpc('get_public_payment_options', {
    p_branch_id: branchId,
    p_current_belt: currentBelt,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as PublicPaymentOptions) ?? null;
};

export const getPublicGradingList = async (params: {
  branch_id?: string | null | undefined;
  from?: string | null | undefined;
  to?: string | null | undefined;
} = {}): Promise<PublicGradingListRow[]> => {
  const { data, error } = await supabase.rpc('get_public_grading_list', {
    p_branch_id: (params.branch_id ?? null)!,
    p_from: (params.from ?? null)!,
    p_to: (params.to ?? null)!,
  });
  if (error) throw error;
  return (data || []) as PublicGradingListRow[];
};

export interface PublicGradingDate {
  grading_date: string;
  entries: number;
}

/** All grading dates on record (past + future), newest first. */
export const getPublicGradingDates = async (): Promise<PublicGradingDate[]> => {
  const { data, error } = await supabase.rpc('get_public_grading_dates' as any);
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    grading_date: r.grading_date,
    entries: Number(r.entries ?? 0),
  }));
};

export const getPublicGradingProducts = async (
  branchId: string,
  currentBelts: string[],
  targetBelts?: (string | null)[],
): Promise<PublicGradingProduct[]> => {
  if (!branchId || currentBelts.length === 0) return [];
  const params: Record<string, unknown> = {
    p_branch_id: branchId,
    p_current_belts: currentBelts,
  };
  if (targetBelts && targetBelts.length === currentBelts.length) {
    params["p_target_belts"] = targetBelts;
  }
  const { data, error } = await supabase.rpc('get_public_grading_products', params as any);
  if (error) throw error;
  return (data || []) as PublicGradingProduct[];
};

export const submitGradingPayment = async (
  input: SubmitGradingPaymentInput,
): Promise<{ reference_numbers: string[]; ids: string[] }> => {
  if (!input.items.length) throw new Error('No items selected');
  assertValidPaymentProof(input.proof_file);
  assertValidDateOfBirth(input.date_of_birth);

  // Upload proof first
  const ext = input.proof_file.name.split('.').pop() || 'jpg';
  const ts = Date.now();
  const fn = (input.first_name || '').trim().toUpperCase();
  const ln = (input.last_name || '').trim().toUpperCase();
  const safeName = `${fn}_${ln}`.replace(/[^a-z0-9_]/gi, '_');
  const path = `public-grading/${input.branch_id}/${ts}_${safeName}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('payment-proofs')
    .upload(path, input.proof_file, { upsert: false, contentType: input.proof_file.type });
  if (uploadError) throw uploadError;

  const { data: signed } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);

  const proofUrl = signed?.signedUrl ?? path;

  const clientRef = input.client_ref || newClientRef();
  const rows = input.items.map((item, idx) => ({
    first_name: fn,
    last_name: ln,
    email: input.email.trim().toLowerCase() || null,
    branch_id: input.branch_id,
    date_of_birth: input.date_of_birth,
    current_belt: item.current_belt || input.current_belt || null,
    resolved_product_id: item.product_id,
    resolved_grading_slot_id: input.resolved_grading_slot_id,
    amount: item.amount,
    amount_net: item.amount_net ?? null,
    gst_amount: item.gst_amount ?? null,
    payment_method: input.payment_method,
    proof_url: proofUrl,
    status: 'pending_verification' as const,
    // One client_ref per line item so a multi-item retry stays idempotent.
    client_ref: `${clientRef}:${idx}`,
  }));

  const { data, error } = await supabase.rpc('submit_grading_payments', {
    _rows: rows as any,
  });

  if (error) throw error;
  const inserted = (data || []) as { id: string; reference_number: string }[];
  return {
    reference_numbers: inserted.map(r => r.reference_number),
    ids: inserted.map(r => r.id),
  };
};

/**
 * Replace the proof file on a grading payment submission row.
 */
export const adminReplaceGradingSubmissionProof = async (
  id: string,
  file: File,
  branchId: string,
): Promise<string> => {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `public-grading/${branchId}/edit_${Date.now()}_proof.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('payment-proofs')
    .upload(path, file, { upsert: false, contentType: file.type });
  if (upErr) throw new Error(`Proof upload failed: ${upErr.message}`);
  const { data: signed } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  const url = signed?.signedUrl ?? path;
  const { error: updErr } = await supabase
    .from('grading_payment_submissions')
    .update({ proof_url: url })
    .eq('id', id);
  if (updErr) throw updErr;
  return url;
};

/* ---------------------------------------------------------------------------
 * Grading events (grading_slots) admin management from /access
 * ------------------------------------------------------------------------- */

export interface AdminGradingSlot {
  id: string;
  branch_id: string | null;
  branch_name: string | null;
  grading_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string | null;
  location: string | null;
  belt_levels: string[] | null;
  grading_product_ids: string[] | null;
  min_age: number | null;
  max_age: number | null;
  available_branch_ids: string[] | null;
  registration_count: number;
  is_hidden?: boolean | undefined;
  slot_kind?: string | undefined;
  grading_year?: number | null | undefined;
  grading_term?: number | null | undefined;
}

export const adminSetGradingSlotMeta = async (
  id: string,
  meta: { is_hidden: boolean; slot_kind: string; grading_year: number | null; grading_term: number | null },
): Promise<void> => {
  const { error } = await (supabase as any).rpc('admin_set_grading_slot_meta', {
    p_id: id,
    p_is_hidden: meta.is_hidden,
    p_slot_kind: meta.slot_kind,
    p_year: meta.grading_year,
    p_term: meta.grading_term,
    p_password: accessPassword(),
  });
  if (error) throw error;
};

export const adminListGradingSlots = async (): Promise<AdminGradingSlot[]> => {
  const { data, error } = await (supabase as any).rpc('admin_list_grading_slots');
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    ...r,
    registration_count: Number(r.registration_count ?? 0),
  })) as AdminGradingSlot[];
};

export interface AdminGradingProduct {
  id: string;
  name: string;
}

export const adminListGradingProducts = async (): Promise<AdminGradingProduct[]> => {
  const { data, error } = await (supabase as any).rpc('admin_list_grading_products');
  if (error) throw error;
  return (data || []) as AdminGradingProduct[];
};

export interface AdminUpsertGradingSlotInput {
  id?: string | null | undefined;
  branch_id: string;
  grading_date: string;
  start_time?: string | null | undefined;
  end_time?: string | null | undefined;
  title?: string | null | undefined;
  location?: string | null | undefined;
  belt_levels?: string[] | null | undefined;
  grading_product_ids?: string[] | null | undefined;
  min_age?: number | null | undefined;
  max_age?: number | null | undefined;
  available_branch_ids?: string[] | null | undefined;
}

export const adminUpsertGradingSlot = async (
  input: AdminUpsertGradingSlotInput,
): Promise<string> => {
  const { data, error } = await (supabase as any).rpc('admin_upsert_grading_slot', {
    p_id: input.id ?? null,
    p_branch_id: input.branch_id,
    p_grading_date: input.grading_date,
    p_start_time: input.start_time || null,
    p_end_time: input.end_time || null,
    p_title: input.title || null,
    p_location: input.location || null,
    p_belt_levels: input.belt_levels?.length ? input.belt_levels : null,
    p_grading_product_ids: input.grading_product_ids?.length ? input.grading_product_ids : null,
    p_min_age: input.min_age ?? null,
    p_max_age: input.max_age ?? null,
    p_available_branch_ids: input.available_branch_ids?.length ? input.available_branch_ids : null,
    p_password: accessPassword(),
  });
  if (error) throw error;
  return data as string;
};

export const adminDeleteGradingSlot = async (id: string): Promise<void> => {
  const { error } = await (supabase as any).rpc('admin_delete_grading_slot', { p_id: id, p_password: accessPassword() });
  if (error) throw error;
};


export interface GradingStudentSearchResult {
  id: string;
  student_number: string | null;
  full_name: string;
  email: string | null;
  date_of_birth: string | null;
  branch_id: string | null;
  current_belt: string | null;
}

/** Staff-only student lookup used by the grading list edit dialog. */
export const adminSearchStudentsForGrading = async (query: string): Promise<GradingStudentSearchResult[]> => {
  if (query.trim().length < 2) return [];
  const { data, error } = await supabase.rpc('admin_search_students_for_grading' as any, { p_query: query.trim() });
  if (error) throw error;
  return (data || []) as unknown as GradingStudentSearchResult[];
};

/** Creates (or reuses) a student from the grading list edit dialog. */
export const adminCreateStudentForGrading = async (input: {
  first_name: string;
  last_name: string;
  branch_id: string;
  date_of_birth?: string | null | undefined;
  email?: string | null | undefined;
  current_belt?: string | null | undefined;
}): Promise<string> => {
  const { data, error } = await supabase.rpc('admin_create_student_for_grading' as any, {
    p_first_name: input.first_name,
    p_last_name: input.last_name,
    p_branch_id: input.branch_id,
    p_date_of_birth: input.date_of_birth || null,
    p_email: input.email || null,
    p_current_belt: input.current_belt || null,
  });
  if (error) throw error;
  return data as unknown as string;
};
