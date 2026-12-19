/**
 * Public student directory service for the /access Students tab.
 * Backed by SECURITY DEFINER RPCs (students/invoices are RLS-protected).
 */
import { supabase } from '@/integrations/supabase/client';

export interface PublicStudentDirectoryRow {
  id: string;
  student_number: string | null;
  name: string;
  first_name: string | null;
  last_name: string | null;
  display_name?: string | null | undefined;
  certificate_name?: string | null | undefined;
  current_belt: string | null;
  branch_id: string | null;
  branch_name: string | null;
  status: string;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  term_name: string | null;
  class_type: string | null;
  tier_name: string | null;
  enrolled_weekdays: string[] | null;
  invoice_status: string | null;
  invoice_total: number | null;
  invoice_balance: number | null;
  credit_balance: number;
  is_employee?: boolean | undefined;
  /** Little Gaonhae | Kids | Teens & Adults | Team Gaonhae, from attended classes (last 90 days) */
  class_group?: string | null | undefined;
  term_id?: string | null | undefined;
  grading?: { ready: boolean; paid: boolean } | null | undefined;
}

/** All-branch password only: tag/untag a student as an employee. */
export async function setStudentEmployee(studentId: string, value: boolean) {
  let pw = '';
  try { pw = sessionStorage.getItem('access_pw_v1') || ''; } catch {}
  const { error } = await (supabase as any).rpc('access_set_student_employee', {
    p_password: pw, p_student_id: studentId, p_value: value,
  });
  if (error) throw error;
}

export async function getPublicStudentDirectory(opts: {
  search?: string | undefined;
  branchId?: string | undefined;
  status?: string | undefined;
}): Promise<PublicStudentDirectoryRow[]> {
  const { data, error } = await supabase.rpc('get_public_student_directory', {
    p_search: (opts.search?.trim() || null)!,
    p_branch_id: (opts.branchId || null)!,
    p_status: (opts.status || null)!,
  });
  if (error) throw error;
  return (data || []) as PublicStudentDirectoryRow[];
}

export interface CreateStudentInput {
  firstName: string;
  lastName?: string | undefined;
  dateOfBirth?: string | null | undefined;
  gender?: string | null | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  branchId: string;
  belt?: string | null | undefined;
  status?: string | undefined;
}

/** Creates a student straight away. Throws with DUPLICATE_STUDENT when a same
 *  name + birth date record exists and `force` is not set. */
export async function createStudentPublic(
  input: CreateStudentInput,
  actor: string,
  force = false,
): Promise<string> {
  const { data, error } = await (supabase as any).rpc('admin_create_student_public', {
    p_first_name: input.firstName,
    p_last_name: input.lastName || null,
    p_date_of_birth: input.dateOfBirth || null,
    p_gender: input.gender || null,
    p_email: input.email || null,
    p_phone: input.phone || null,
    p_branch_id: input.branchId,
    p_current_belt: input.belt || null,
    p_status: input.status || 'active',
    p_actor: actor,
    p_force: force,
  });
  if (error) throw error;
  return data as string;
}

export interface DuplicateStudentRow {
  group_key: string;
  match_reason: 'name' | 'phone' | 'email' | 'dob_name' | 'similar_name' | 'manual';
  /** For similar names: same_dob | dob_near | same_contact | name_only */
  detail?: string | null | undefined;
  student_id: string;
  last_activity_at: string;
  student_number: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  current_belt: string | null;
  branch_id: string | null;
  status: string | null;
  invoices_count: number;
  enrollments_count: number;
  attendance_count: number;
  grading_count: number;
}

export interface PublicDuplicateGroup {
  group_key: string;
  match_reason: DuplicateStudentRow['match_reason'];
  detail?: string | null | undefined;
  students: DuplicateStudentRow[];
}

export async function findDuplicateStudentsPublic(criteria: {
  name: boolean; phone: boolean; email: boolean; dob_name: boolean; similar_name?: boolean | undefined;
}): Promise<PublicDuplicateGroup[]> {
  const { data, error } = await (supabase as any).rpc('public_find_duplicate_students', {
    p_criteria: criteria,
  });
  if (error) throw error;
  const rows = (data || []) as DuplicateStudentRow[];
  const map = new Map<string, PublicDuplicateGroup>();
  for (const r of rows) {
    if (!map.has(r.group_key)) {
      map.set(r.group_key, { group_key: r.group_key, match_reason: r.match_reason, detail: r.detail ?? null, students: [] });
    }
    const g = map.get(r.group_key)!;
    if (!g.students.some((s) => s.student_id === r.student_id)) g.students.push(r);
  }
  const groups = Array.from(map.values()).filter((g) => g.students.length > 1);
  groups.forEach((g) =>
    g.students.sort((a, b) => (b.last_activity_at || '').localeCompare(a.last_activity_at || '')),
  );
  groups.sort((a, b) => a.match_reason.localeCompare(b.match_reason));
  return groups;
}

const staffPassword = (): string => {
  try { return sessionStorage.getItem('access_pw_v1') || ''; } catch { return ''; }
};

export interface MergeSearchRow extends Omit<DuplicateStudentRow, 'group_key' | 'match_reason'> {
  score: number;
}

/** Finds students for a manual merge; tolerates misspelled names and a wrong birth date. */
export async function searchStudentsForMerge(query: string, dob?: string | null): Promise<MergeSearchRow[]> {
  const { data, error } = await (supabase as any).rpc('access_student_merge_search', {
    p_password: staffPassword(), p_query: query.trim(), p_dob: dob || null,
  });
  if (error) throw error;
  return (data || []) as MergeSearchRow[];
}

export interface StudentMergePreview {
  counts: Record<string, number>;
  overlaps: { kind: string; text: string }[];
  warnings: { kind: string; text: string }[];
  suggested_belt: string | null;
}

