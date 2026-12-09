import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/services/lessonBookingService';

export interface StudentMembership { id: string; student_id: string; tier: string; branch_id: string | null; private_lessons_total: number; private_lessons_used: number; valid_to: string | null; invoice_id: string | null }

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
