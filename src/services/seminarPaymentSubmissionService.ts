/**
 * Service for the public seminar payment module.
 * Used by /seminars and the Seminars tab on /access.
 */
import { supabase } from '@/integrations/supabase/client';
import { assertValidPaymentProof, assertValidDateOfBirth, newClientRef } from '@/utils/publicPaymentValidation';

export type SeminarPackageCode = string;

export interface SeminarPackageOption {
  code: SeminarPackageCode;
  label: string;
  description?: string | null | undefined;
  amount: number;
  session_dates: string[]; // ISO yyyy-MM-dd
}

export interface SeminarEvent {
  id: string;
  name: string;
  is_active: boolean;
  display_order: number;
  packages: SeminarPackageOption[];
  indemnity_clause: string | null;
  indemnity_template_url: string | null;
  indemnity_template_name: string | null;
  require_passport: boolean;
  require_photo: boolean;
  require_grading_card: boolean;
  multi_package_discount: boolean;
  /** Minimum number of packages a participant must select. 0 = no minimum. */
  min_packages: number;
  /** Empty = available to all branches */
  branch_ids: string[];
  /** Empty = available to all belts */
  belts: string[];
}

/**
 * Multi-package discount ladder: 1 → $0, 2 → $10, 3 → $20, 4 → $30, +$10 per extra.
 * Shared by /seminars and the admin edit dialog so the two never drift.
 */
export const seminarMultiPackageDiscount = (count: number): number =>
  Math.max(0, (Math.max(0, count) - 1) * 10);

/** Combines several selected packages into the single stored submission shape. */
export const combineSeminarPackages = (
  packages: SeminarPackageOption[],
  applyDiscount: boolean,
) => {
  const gross = packages.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const discount = applyDiscount ? Math.min(gross, seminarMultiPackageDiscount(packages.length)) : 0;
  const dates = Array.from(new Set(packages.flatMap(p => p.session_dates || []))).sort();
  return {
    package_code: packages.map(p => p.code).join(','),
    package_label: packages.map(p => p.label).join(' + '),
    session_dates: dates,
    gross_amount: gross,
    discount_amount: discount,
    amount: Math.max(0, gross - discount),
  };
};

export const getPublicSeminarEvents = async (): Promise<SeminarEvent[]> => {
  const { data, error } = await supabase.rpc('get_public_seminar_events' as any);
  if (error) throw error;
  return ((data || []) as any[]).map((e) => ({
    ...e,
    branch_ids: Array.isArray(e.branch_ids) ? e.branch_ids : [],
    belts: Array.isArray(e.belts) ? e.belts : [],
    min_packages: Number(e.min_packages ?? 0) || 0,
    packages: (Array.isArray(e.packages) ? e.packages : []).map((p: any) => ({
      ...p,
      description: p?.description ?? null,
    })),
  })) as SeminarEvent[];
};

export const adminUpsertSeminarEvent = async (input: {
  id: string | null;
  name: string;
  is_active: boolean;
  display_order: number;
  packages: SeminarPackageOption[];
  indemnity_clause: string | null;
  indemnity_template_url: string | null;
  indemnity_template_name: string | null;
  require_passport: boolean;
  require_photo: boolean;
  require_grading_card: boolean;
  multi_package_discount: boolean;
  branch_ids?: string[] | undefined;
  belts?: string[] | undefined;
  /** 0 = no minimum */
  min_packages?: number | undefined;
}): Promise<string> => {
  const { data, error } = await supabase.rpc('admin_upsert_seminar_event' as any, {
    p_id: input.id,
    p_name: input.name,
    p_is_active: input.is_active,
    p_display_order: input.display_order,
    p_packages: input.packages as any,
    p_indemnity_clause: input.indemnity_clause,
    p_indemnity_template_url: input.indemnity_template_url,
    p_indemnity_template_name: input.indemnity_template_name,
    p_require_passport: input.require_passport,
    p_require_photo: input.require_photo,
    p_require_grading_card: input.require_grading_card,
    p_multi_package_discount: input.multi_package_discount,
    p_branch_ids: input.branch_ids ?? [],
    p_belts: input.belts ?? [],
    p_min_packages: input.min_packages ?? 0,
  });
  if (error) throw error;
  return data as string;
};

