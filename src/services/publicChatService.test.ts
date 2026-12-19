import { beforeEach, describe, expect, it, vi } from 'vitest';
const { rpc, insert } = vi.hoisted(() => ({ rpc: vi.fn(), insert: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc, from: () => ({ insert }) } }));
import { payChatInvoices } from './publicChatService';
const input = { session_id: 'session', student_id: 'student', branch_id: 'branch', invoice_ids: [] as string[], payment_method: 'paynow' as const, proof_file: null, client_ref: 'checkout-ref', expected_total: 100 };
beforeEach(() => { vi.clearAllMocks(); insert.mockResolvedValue({ error: null }); });
describe('payment-only membership invoice creation', () => {
 it('creates a standalone membership only through the atomic payment operation and returns its receipt', async () => {
  rpc.mockResolvedValue({ data: [{ payment_count: 1, total_amount: 100, invoice_ids: ['new-invoice'], invoice_numbers: ['INV-NEW'] }], error: null });
  const result = await payChatInvoices({ ...input, membership: { tier: 'silver', targetId: null } });
  expect(rpc).toHaveBeenCalledExactlyOnceWith('hello_submit_membership_payment', expect.objectContaining({ p_tier: 'silver', p_target_invoice_id: null, p_expected_total: 100, p_invoice_ids: [] }));
  expect(result.invoice_ids).toEqual(['new-invoice']); expect(result.invoice_numbers).toEqual(['INV-NEW']);
 });
 it('submits added membership and the existing invoice together', async () => {
  rpc.mockResolvedValue({ data: [{ payment_count: 2 }], error: null });
  await payChatInvoices({ ...input, invoice_ids: ['existing'], membership: { tier: 'basic', targetId: 'existing' } });
  expect(rpc).toHaveBeenCalledExactlyOnceWith('hello_submit_membership_payment', expect.objectContaining({ p_invoice_ids: ['existing'], p_target_invoice_id: 'existing' }));
 });
 it('keeps ordinary existing-invoice payment on its existing operation', async () => {
  rpc.mockResolvedValue({ data: [{ payment_count: 1 }], error: null });
  await payChatInvoices({ ...input, invoice_ids: ['existing'] });
  expect(rpc).toHaveBeenCalledExactlyOnceWith('pay_public_chat_invoice', expect.objectContaining({ p_invoice_ids: ['existing'] }));
  expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty('p_tier');
 });
 it('does not issue a separate unpaid invoice after a failed payment submission', async () => {
  rpc.mockResolvedValue({ data: null, error: new Error('Proof of payment is required') });
  await expect(payChatInvoices({ ...input, membership: { tier: 'silver', targetId: null } })).rejects.toThrow('Proof of payment is required');
  expect(rpc).toHaveBeenCalledTimes(1); expect(insert).not.toHaveBeenCalled();
 });
});
