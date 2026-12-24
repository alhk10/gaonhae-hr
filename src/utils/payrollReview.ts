import type { PayrollBundle, PayrollPreview, PayrollReview, RawRow } from '@/lib/payroll.types';
import { workingWeekFor } from './payrollRunCalculation';

const pick = (row: RawRow, text: string[], numbers: string[] = []) =>
  [...text.map(k => (row[k] == null ? null : String(row[k]))), ...numbers.map(k => (row[k] == null ? null : Number(row[k])))];
const sorted = (rows: unknown[][]) => rows.map(r => JSON.stringify(r)).sort();

/**
 * What a payroll administrator reviews on one employee card. Save timestamps and
 * untouched settings are left out, so only a real change asks for another review.
 */
export function payrollReviewContent(bundle: PayrollBundle, row: PayrollPreview): string {
  return JSON.stringify([
    [row.name, row.type, row.period, row.payBasis ?? '', bundle.run.kind, bundle.run.cutoff],
    [row.baseSalary, row.grossSalary, row.totalAllowances, row.totalDeductions, row.approvedClaims, row.encashmentAmount, row.paidLeaveAmount ?? 0,
      row.leaveRecovery, row.currentLeaveDeduction, row.employeeCPF, row.employerCPF, row.netSalary, row.ordinaryWages, row.additionalWages,
      row.annualEntitlement, row.annualTaken, row.workingDays],
    [...workingWeekFor(bundle, row.employeeId, row.period).days].sort(),
    pick(row.employee, ['join_date', 'resign_date', 'bank_name', 'bank_account', 'residency_status', 'date_of_birth', 'pr_start_date', 'cpf_contribution_type']),
    [!!row.settings['leave_records_complete'], !!row.settings['recovery_reviewed']],
    sorted(row.allowances.map(a => [a.name, a.amount])),
    sorted(row.deductions.map(d => [d.name, d.amount])),
    sorted(row.sources.map(s => [s.source_type, s.source_id, s.earning_month, s.amount])),
    sorted(row.leave.map(l => pick(l, ['id', 'type', 'start_date', 'end_date', 'status'], ['days_requested', 'leave_hours']))),
    sorted(row.claims.map(c => pick(c, ['id', 'type', 'status', 'submitted_date', 'paid_in_payroll_month', 'payrollEligible'], ['amount']))),
    // Work after the cutoff is paid in a later run, so its attendance does not affect this review.
    sorted(row.slots.map(s => s['carryover'] ? pick(s, ['id', 'date']) : pick(s, ['id', 'date', 'branch_name', 'issue', 'allocated', 'attendanceOnly'], ['hours', 'expected', 'rate', 'pay']))),
    [...row.errors].sort(), [...row.warnings].sort(),
  ]);
}

export async function payrollReviewFingerprint(bundle: PayrollBundle, row: PayrollPreview): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payrollReviewContent(bundle, row)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export type ReviewState = 'confirmed' | 'changed' | 'waiting';
export function reviewState(reviews: PayrollReview[], fingerprints: Record<string, string>, employeeId: string): ReviewState {
  const review = reviews.find(r => r.employee_id === employeeId);
  if (!review) return 'waiting';
  return review.fingerprint === fingerprints[employeeId] ? 'confirmed' : 'changed';
}
