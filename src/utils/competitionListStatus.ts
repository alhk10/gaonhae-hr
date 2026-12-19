/** One status selection for the staff competition screen and both print actions. */
export type CompetitionStatusFilter = 'all' | 'pending' | 'paid' | 'rejected' | 'cancelled_refunded';
type CompetitionStatuses = { paid_status?: string | null | undefined; status?: string | null | undefined; invoice_status?: string | null | undefined };
const statusKey = (value?: string | null) => (value || '').trim().toLowerCase().replace(/[\s&-]+/g, '_');
const cancelledStatuses = new Set(['cancelled', 'canceled', 'refunded', 'cancelled_refunded', 'cancelled_and_refunded', 'canceled_refunded']);
export function competitionStatusMatches(row: CompetitionStatuses, filter: CompetitionStatusFilter): boolean {
  const cancelled = [row.paid_status, row.status, row.invoice_status].some(value => cancelledStatuses.has(statusKey(value)));
  if (filter === 'cancelled_refunded') return cancelled;
  if (cancelled) return false;
  const paid = statusKey(row.paid_status);
  if (filter === 'all') return true;
  if (filter === 'paid') return paid === 'paid';
  if (filter === 'rejected') return paid === 'rejected';
  return paid !== 'paid' && paid !== 'rejected';
}
