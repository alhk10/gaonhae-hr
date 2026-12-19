/** Membership tab in /access: membership payments per year (Singapore tiers, Morley Basic), mirroring School Fees. */
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApprovalLinksProvider, InvoiceLink, StudentLink } from '@/components/common/approvals/ApprovalLinks';
import { listMembershipPayments, type MembershipPaymentRow } from '@/services/membershipService';
import { membershipPriceFlag } from '@/utils/membership';
import { tierClass } from './MembershipBadge';
import { formatDate, formatDateTime } from '@/utils/dateFormat';

const TIERS = ['basic', 'silver', 'gold', 'platinum'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const money = (n: number | null, c: string | null) => n == null ? '—' : `${c === 'AUD' ? 'A$' : 'S$'}${Number(n).toFixed(2)}`;

const statusOf = (r: MembershipPaymentRow): string => (r.membership_id ? r.status : r.status === 'exempt' ? 'exempt' : 'none');
const STATUS_CLS: Record<string, string> = {
  paid: 'border-green-600 text-green-700 bg-green-50', pending: 'border-amber-500 text-amber-700 bg-amber-50',
  shortage: 'border-red-600 text-red-700 bg-red-50', rejected: 'border-red-600 text-red-700 bg-red-50',
  unpaid: 'border-red-400 text-red-600', 'part-paid': 'border-orange-500 text-orange-700 bg-orange-50', none: 'border-muted-foreground/40 text-muted-foreground',
};

const MembershipTab: React.FC<{ branchFilter: string }> = ({ branchFilter }) => {
  const [status, setStatus] = useState('members');
  const [tier, setTier] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'payment' | 'invoice'>('payment');
  const [year, setYear] = useState(2027);
  const { data: rows = [], isLoading, error } = useQuery({ queryKey: ['membership-payments', year], queryFn: () => listMembershipPayments(year), staleTime: 30_000 });

  const scoped = useMemo(() => rows.filter((r) => branchFilter === 'all' || (r.branch_name || '—') === branchFilter), [rows, branchFilter]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { none: 0, t1: 0 };
    scoped.forEach((r) => { if (!r.membership_id) { if (r.status === 'exempt') c["exempt"] = (c["exempt"] || 0) + 1; else { c["none"]!++; if (r.paid_term1) c["t1"]!++; } } else if (r.status === 'paid') c[r.tier!] = (c[r.tier!] || 0) + 1; });
    return c;
  }, [scoped]);
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = scoped.filter((r) => {
      const s = statusOf(r);
      if (status === 't1') { if (s !== 'none' || !r.paid_term1) return false; }
      else if (status === 'members' ? (s === 'none' || s === 'exempt') : status !== 'all' && s !== status) return false;
      if (tier !== 'all' && r.tier !== tier) return false;
      return !q || r.student_name.toLowerCase().includes(q) || (r.invoice_number || '').toLowerCase().includes(q);
    });
    const key = (r: MembershipPaymentRow) => (sortBy === 'payment' ? r.payment_date || r.invoice_date : r.invoice_date) || '';
    return res.sort((a, b) => key(b).localeCompare(key(a)) || a.student_name.localeCompare(b.student_name));
  }, [scoped, status, tier, search, sortBy]);

  return (
    <ApprovalLinksProvider>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold mr-auto">Membership {year}</h2>
          {TIERS.map((t) => <span key={t} className={`rounded-full border px-2 py-0.5 text-xs font-medium ${tierClass(t)}`}>{cap(t)}: {counts[t] || 0}</span>)}
          <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">No membership: {counts["none"]}</span>
          {counts["exempt"]! > 0 && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Exempt: {counts["exempt"]}</span>}
          {counts["t1"]! > 0 && <button type="button" onClick={() => setStatus('t1')} className="rounded-full border border-amber-500 bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Paid Term 1, no membership: {counts["t1"]}</button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search name or invoice" value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 w-56 text-xs" />
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="h-8 w-24 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2026">2026</SelectItem>
              <SelectItem value="2027">2027</SelectItem>
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="members">All memberships</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="shortage">Shortage</SelectItem>
              <SelectItem value="unpaid">Unpaid</SelectItem>
              <SelectItem value="part-paid">Part-paid</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="none">No membership</SelectItem>
              <SelectItem value="exempt">Exempt</SelectItem>
              <SelectItem value="t1">Paid Term 1, no membership</SelectItem>
              <SelectItem value="all">Everyone</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tier} onValueChange={setTier}>
            <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tiers</SelectItem>
              {TIERS.map((t) => <SelectItem key={t} value={t}>{cap(t)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="payment">Sort: Payment date</SelectItem>
              <SelectItem value="invoice">Sort: Invoice date</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {isLoading ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          : error ? <p className="text-sm text-destructive">{(error as Error).message}</p>
          : list.length === 0 ? <p className="text-sm text-muted-foreground">No rows.</p>
          : (
            <div className="space-y-2">
              {list.map((r) => {
                const s = statusOf(r);
                const left = r.private_lessons_total - r.private_lessons_used;
                const flag = r.membership_id ? membershipPriceFlag(r.line_amount, r.list_price) : null;
                return (
                  <Card key={r.membership_id || r.student_id}>
                    <CardContent className="p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StudentLink name={r.student_name} studentId={r.student_id} className="font-medium text-sm" />
                        <span className="text-muted-foreground">{r.branch_name || '—'}</span>
                        {r.tier && <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${tierClass(r.tier)}`}>{cap(r.tier)}</span>}
                        <Badge variant="outline" className={`text-[10px] ${STATUS_CLS[s]}`}>{s === 'none' ? 'No membership' : s === 'exempt' ? 'Exempt' : s}</Badge>
                        {flag === 'waived' && <Badge variant="outline" className="text-[10px]">waived</Badge>}
                        {(flag === 'over' || flag === 'under') && <Badge variant="outline" className="text-[10px] border-red-600 text-red-700 bg-red-50">{flag === 'over' ? 'Charged' : 'Short'} {money(Math.abs(Number(r.line_amount) - Number(r.list_price)), r.currency)} {flag === 'over' ? 'over' : 'under'} list {money(r.list_price, r.currency)}</Badge>}
                        {!r.membership_id && r.paid_term1 && <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-700 bg-amber-50">Paid Term 1</Badge>}
                        {r.student_status && r.student_status !== 'active' && <Badge variant="outline" className="text-[10px]">{r.student_status}</Badge>}
                        <span className="ml-auto font-medium">{money(r.line_amount, r.currency)}</span>
                      </div>
                      {r.membership_id && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                          <span>Invoice <InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} /></span>
                          {r.invoice_date && <span>Invoiced {formatDate(r.invoice_date)}</span>}
                          {r.payment_date && <span>Payment {formatDateTime(r.payment_date)}{r.payment_method ? ` · ${r.payment_method}` : ''}</span>}
                          {r.payment_amount != null && <span>Recorded {money(r.payment_amount, r.currency)}</span>}
                          {r.payment_scan_amount != null && <span>Scanned {money(r.payment_scan_amount, r.currency)}</span>}
                          {Number(r.balance_due || 0) > 0 && <span className="text-red-600">Balance {money(r.balance_due, r.currency)}</span>}
                          {r.private_lessons_total > 0 && <span>{left} of {r.private_lessons_total} private lessons left</span>}
                          {r.valid_to && <span>Expires {formatDate(r.valid_to)}</span>}
                          {r.proof_url && <a href={r.proof_url} target="_blank" rel="noreferrer" className="text-primary underline">Proof</a>}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
      </div>
    </ApprovalLinksProvider>
  );
};

export default MembershipTab;
