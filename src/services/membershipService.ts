import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/services/lessonBookingService';

export interface StudentMembership { id: string; student_id: string; tier: string; branch_id: string | null; private_lessons_total: number; private_lessons_used: number; valid_to: string | null; invoice_id: string | null; invoice_status?: string | null | undefined; membership_year?: number | undefined }

/** This year's memberships (Singapore from 2027, Morley yearly) for the given students (scoped by the /access password in the database). */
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
  membership_id: string | null; student_id: string; student_name: string; student_status: string | null;
  branch_id: string | null; branch_name: string | null; country: string | null; membership_year: number; tier: string | null;
  private_lessons_total: number; private_lessons_used: number; valid_to: string | null;
  invoice_id: string | null; invoice_number: string | null; invoice_status: string | null; invoice_date: string | null;
  /** Amount charged for the membership, GST included. */
  line_amount: number | null;
  /** Price-list amount (Singapore); null where staff enter the amount (Morley). */
  list_price: number | null;
  balance_due: number | null; currency: string | null;
  /** paid | part-paid | unpaid | pending | shortage | rejected | none — worked out in the database from the invoice and its counted payments. */
  status: string;
  /** No membership yet, but 2027 Term 1 fees are paid. */
  paid_term1: boolean;
  payment_id: string | null; payment_amount: number | null; payment_scan_amount: number | null; payment_status: string | null;
  payment_method: string | null; payment_date: string | null; proof_url: string | null;
}

/** Memberships for a year with their invoice and the payment that covers them, plus active students with none. */
export async function listMembershipPayments(year: number): Promise<MembershipPaymentRow[]> {
  const { data, error } = await (supabase as any).rpc('access_membership_payments', { p_password: accessPassword(), p_year: year });
  if (error) throw error;
  return (data || []) as MembershipPaymentRow[];
}

/** A membership earns a badge only once its invoice is paid or verified. */
export const membershipIsPaid = (status: string | null | undefined) => status === 'paid' || status === 'verified';
