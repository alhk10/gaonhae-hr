import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => state.rpc(...a), functions: { invoke: vi.fn() } } }));
import BankReconciliation from './BankReconciliation';

const txn = { txn_ref: 'T1', received_at: '2027-01-01T10:00:00+08:00', payer_name: 'PAYER', method: 'PAYNOW', account_last4: '7649', external_candidates: [] };
const candidate = { payment_id: 'p1', invoice_number: 'INV-1', student_name: 'STUDENT ONE', branch_id: 'kembangan', amount: 580, payment_date: '2027-01-01', proof_ref: null, ref_match: false, name_match: false, shortage: false, exact_amount: true, payer_known: false, payment_number: 'PAY-202701-0029', verified: true, time_match: true };

beforeEach(() => {
  state.rpc.mockReset();
  vi.stubGlobal('confirm', () => true);
});

const show = (rows: unknown[]) => {
  state.rpc.mockImplementation(async (fn: string) => ({ data: fn === 'access_bank_transactions' ? { sync: null, rows } : { allocated: 580, remaining: 0 }, error: null }));
  render(<QueryClientProvider client={new QueryClient()}><BankReconciliation /></QueryClientProvider>);
};

describe('Bank matching', () => {
  it('lets staff confirm an already verified payment by its payment ID', async () => {
    show([{ ...txn, id: 't1', amount: 580, status: 'review', status_reason: 'Several transfers fit this payment', linked: [], candidates: [candidate] }]);
    expect(await screen.findByText('PAY-202701-0029')).toBeTruthy();
    expect(screen.getByText('already verified')).toBeTruthy();
    expect(screen.getByText('time match')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm with this transfer' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('access_bank_allocate', expect.objectContaining({ p_txn_id: 't1', p_allocations: [{ payment_id: 'p1' }] })));
  });
});
