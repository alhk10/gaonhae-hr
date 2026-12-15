import { formatDate } from '@/utils/dateFormat';

/** Remarks staff can choose on the /access grading list. */
export const REMARK_OPTIONS = ['AWOL', 'Medical Certificate', 'Double Testing', 'Video Testing'] as const;

/** The choosable remarks, plus the entry's own saved remark when it is an older one that is no longer offered. */
export const remarkOptionsFor = (saved?: string | null): string[] => {
  const v = (saved || '').trim();
  return v && !(REMARK_OPTIONS as readonly string[]).includes(v) ? [...REMARK_OPTIONS, v] : [...REMARK_OPTIONS];
};

export interface MedicalMoveState { awaiting: boolean; from_date: string | null; to_date: string | null }

/** Label shown beside a Medical Certificate entry, or null when it was neither moved nor is waiting. */
export const medicalMoveLabel = (m?: MedicalMoveState | null): string | null => {
  if (!m) return null;
  if (m.awaiting) return 'Waiting for next grading slot';
  if (m.to_date) return m.from_date ? `Moved from ${formatDate(m.from_date)}` : 'Moved to next grading slot';
  return null;
};

/** Message after staff set Medical Certificate. */
export const medicalMoveToast = (m?: MedicalMoveState | null): string => {
  if (m?.awaiting) return 'No later slot yet – will move automatically when one is created';
  if (m?.to_date) return `Moved to next grading slot – ${formatDate(m.to_date)}`;
  return 'Remark updated – not moved';
};