export const adminSetSeminarEventActive = async (id: string, active: boolean) => {
  const { error } = await supabase.rpc('admin_set_seminar_event_active' as any, {
    p_id: id,
    p_active: active,
  });
  if (error) throw error;
};

export const adminDeleteSeminarEvent = async (id: string) => {
  const { error } = await supabase.rpc('admin_delete_seminar_event' as any, { p_id: id });
  if (error) throw error;
};

export const uploadSeminarIndemnityTemplate = async (file: File): Promise<string> => {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    throw new Error('Indemnity template must be a PDF file');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Indemnity template must be 10 MB or smaller');
  }
  const safeName = file.name.replace(/[^a-z0-9._-]/gi, '_');
  const path = `public-seminars/templates/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage
    .from('payment-proofs')
    .upload(path, file, { upsert: false, contentType: 'application/pdf' });
  if (error) throw new Error(`Template upload failed: ${error.message || 'unknown error'}`);
  const { data: signed, error: signErr } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  if (signErr || !signed?.signedUrl) {
    throw new Error(`Could not generate download URL: ${signErr?.message || 'unknown error'}`);
  }
  return signed.signedUrl;
};

export interface PublicSeminarListRow {
  submission_id: string;
  branch_id: string;
  branch_name: string | null;
  student_name: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  gender: string | null;
  current_belt: string | null;
  package_code: SeminarPackageCode;
  package_label: string;
  session_dates: string[];
  amount: number;
  discount_amount: number;
  proof_url: string | null;
  status: string;
  paid_status: 'paid' | 'pending' | 'rejected';
  collected: boolean;
  collected_at: string | null;
  matched_student_id: string | null;
  matched_invoice_id: string | null;
  invoice_status?: string | null | undefined;
  invoice_number: string | null;
  reference_number: string;
  email: string | null;
  created_at: string;
  event_id: string | null;
  event_name: string | null;
  passport_url: string | null;
  photo_url: string | null;
  grading_card_urls: string[] | null;
  signature_url: string | null;
  indemnity_form_url: string | null;
}

export interface SeminarStudentMatch {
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

export interface SubmitSeminarPaymentInput {
  first_name: string;
  last_name: string;
  email: string;
  branch_id: string;
  date_of_birth: string;
  gender: string;
  current_belt: string;
  event_id: string;
  package_code: SeminarPackageCode;
  package_label: string;
  session_dates: string[];
  amount: number;
  amount_net?: number | null | undefined;
  gst_amount?: number | null | undefined;
  discount_amount?: number | undefined;
  payment_method: 'paynow' | 'bank_transfer';
  proof_file: File;
  passport_file?: File | null | undefined;
  photo_file?: File | null | undefined;
  grading_card_files?: File[] | undefined;
  indemnity_form_file?: File | null | undefined;
  signature_data_url?: string | null | undefined;
  client_ref?: string | undefined;
}

const withTimeout = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s — please check your connection and try again`)),
      ms,
    );
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });

const isNetworkError = (e: any): boolean => {
  const msg = (e?.message || String(e || '')).toLowerCase();
  if (e instanceof TypeError) return true;
  if (msg.includes('failed to fetch')) return true;
  if (msg.includes('networkerror')) return true;
  if (msg.includes('network request failed')) return true;
  if (msg.includes('load failed')) return true;
  if (msg.includes('timed out')) return true;
  const status = e?.status || e?.statusCode;
  if (typeof status === 'number' && status >= 500) return true;
  return false;
};

const retry = async <T,>(fn: () => Promise<T>, attempts = 3, backoffMs = 800): Promise<T> => {
  let lastErr: any;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (i === attempts - 1 || !isNetworkError(e)) throw e;
      await new Promise(r => setTimeout(r, backoffMs * (i + 1)));
    }
  }
  throw lastErr;
};

