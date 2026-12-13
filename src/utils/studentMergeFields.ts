/**
 * Helpers for merging student records: which details differ between the
 * selected records, and which staff choices must be sent with the request.
 */
export const MERGE_FIELDS = [
  { key: 'first_name', label: 'First name' },
  { key: 'last_name', label: 'Last name' },
  { key: 'date_of_birth', label: 'Birth date' },
  { key: 'current_belt', label: 'Belt' },
  { key: 'branch_id', label: 'Branch' },
  { key: 'phone', label: 'Mobile' },
  { key: 'email', label: 'Email' },
] as const;

export type MergeFieldKey = (typeof MERGE_FIELDS)[number]['key'];
export type MergeOverrides = Partial<Record<MergeFieldKey, string>>;
export type MergeRecord = { student_id: string } & Partial<Record<MergeFieldKey, string | null>>;

export interface MergeFieldChoice {
  key: MergeFieldKey;
  label: string;
  /** Value on the kept record (null when blank). */
  keepValue: string | null;
  /** Distinct non-blank values across the records, kept record's first. */
  options: string[];
}

const normalise = (key: MergeFieldKey, v: string | null | undefined): string | null => {
  const t = (v ?? '').trim();
  if (!t) return null;
  if (key === 'first_name' || key === 'last_name') return t.toUpperCase();
  if (key === 'email') return t.toLowerCase();
  return t;
};

/** Fields on which the records disagree. A blank is never a choice: blanks are filled automatically. */
export function mergeFieldOptions(records: MergeRecord[], keepId: string, suggestedBelt?: string | null): MergeFieldChoice[] {
  const keep = records.find((r) => r.student_id === keepId);
  const ordered = keep ? [keep, ...records.filter((r) => r.student_id !== keepId)] : records;
  const out: MergeFieldChoice[] = [];
  for (const f of MERGE_FIELDS) {
    const options: string[] = [];
    for (const r of ordered) {
      const v = normalise(f.key, r[f.key]);
      if (v && !options.includes(v)) options.push(v);
    }
    if (f.key === 'current_belt') {
      const s = normalise(f.key, suggestedBelt);
      if (s && !options.includes(s)) options.push(s);
    }
    if (options.length > 1) out.push({ key: f.key, label: f.label, keepValue: normalise(f.key, keep?.[f.key]), options });
  }
  return out;
}

/** Only the choices that differ from the kept record are sent. */
export function buildMergeOverrides(choices: MergeFieldChoice[], picked: Partial<Record<MergeFieldKey, string>>): MergeOverrides {
  const out: MergeOverrides = {};
  for (const c of choices) {
    const v = picked[c.key];
    if (v && c.options.includes(v) && v !== c.keepValue) out[c.key] = v;
  }
  return out;
}

export const MERGE_COUNT_LABELS: Record<string, [string, string]> = {
  invoices: ['invoice', 'invoices'],
  payments: ['payment', 'payments'],
  grading_registrations: ['grading registration', 'grading registrations'],
  gradings_combined: ['grading combined', 'gradings combined'],
  grading_results: ['grading result', 'grading results'],
  lesson_bookings: ['lesson', 'lessons'],
  entitlements: ['lesson package', 'lesson packages'],
  credits: ['credit entry', 'credit entries'],
  certificates: ['certificate', 'certificates'],
  memberships: ['membership', 'memberships'],
  progress_cards: ['progress card', 'progress cards'],
  extra_branches: ['extra branch', 'extra branches'],
  bank_payers: ['remembered bank payer', 'remembered bank payers'],
  sms_threads: ['SMS thread', 'SMS threads'],
  submissions: ['payment submission', 'payment submissions'],
  perth_entries: ['Perth competition entry', 'Perth competition entries'],
};

/** "2 invoices", "1 grading result", … for every count above zero. */
export function mergeCountSummary(counts: Record<string, unknown> | null | undefined): string[] {
  const out: string[] = [];
  for (const [key, [one, many]] of Object.entries(MERGE_COUNT_LABELS)) {
    const n = Number((counts as any)?.[key] ?? 0);
    if (n > 0) out.push(`${n} ${n === 1 ? one : many}`);
  }
  return out;
}
