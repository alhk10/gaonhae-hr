import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/services/lessonBookingService';

export interface LessonActivity { id?: string | undefined; duration_minutes: number; title: string; image_url: string | null; link_url: string | null; description?: string | null | undefined }
export interface LessonPlan { id?: string | undefined; term_id: string; week_number: number; title: string; notes: string | null; activities: LessonActivity[] }
export interface LessonPlanTerm { id: string; name: string; start_date: string; end_date: string; total_weeks?: number | null | undefined; breaks?: { start_date: string; end_date: string }[] | undefined }

const rpc = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await (supabase.rpc as any)(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export const getLessonPlans = (branchId: string) =>
  rpc<{ terms: LessonPlanTerm[]; plans: LessonPlan[] }>('access_lesson_plans', { p_password: accessPassword(), p_branch_id: branchId });

export const saveLessonPlan = (branchId: string, plan: LessonPlan) =>
  rpc<string>('access_lesson_plan_save', { p_password: accessPassword(), p_plan: { ...plan, branch_id: branchId } });

export const deleteLessonPlan = (planId: string) =>
  rpc<void>('access_lesson_plan_delete', { p_password: accessPassword(), p_plan_id: planId });

export const uploadLessonPlanImage = async (file: File): Promise<string> => {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > 10 * 1024 * 1024) throw new Error('Image must be 10 MB or smaller');
  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-z0-9]/gi, '');
  const path = `lesson-plans/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('payment-proofs').upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw new Error(`Image upload failed: ${error.message}`);
  const { data, error: sErr } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  if (sErr || !data?.signedUrl) throw new Error('Could not create image link');
  return data.signedUrl;
};