export const submitSeminarPayment = async (
  input: SubmitSeminarPaymentInput,
): Promise<{ id: string; reference_number: string }> => {
  assertValidPaymentProof(input.proof_file);
  assertValidDateOfBirth(input.date_of_birth);
  const clientRef = input.client_ref || newClientRef();
  const fn = (input.first_name || '').trim().toUpperCase();
  const ln = (input.last_name || '').trim().toUpperCase();
  const safeName = `${fn}_${ln}`.replace(/[^a-z0-9_]/gi, '_');
  const ts = Date.now();

  const proofExt = input.proof_file.name.split('.').pop() || 'jpg';
  const proofPath = `public-seminars/${input.branch_id}/${ts}_${safeName}_proof.${proofExt}`;
  console.info('[/seminars] uploading proof', { path: proofPath, size: input.proof_file.size, type: input.proof_file.type });
  try {
    const { error } = await retry(() => withTimeout(
      supabase.storage
        .from('payment-proofs')
        .upload(proofPath, input.proof_file, { upsert: false, contentType: input.proof_file.type }),
      20000,
      'Proof upload',
    ));
    if (error) throw error;
  } catch (e: any) {
    console.error('[/seminars] proof upload error', e);
    throw new Error(`Proof upload failed: ${e?.message || 'unknown error'}`);
  }

  let proofUrl = proofPath;
  try {
    const { data: signed, error: sErr } = await retry(() => withTimeout(
      Promise.resolve(supabase.storage.from('payment-proofs').createSignedUrl(proofPath, 60 * 60 * 24 * 365 * 5)),
      15000,
      'Proof signed URL',
    ));
    if (sErr) throw sErr;
    proofUrl = signed?.signedUrl ?? proofPath;
  } catch (e) {
    console.warn('[/seminars] signed URL fallback', e);
  }

  // Optional supporting documents
  const uploadExtra = async (file: File, suffix: string): Promise<string> => {
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `public-seminars/${input.branch_id}/${Date.now()}_${safeName}_${suffix}.${ext}`;
    const { error } = await supabase.storage
      .from('payment-proofs')
      .upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw new Error(`${suffix} upload failed: ${error.message}`);
    const { data: signed } = await supabase.storage
      .from('payment-proofs')
      .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
    return signed?.signedUrl ?? path;
  };

  const passportUrl = input.passport_file ? await uploadExtra(input.passport_file, 'passport') : null;
  const photoUrl = input.photo_file ? await uploadExtra(input.photo_file, 'photo') : null;
  const indemnityUrl = input.indemnity_form_file ? await uploadExtra(input.indemnity_form_file, 'indemnity') : null;
  const gradingCardUrls: string[] = [];
  for (const [i, f] of (input.grading_card_files || []).entries()) {
    gradingCardUrls.push(await uploadExtra(f, `grading_card_${i + 1}`));
  }

  let signatureUrl: string | null = null;
  if (input.signature_data_url) {
    try {
      const blob = await (await fetch(input.signature_data_url)).blob();
      signatureUrl = await uploadExtra(
        new File([blob], 'signature.png', { type: 'image/png' }),
        'signature',
      );
    } catch (e) {
      console.warn('[/seminars] signature upload failed', e);
    }
  }

  const row = {
    first_name: fn,
    last_name: ln,
    email: input.email.trim().toLowerCase() || null,
    branch_id: input.branch_id,
    date_of_birth: input.date_of_birth,
    gender: input.gender || null,
    current_belt: input.current_belt || null,
    event_id: input.event_id || null,
    package_code: input.package_code,
    package_label: input.package_label,
    session_dates: input.session_dates,
    amount: input.amount,
    amount_net: input.amount_net ?? null,
    gst_amount: input.gst_amount ?? null,
    discount_amount: input.discount_amount ?? 0,
    payment_method: input.payment_method,
    proof_url: proofUrl,
    passport_url: passportUrl,
    photo_url: photoUrl,
    grading_card_urls: gradingCardUrls,
    signature_url: signatureUrl,
    indemnity_form_url: indemnityUrl,
    client_ref: clientRef,
  };

  let data: any;
  try {
    const res = await retry(() => withTimeout(
      Promise.resolve(supabase.rpc('submit_seminar_payment' as any, { _row: row as any })),
      15000,
      'Submission',
    ));
    if ((res as any).error) throw (res as any).error;
    data = (res as any).data;
  } catch (e: any) {
    console.error('[/seminars] RPC error', e);
    throw new Error(`Submission failed: ${e?.message || 'unknown error'}`);
  }
  const inserted = Array.isArray(data) ? data[0] : data;
  if (!inserted) throw new Error('Submission failed: no record returned');

  const recipient = (input.email || '').trim().toLowerCase();
  if (recipient) {
    void supabase.functions.invoke('send-transactional-email', {
      body: {
        templateName: 'seminar-confirmation',
        recipientEmail: recipient,
        idempotencyKey: `seminar-confirm-${inserted.id}`,
        templateData: {
          firstName: fn,
          fullName: `${fn} ${ln}`.trim(),
          packageLabel: input.package_label,
          sessionDates: input.session_dates,
          amount: input.amount,
          referenceNumber: inserted.reference_number,
        },
      },
    });
  }

  return inserted as { id: string; reference_number: string };
};


