import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import MembershipPopup from './MembershipPopup';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const setup = (onPick = vi.fn().mockResolvedValue(undefined)) => {
 rpc.mockResolvedValue({ data: { eligible: true, options: [{ tier: 'silver', price: 100 }] }, error: null });
 render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MembershipPopup enabled sessionId="session" studentId="student" studentName="TEST" onPick={onPick} /></QueryClientProvider>);
 return onPick;
};
describe('membership selection is not invoice creation', () => {
 it('passes the chosen tier to checkout without creating an invoice', async () => {
  const onPick = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Silver S$100.00 Basic + 1 private lesson within the first term' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
  await waitFor(() => expect(onPick).toHaveBeenCalledExactlyOnceWith('silver'));
  expect(rpc).toHaveBeenCalledExactlyOnceWith('hello_membership_status', { p_session_id: 'session', p_student_id: 'student' });
 });
 it('leaving the popup without paying does not create an invoice', async () => {
  const onPick = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Later' }));
  expect(onPick).not.toHaveBeenCalled();
  expect(rpc).toHaveBeenCalledExactlyOnceWith('hello_membership_status', { p_session_id: 'session', p_student_id: 'student' });
 });
});
