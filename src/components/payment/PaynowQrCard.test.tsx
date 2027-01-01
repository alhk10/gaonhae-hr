import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state = vi.hoisted(() => ({ rpc: vi.fn(), payloads: [] as string[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => state.rpc(...a) } }));
vi.mock('qrcode', () => ({ default: { toDataURL: async (p: string) => { state.payloads.push(p); return `data:image/png;base64,${state.payloads.length}`; } } }));
import PaymentInfoDisplay from './PaymentInfoDisplay';

const ui = (amount: number, onRefresh?: () => unknown, branchId = 'kembangan') => (
  <PaymentInfoDisplay paymentMethod="paynow" paynowQrUrl="https://example.com/static.png" paynow={{ amount, branchId, clientRef: 'checkout-1', onRefresh }} />
);
const wrap = (node: React.ReactNode) => <QueryClientProvider client={client}>{node}</QueryClientProvider>;
let client: QueryClient;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(5); });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T15:00:00Z'));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  state.payloads.length = 0;
  state.rpc.mockReset();
  state.rpc.mockResolvedValue({ data: { reference: 'PAY-202701-0029', uen: 'T18LL1687K', name: 'GAONHAE TAEKWONDO LLP' }, error: null });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('PayNow QR card', () => {
  it('shows this payment and expires after exactly 10 minutes', async () => {
    render(wrap(ui(580)));
    await settle();
    expect(screen.getByText('S$580.00')).toBeTruthy();
    expect(screen.getByText('PAY-202701-0029')).toBeTruthy();
    expect(state.payloads.at(-1)).toContain('0301004');
    expect(state.payloads.at(-1)).toContain('5406580.00');
    expect(state.payloads.at(-1)).toContain('PAY-202701-0029');
    expect(screen.getByRole('timer').className).toContain('text-destructive');
    await pass(598_000);
    expect(screen.getByRole('timer')).toHaveTextContent(/QR expires in 00:0[12]/);
    expect(screen.queryByText('QR expired')).toBeNull();
    await pass(3_000);
    expect(screen.getByText('QR expired')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByRole('button', { name: 'Download QR' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy Payment ID' })).toBeDisabled();
  });

  it('counts time spent away in the banking app', async () => {
    render(wrap(ui(580)));
    await settle();
    vi.setSystemTime(new Date('2027-01-01T15:11:00Z'));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.getByText('QR expired')).toBeTruthy();
  });

  it('makes a new QR with the same payment ID after checking the amount', async () => {
    const onRefresh = vi.fn(async () => undefined);
    render(wrap(ui(580, onRefresh)));
    await settle();
    await pass(601_000);
    fireEvent.click(screen.getByRole('button', { name: 'Get new QR' }));
    await settle();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('timer')).toHaveTextContent('QR expires in 10:00');
    expect(state.rpc).toHaveBeenCalledTimes(1);
    const [first, last] = [state.payloads[0]!, state.payloads.at(-1)!];
    expect(last).toContain('PAY-202701-0029');
    expect(last).not.toBe(first);
  });

  it('restarts with the new amount when the amount due changes', async () => {
    const view = render(wrap(ui(580)));
    await settle();
    await pass(300_000);
    view.rerender(wrap(ui(560)));
    await settle();
    expect(screen.getByRole('timer')).toHaveTextContent(/QR expires in (10:00|09:59)/);
    expect(state.payloads.at(-1)).toContain('5406560.00');
  });

  it('falls back to the uploaded QR when the branch has no PayNow UEN', async () => {
    state.rpc.mockResolvedValue({ data: null, error: null });
    render(wrap(ui(580)));
    await settle();
    expect(screen.getByAltText('PayNow QR Code')).toHaveAttribute('src', 'https://example.com/static.png');
    expect(screen.queryByRole('timer')).toBeNull();
  });
});