export const getPublicSeminarList = async (
  branchId?: string | null,
  status?: 'paid' | 'pending' | 'rejected' | null,
  eventId?: string | null,
): Promise<PublicSeminarListRow[]> => {
  const { data, error } = await supabase.rpc('get_public_seminar_list' as any, {
    p_branch_id: branchId ?? null,
    p_status: status ?? null,
    p_event_id: eventId ?? null,
  });
  if (error) throw error;
  return (data || []) as PublicSeminarListRow[];
};

export const findSeminarSubmissionStudentMatches = async (
  submissionId: string,
): Promise<SeminarStudentMatch[]> => {
  const { data, error } = await supabase.rpc(
    'find_seminar_submission_student_matches' as any,
    { p_id: submissionId },
  );
  if (error) throw error;
  return (data || []) as SeminarStudentMatch[];
};

export const matchSeminarSubmission = async (submissionId: string, studentId: string) => {
  const { error } = await supabase.rpc('admin_match_seminar_submission' as any, {
    p_id: submissionId,
    p_student_id: studentId,
  });
  if (error) throw error;
};

export const importSeminarSubmissionStudent = async (
  submissionId: string,
  createdBy: string,
): Promise<string> => {
  const { data, error } = await supabase.rpc('admin_import_seminar_submission_student' as any, {
    p_id: submissionId,
    p_created_by: createdBy,
  });
  if (error) throw error;
  return data as string;
};

export const createSeminarInvoice = async (
  submissionId: string,
  verifiedBy: string,
): Promise<string> => {
  const { data, error } = await supabase.rpc('admin_create_seminar_invoice' as any, {
    p_id: submissionId,
    p_verified_by: verifiedBy,
  });
  if (error) throw error;
  return data as string;
};

export const verifySeminarSubmission = async (submissionId: string, verifiedBy: string): Promise<void> => {
  const { error } = await supabase.rpc('admin_verify_seminar_submission' as any, {
    p_id: submissionId,
    p_verified_by: verifiedBy,
  });
  if (error) throw error;
};

export const rejectSeminarSubmission = async (
  submissionId: string,
  reason: string,
  reviewedBy: string,
) => {
  const { error } = await supabase.rpc('admin_reject_seminar_submission' as any, {
    p_id: submissionId,
    p_reason: reason,
    p_reviewed_by: reviewedBy,
  });
  if (error) throw error;
};

export const markSeminarCollected = async (submissionId: string, collected: boolean, by: string) => {
  const { error } = await supabase.rpc('admin_mark_seminar_collected' as any, {
    p_id: submissionId,
    p_collected: collected,
    p_by: by,
  });
  if (error) throw error;
};

export const adminDeleteSeminarSubmission = async (id: string) => {
  const { error } = await supabase.rpc('admin_delete_seminar_submission' as any, { p_id: id });
  if (error) throw error;
};

