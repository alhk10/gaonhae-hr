import { scanOverpaymentDetails } from '@/utils/scanOverpayment';

export default function PaymentOverpaymentDetails({ payment, currency = 'S$' }: { payment: unknown; currency?: string | undefined }) {
  const details = scanOverpaymentDetails(payment);
  if (!details) return null;
  const money = (n: number) => `${currency}${n.toFixed(2)}`;
  return <p className="w-full text-[11px] text-destructive break-words">
    Proof {money(details.scanned)} · recorded {money(details.recorded)}
    {details.allocated !== details.recorded && ` · transfer allocated ${money(details.allocated)}`}
    {' · '}overpaid {money(details.excess)} · {details.status === 'approved' ? 'credited / allocated' : details.status === 'rejected' ? 'review rejected' : 'credit review pending'}
  </p>;
}
