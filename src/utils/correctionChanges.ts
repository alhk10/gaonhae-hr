export interface CorrectionChange {
  field: 'amount' | 'payment_method' | 'email' | 'phone';
  label: string;
  from: string | number | null;
  to: string | number;
  same: boolean;
}

type Proposed = { amount?: number | string | null | undefined; email?: string | null | undefined; phone?: string | null | undefined; payment_method?: string | null | undefined };
type Current = { cur_amount?: number | null | undefined; cur_email?: string | null | undefined; cur_phone?: string | null | undefined; cur_payment_method?: string | null | undefined } | undefined;

const blank = (v: unknown) => v == null || String(v).trim() === '';

/** Lists every field the approval would write (mirrors approve_submission_edit_request). */
export function correctionChanges(p: Proposed | null | undefined, cur: Current): CorrectionChange[] {
  const out: CorrectionChange[] = [];
  if (!p) return out;
  if (!blank(p.amount)) {
    const to = Number(p.amount);
    const from = cur?.cur_amount ?? null;
    out.push({ field: 'amount', label: 'Amount', from, to, same: from != null && Math.round(Number(from) * 100) === Math.round(to * 100) });
  }
  const text = (field: 'payment_method' | 'email' | 'phone', label: string, to: unknown, from: string | null | undefined) => {
    if (blank(to)) return;
    const t = String(to).trim();
    out.push({ field, label, from: from ?? null, to: t, same: from != null && from.trim().toLowerCase() === t.toLowerCase() });
  };
  text('payment_method', 'Payment method', p.payment_method, cur?.cur_payment_method);
  text('email', 'Email', p.email, cur?.cur_email);
  text('phone', 'Phone', p.phone, cur?.cur_phone);
  return out;
}

export const isNoteOnly = (changes: CorrectionChange[]) => changes.every((c) => c.same);
