import { describe, expect, it } from 'vitest';
import type { PayrollBundle, RawRow } from '@/lib/payroll.types';
import { preparePayroll } from './payrollRunCalculation';
import { payrollReviewFingerprint, reviewState } from './payrollReview';

const employee: RawRow = { id: 'a', name: 'A', type: 'Full-Time', date_of_birth: '1990-01-01', residency_status: 'Citizen', base_salary: 3000, bank_name: 'BANK', bank_account: '1', join_date: '2025-01-01', payroll_working_days: [1, 2, 3, 4, 5], updated_at: 'then' };
const base = (): PayrollBundle => ({
  run: { id: 'r', period: '2026-12', kind: 'main', cutoff: '2026-12-24', payment_date: '2026-12-24', status: 'draft' },
  employees: [employee], allowances: [], deductions: [], overrides: [{ employee_id: 'a', month: '2026-12', leave_records_complete: true, recovery_reviewed: true, updated_at: 'then' }],
  leave: [], claims: [], bookings: [], attendance: [], pricing: [], encashment: [], history: [], allocations: [], entitlements: { a: 14 }, holidays: [], leave_types: [], fingerprint: 'x',
});
const print = (b: PayrollBundle) => payrollReviewFingerprint(b, preparePayroll(b)[0]!);

describe('saved payroll confirmations', () => {
  it('survive a save that changes nothing', async () => {
    const same = { ...base(), fingerprint: 'y', employees: [{ ...employee, updated_at: 'now' }], overrides: [{ employee_id: 'a', month: '2026-12', leave_records_complete: true, recovery_reviewed: true, base_salary: 3000, working_days: [5, 4, 3, 2, 1], updated_at: 'now' }] };
    expect(await print(same)).toBe(await print(base()));
  });
  it.each<[string, (b: PayrollBundle) => PayrollBundle]>([
    ['pay', b => ({ ...b, employees: [{ ...employee, base_salary: 3001 }] })],
    ['bank details', b => ({ ...b, employees: [{ ...employee, bank_account: '2' }] })],
    ['CPF details', b => ({ ...b, employees: [{ ...employee, residency_status: 'Work Permit' }] })],
    ['leave', b => ({ ...b, leave: [{ id: 1, employee_id: 'a', type: 'Annual Leave', status: 'Approved', start_date: '2026-12-01', end_date: '2026-12-01', days_requested: 1 }] })],
    ['claims', b => ({ ...b, claims: [{ id: 1, employee_id: 'a', type: 'Medical', status: 'Approved', amount: 10, submitted_date: '2026-12-02' }] })],
  ])('need another review when %s change', async (_name, change) => {
    const saved = [{ run_id: 'r', employee_id: 'a', fingerprint: await print(base()), reviewed_by: 'x', reviewed_at: '' }];
    expect(reviewState(saved, { a: await print(base()) }, 'a')).toBe('confirmed');
    expect(reviewState(saved, { a: await print(change(base())) }, 'a')).toBe('changed');
  });
  it('need another review when attendance before the cutoff changes, not after it', async () => {
    const casual = (date: string, status: string, out: string): PayrollBundle => ({ ...base(), employees: [{ ...employee, type: 'Casual' }], pricing: [{ effective_from: '2025-01-01', weekday_base_rate: 78, weekend_base_rate: 92, ...Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].flatMap(d => [[`${d}_start_time`, '09:00'], [`${d}_end_time`, '17:00']])) }], bookings: [{ id: 'b', employee_id: 'a', date, branch_name: 'X', status }], attendance: [{ employee_id: 'a', date, status: 'Present', check_in: '09:00', check_out: out }] });
    const run = (b: PayrollBundle) => ({ ...b, run: { ...b.run, period: '2025-12', cutoff: '2025-12-24' } });
    expect(await print(run(casual('2025-12-20', 'approved', '17:00')))).not.toBe(await print(run({ ...casual('2025-12-20', 'approved', '17:00'), attendance: [] })));
    expect(await print(run(casual('2025-12-26', 'approved', '17:00')))).toBe(await print(run({ ...casual('2025-12-26', 'approved', '17:00'), attendance: [] })));
  });
});