export const getSeminarSubmissionDeleteContext = async (id: string) => {
  const { data, error } = await supabase.rpc('admin_seminar_submission_delete_context' as any, { p_id: id });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    student_name: (row?.student_name ?? null) as string | null,
    invoice_number: (row?.invoice_number ?? null) as string | null,
    package_label: (row?.package_label ?? null) as string | null,
  };
};

export interface PendingSeminarSubmission {
  id: string;
  reference_number: string;
  first_name: string;
  last_name: string;
  student_name: string;
  email: string | null;
  branch_id: string;
  branch_name?: string | null | undefined;
  date_of_birth: string | null;
  gender: string | null;
  current_belt: string | null;
  package_code: SeminarPackageCode;
  package_label: string;
  session_dates: string[];
  amount: number | null;
  payment_method: string;
  proof_url: string | null;
  status: string;
  collected: boolean;
  matched_student_id: string | null;
  matched_invoice_id: string | null;
  notes: string | null;
  created_at: string;
}

export const getPendingSeminarSubmissions = async (
  branchId?: string,
): Promise<PendingSeminarSubmission[]> => {
  let q = supabase
    .from('seminar_payment_submissions' as any)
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
  const branchesRes = branchIds.length
    ? await supabase.from('branches').select('id, name').in('id', branchIds)
    : { data: [] as any[] };
  const branchMap = new Map<string, any>((branchesRes.data || []).map((b: any) => [b.id, b]));

  return rows.map((r: any) => ({
    ...r,
    student_name: `${(r.first_name || '').trim()} ${(r.last_name || '').trim()}`.trim(),
    branch_name: branchMap.get(r.branch_id)?.name ?? null,
  }));
};

export const getPendingSeminarSubmissionsCount = async (
  branchId?: string,
): Promise<number> => {
  let q = supabase
    .from('seminar_payment_submissions' as any)
    .select('*', { count: 'exact', head: true })
    .in('status', ['pending_verification', 'verified'])
    .is('matched_invoice_id', null);
  if (branchId) q = q.eq('branch_id', branchId);
  const { count, error } = await q;
  if (error) return 0;
  return count || 0;
};

export const updateSeminarSubmissionDetails = async (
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
    .from('seminar_payment_submissions' as any)
    .update(clean)
    .eq('id', id);
  if (error) throw error;
};

/**
 * Fetch the full seminar submission row for the admin edit dialog.
 */
export const getSeminarSubmissionForEdit = async (id: string): Promise<any> => {
  const { data, error } = await supabase
    .from('seminar_payment_submissions' as any)
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
};

/**
 * Patch arbitrary editable fields on a seminar submission row.
 */
export const adminPatchSeminarSubmission = async (
  id: string,
  patch: Record<string, any>,
): Promise<void> => {
  const clean: any = { ...patch };
  if (typeof clean.first_name === 'string') clean.first_name = clean.first_name.trim().toUpperCase();
  if (typeof clean.last_name === 'string') clean.last_name = clean.last_name.trim().toUpperCase();
  if (typeof clean.email === 'string') clean.email = clean.email.trim().toLowerCase() || null;
  if (clean.current_belt === '') clean.current_belt = null;
  if (clean.gender === '') clean.gender = null;
  const { error } = await supabase
    .from('seminar_payment_submissions' as any)
    .update(clean)
    .eq('id', id);
  if (error) throw error;
};

/**
 * Replace the proof file on a seminar submission row.
 */
export const adminReplaceSeminarSubmissionProof = async (
  id: string,
  file: File,
  branchId: string,
): Promise<string> => {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `public-seminars/${branchId}/edit_${Date.now()}_proof.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('payment-proofs')
    .upload(path, file, { upsert: false, contentType: file.type });
  if (upErr) throw new Error(`Proof upload failed: ${upErr.message}`);
  const { data: signed } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  const url = signed?.signedUrl ?? path;
  const { error: updErr } = await supabase
    .from('seminar_payment_submissions' as any)
    .update({ proof_url: url })
    .eq('id', id);
  if (updErr) throw updErr;
  return url;
};