/** What a merge would move to the kept record, and what overlaps. */
export async function previewStudentMerge(keepId: string, dropIds: string[]): Promise<StudentMergePreview> {
  const { data, error } = await (supabase as any).rpc('access_student_merge_preview', {
    p_password: staffPassword(), p_keep_id: keepId, p_drop_ids: dropIds,
  });
  if (error) throw error;
  return (data || { counts: {}, overlaps: [], warnings: [], suggested_belt: null }) as StudentMergePreview;
}

export async function requestStudentMerge(
  keepId: string,
  dropIds: string[],
  actor: string,
  snapshot: unknown,
): Promise<string> {
  const { data, error } = await (supabase as any).rpc('public_request_student_merge', {
    p_keep_id: keepId,
    p_drop_ids: dropIds,
    p_actor: actor,
    p_snapshot: snapshot ?? {},
  });
  if (error) throw error;
  return data as string;
}

export interface StudentBasicUpdates {
  belt?: string | null | undefined;
  clearBelt?: boolean | undefined;
  branchId?: string | null | undefined;
  status?: string | null | undefined;
  firstName?: string | null | undefined;
  lastName?: string | null | undefined;
  dateOfBirth?: string | null | undefined;
  email?: string | null | undefined;
  phone?: string | null | undefined;
  clearEmail?: boolean | undefined;
  clearPhone?: boolean | undefined;
  altEmails?: string[] | null | undefined;
  altPhones?: string[] | null | undefined;
  /** undefined = leave unchanged; null = clear */
  poomDanStage?: number | null | undefined;
}

export async function adminUpdateStudentBasic(
  studentId: string,
  updates: StudentBasicUpdates,
  actor: string,
): Promise<void> {
  const { error } = await (supabase as any).rpc('admin_update_student_basic', {
    p_student_id: studentId,
    p_belt: updates.belt ?? null,
    p_branch_id: updates.branchId ?? null,
    p_status: updates.status ?? null,
    p_actor: actor,
    p_clear_belt: updates.clearBelt === true,
    p_first_name: updates.firstName ?? null,
    p_last_name: updates.lastName ?? null,
    p_date_of_birth: updates.dateOfBirth ?? null,
    p_email: updates.email ?? null,
    p_phone: updates.phone ?? null,
    p_alt_emails: updates.altEmails ?? null,
    p_alt_phones: updates.altPhones ?? null,
    p_clear_email: updates.clearEmail === true,
    p_clear_phone: updates.clearPhone === true,
    p_poom_dan_stage: updates.poomDanStage ?? null,
    p_set_poom_dan_stage: updates.poomDanStage !== undefined,
  });
  if (error) throw error;
}

export async function adminUpdateStudentNames(studentId: string, displayName: string, certificateName: string, actor: string): Promise<void> {
  const { error } = await (supabase as any).rpc('admin_update_student_names', {
    p_student_id: studentId, p_display_name: displayName, p_certificate_name: certificateName, p_actor: actor,
  });
  if (error) throw error;
}

export interface PublicStudentProfileInvoiceItem {
  id: string;
  description: string | null;
  quantity: number | null;
  unit_price: number | null;
  total_amount: number | null;
}

export interface PublicStudentProfileInvoicePayment {
  id: string;
  payment_number: string | null;
  payment_date: string | null;
  amount: number | null;
  payment_method: string | null;
  verification_status: string | null;
}

export interface PublicStudentProfileInvoice {
  id: string;
  discount_amount?: number | null | undefined;
  invoice_number: string | null;
  issue_date: string | null;
  due_date: string | null;
  status: string | null;
  subtotal: number | null;
  tax_amount: number | null;
  total_amount: number | null;
  amount_paid: number | null;
  balance_due: number | null;
  branch_name: string | null;
  items: PublicStudentProfileInvoiceItem[];
  payments: PublicStudentProfileInvoicePayment[];
}

export interface PublicStudentProfile {
  student: {
    id: string;
    student_number: string | null;
    name: string;
    first_name: string | null;
    last_name: string | null;
    certificate_name: string | null;
    current_belt: string | null;
    status: string | null;
    gender: string | null;
    date_of_birth: string | null;
    branch_id: string | null;
    branch_name: string | null;
    email: string | null;
    phone: string | null;
    alt_emails: string[];
    alt_phones: string[];
    credit_balance: number;
  } | null;
  enrolment: {
    term_name: string | null;
    class_type: string | null;
    tier_name: string | null;
    enrolled_weekdays: string[] | null;
  } | null;
  invoices: PublicStudentProfileInvoice[];
}

/** Read-only profile + invoices for the student card shown across /access. */
export async function getPublicStudentProfile(studentId: string): Promise<PublicStudentProfile> {
  const { data, error } = await (supabase as any).rpc('get_public_student_profile', {
    p_student_id: studentId,
  });
  if (error) throw error;
  const row = (data || {}) as Partial<PublicStudentProfile>;
  return {
    student: row.student ?? null,
    enrolment: row.enrolment ?? null,
    invoices: row.invoices ?? [],
  };
}

export interface StudentContacts {
  email: string | null;
  phone: string | null;
  alt_emails: string[];
  alt_phones: string[];
}

export async function getStudentContacts(studentId: string): Promise<StudentContacts> {
  const { data, error } = await (supabase as any).rpc('get_public_student_contacts', {
    p_student_id: studentId,
  });
  if (error) throw error;
  const row = (data || [])[0];
  return {
    email: row?.email ?? null,
    phone: row?.phone ?? null,
    alt_emails: row?.alt_emails ?? [],
    alt_phones: row?.alt_phones ?? [],
  };
}
