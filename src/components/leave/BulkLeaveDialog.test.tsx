import { beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { BulkLeaveResult } from '@/utils/leaveWorkingWeek';

const state = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => state.rpc(...a) } }));
vi.mock('@/services/employeeService', () => ({ getEmployees: vi.fn(async () => [
  { id: 'a', name: 'LEGAL A', display_name: 'STAFF A', type: 'Full-Time' },
  { id: 'b', name: 'STAFF B', display_name: '', type: 'Full-Time' },
  { id: 'c', name: 'CASUAL C', display_name: '', type: 'Casual' },
]) }));
vi.mock('@/services/leaveTypesService', () => ({ getLeaveTypes: vi.fn(async () => [{ name: 'Annual Leave' }, { name: 'Unpaid Leave' }]) }));
vi.mock('@/components/ui/sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import BulkLeaveDialog from './BulkLeaveDialog';

const row = (o: Partial<BulkLeaveResult>): BulkLeaveResult => ({ employee_id: 'a', name: 'STAFF A', days: 4, annual_days: 4, unpaid_days: 0, needs_week: false, skipped_reason: null, ...o });
const day = new Date(2026, 2, 30);
const mount = (onSuccess = vi.fn()) => { render(<BulkLeaveDialog isOpen onClose={vi.fn()} selectedDate={day} onSuccess={onSuccess} />); return onSuccess; };
const tick = async (name: string) => fireEvent.click(await screen.findByLabelText(new RegExp(`^${name}`)));

beforeEach(() => { cleanup(); state.rpc.mockReset(); });

describe('Add Bulk Leave', () => {
  it('lists full-time staff by display name and checks before saving', async () => {
    state.rpc.mockResolvedValue({ data: [row({})], error: null });
    mount();
    await tick('STAFF A');
    expect(screen.queryByLabelText(/CASUAL C/)).toBeNull();
    await screen.findByText('4 annual');
    expect(state.rpc).toHaveBeenCalledWith('leave_bulk_add', expect.objectContaining({ p_employees: ['a'], p_type: 'Annual Leave', p_start: '2026-03-30', p_end: '2026-03-30', p_dry_run: true }));
  });

  it('asks for confirmation before saving days over the limit as no-pay leave', async () => {
    const results = [row({}), row({ employee_id: 'b', name: 'STAFF B', annual_days: 1, unpaid_days: 3 })];
    state.rpc.mockResolvedValue({ data: results, error: null });
    const onSuccess = mount();
    await tick('STAFF A'); await tick('STAFF B');
    await screen.findByText('1 annual, 3 no-pay');
    fireEvent.click(screen.getByRole('button', { name: 'Add Leave (2)' }));
    await screen.findByText('3 days will be saved as no-pay leave');
    expect(state.rpc.mock.calls.every(c => c[1].p_dry_run === true)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & save' }));
    await screen.findByText('Approved (2)');
    expect(state.rpc.mock.calls.at(-1)?.[1].p_dry_run).toBe(false);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('shows why an employee is skipped and still saves the others', async () => {
    const results = [row({}), row({ employee_id: 'b', name: 'STAFF B', days: 0, annual_days: 0, skipped_reason: 'Leave is already recorded on these dates' })];
    state.rpc.mockResolvedValue({ data: results, error: null });
    mount();
    await tick('STAFF A'); await tick('STAFF B');
    await screen.findByText('Leave is already recorded on these dates');
    fireEvent.click(screen.getByRole('button', { name: 'Add Leave (1)' }));
    await screen.findByText('Not saved (1)');
    expect(screen.getByText('Approved (1)')).toBeTruthy();
  });

  it('collects a missing working week and sends it with the leave', async () => {
    state.rpc.mockResolvedValue({ data: [row({ days: 0, annual_days: 0, needs_week: true, skipped_reason: 'Set the working week for 03/2026 to count leave days' })], error: null });
    mount();
    await tick('STAFF A');
    await screen.findByText('Working week needed');
    expect(screen.getByRole('button', { name: /Add Leave/ })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('STAFF A works Monday'));
    await waitFor(() => expect(state.rpc.mock.calls.at(-1)?.[1].p_days).toEqual({ a: [1] }));
  });

  it('shows the real reason when the check is refused', async () => {
    state.rpc.mockResolvedValue({ data: null, error: { message: 'Leave administrator required' } });
    mount();
    await tick('STAFF A');
    await screen.findByText('Leave administrator required');
    expect(screen.getByRole('button', { name: /Add Leave/ })).toBeDisabled();
  });
});
