import { describe, it, expect } from 'vitest';
import { leaveDayPlan, bulkLeaveLine, bulkLeaveTotals, weekLabel, type BulkLeaveResult } from './leaveWorkingWeek';

const row = (o: Partial<BulkLeaveResult>): BulkLeaveResult => ({ employee_id: 'e', name: 'E', days: 0, annual_days: 0, unpaid_days: 0, needs_week: false, skipped_reason: null, ...o });

describe('leave day counting', () => {
  it('excludes rest days and public holidays (30/03 to 03/04/2026 with Hari Raya on 31/03)', () => {
    const plan = leaveDayPlan('2026-03-30', '2026-04-03', () => [1, 2, 3, 4, 5], null, new Set(['2026-03-31']));
    expect(plan).toEqual({ missingMonths: [], days: 4 });
  });
  it('names every month without a working week and counts with the week being entered', () => {
    const plan = leaveDayPlan('2026-11-30', '2026-12-01', () => null, [1, 2, 3, 4, 5], new Set());
    expect(plan).toEqual({ missingMonths: ['2026-11', '2026-12'], days: 2 });
  });
  it('uses each month\'s own week across a month end', () => {
    const plan = leaveDayPlan('2026-11-30', '2026-12-01', m => (m === '2026-11' ? [1] : [3]), null, new Set());
    expect(plan.days).toBe(1);
  });
  it('counts nothing when no week is known or the range is invalid', () => {
    expect(leaveDayPlan('2026-11-04', '2026-11-07', () => null, null, new Set()).days).toBe(0);
    expect(leaveDayPlan('2026-11-07', '2026-11-04', () => [1, 2, 3, 4, 5], null, new Set()).days).toBe(0);
  });
  it('labels a working week in weekday order', () => { expect(weekLabel([5, 1, 3])).toBe('Mon, Wed, Fri'); });
});

describe('bulk leave summary', () => {
  it('shows the annual and no-pay split', () => {
    expect(bulkLeaveLine(row({ days: 4, annual_days: 4 }), 'Annual Leave')).toBe('4 annual');
    expect(bulkLeaveLine(row({ days: 4, annual_days: 2, unpaid_days: 2 }), 'Annual Leave')).toBe('2 annual, 2 no-pay');
    expect(bulkLeaveLine(row({ days: 4, unpaid_days: 4 }), 'Annual Leave')).toBe('4 no-pay');
    expect(bulkLeaveLine(row({ days: 1 }), 'Medical Leave')).toBe('1 day');
    expect(bulkLeaveLine(row({ skipped_reason: 'Leave is already recorded on these dates' }), 'Annual Leave')).toBe('Leave is already recorded on these dates');
  });
  it('totals saved, skipped and no-pay days', () => {
    const t = bulkLeaveTotals([row({ days: 4, annual_days: 4 }), row({ days: 4, annual_days: 1, unpaid_days: 3 }), row({ skipped_reason: 'x' })]);
    expect([t.saved.length, t.skipped.length, t.unpaidStaff.length, t.unpaidDays]).toEqual([2, 1, 1, 3]);
  });
});
