import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/services/lessonBookingService';

export interface StudentMembership { id: string; student_id: string; tier: string; branch_id: string | null; private_lessons_total: number; private_lessons_used: number; valid_to: string | null; invoice_id: string | null; invoice_status?: string | null }

/** 2027 memberships for the given students (scoped by the /access password in the database). */
export async function listMemberships(studentIds: string[]): Promise<StudentMembership[]> {
  if (!studentIds.length) return [];
  const { data, error } = await (supabase as any).rpc('access_memberships_list', { p_password: accessPassword(), p_student_ids: studentIds });
  if (error) throw error;
  return (data || []) as StudentMembership[];
}

/** +1 marks a private lesson used, -1 undoes it. */
export async function markMembershipLesson(id: string, delta: 1 | -1) {
  const { error } = await (supabase as any).rpc('access_membership_use_lesson', { p_password: accessPassword(), p_id: id, p_delta: delta });
  if (error) throw error;
}

export interface MembershipPaymentRow {
  membership_id: string | null; student_id: string; student_name: string; branch_id: string | null; branch_name: string | null; tier: string | null;
  private_lessons_total: number; private_lessons_used: number; valid_to: string | null;
  invoice_id: string | null; invoice_number: string | null; invoice_status: string | null; invoice_date: string | null;
  line_amount: number | null; balance_due: number | null; currency: string | null;
  payment_id: string | null; payment_amount: number | null; payment_scan_amount: number | null; payment_status: string | null;
  payment_method: string | null; payment_date: string | null; proof_url: string | null;
}

/** 2027 memberships with their invoice and latest payment, plus Singapore active students with none. */
export async function listMembershipPayments(): Promise<MembershipPaymentRow[]> {
  const { data, error } = await (supabase as any).rpc('access_membership_payments', { p_password: accessPassword() });
  if (error) throw error;
  return (data || []) as MembershipPaymentRow[];
}

/** A membership earns a badge only once its invoice is paid or verified. */
export const membershipIsPaid = (status: string | null | undefined) => status === 'paid' || status === 'verified';
