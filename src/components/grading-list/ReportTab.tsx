import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DateField from '@/components/attendance/DateField';
import { ApprovalLinksProvider, InvoiceLink, StudentLink } from '@/components/common/approvals/ApprovalLinks';
import { formatDate } from '@/utils/dateFormat';
import { REPORT_CATEGORIES, reportDateRangeValid, reportGroupTotals, reportMoney, reportMonthRange, type ReportData, type ReportItem, type ReportTotal } from '@/utils/accessSalesReport';

const accessPassword = () => { try { return sessionStorage.getItem('access_pw_v1') || ''; } catch { return ''; } };
type Filters = { from: string; to: string; branch: string; search: string };
async function readReport(filters: Filters, group?: string, item?: string, page = 0, signal?: AbortSignal): Promise<ReportData> {
  const request = supabase.rpc('access_sales_report', { p_password: accessPassword(), p_from: filters.from, p_to: filters.to, p_branch: filters.branch === 'all' ? null : filters.branch, p_search: filters.search, p_group: group ?? null, p_item: item ?? null, p_page: page, p_limit: 50 });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.message);
  return data as unknown as ReportData;
}
function MoneyLines({ totals }: { totals: ReportTotal[] }) {
  return <span className="flex flex-wrap justify-end gap-x-3 gap-y-1 tabular-nums">{totals.map(t => <span key={t.currency}>{reportMoney(t.amount, t.currency)}</span>)}</span>;
}
function DetailRows({ filters, group, item }: { filters: Filters; group: string; item: string }) {
  const [page, setPage] = useState(0);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['access-sales-report', 'details', filters, group, item, page], queryFn: ({ signal }) => readReport(filters, group, item, page, signal), retry: false, staleTime: 60_000, gcTime: 0 });
  if (isLoading) return <div role="status" className="flex items-center gap-2 p-3 text-xs"><Loader2 className="h-4 w-4 animate-spin" />Loading invoices…</div>;
  if (error) return <div role="alert" className="p-3 text-xs text-destructive">{error.message}<Button size="sm" variant="outline" onClick={() => refetch()}>Retry details</Button></div>;
  return <div className="border-t bg-background p-2 space-y-2">
    {(data?.rows ?? []).map((r, index) => <div key={`${r.item_id}:${r.report_date}:${index}`} className="grid gap-1 rounded border p-2 text-xs sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-1"><StudentLink name={r.student_name} studentId={r.student_id} /><div><InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} /> · {r.branch_name}</div>{r.review && <div className="text-destructive">{r.review} — excluded from totals</div>}</div>
      <div className="text-muted-foreground"><div>{r.category === 'Classes' || r.category === 'Grading' ? 'Reporting month' : 'Payment date'}: {formatDate(r.report_date)}</div>{r.held_date && <div>Grading held: {formatDate(r.held_date)}</div>}<div>{r.category === 'Classes' ? 'Paid weeks' : 'Allocated quantity'}: {Number(r.quantity).toLocaleString('en-SG', { maximumFractionDigits: 3 })}</div></div>
      <div className="sm:text-right tabular-nums font-medium">{reportMoney(r.amount, r.currency)}{Number(r.credit) > 0 && <div className="font-normal text-muted-foreground">Credit used: {reportMoney(r.credit, r.currency)}</div>}{Number(r.pending) > 0 && <div className="font-normal text-muted-foreground">Pending verification: {reportMoney(r.pending, r.currency)}</div>}{Number(r.refund) > 0 && <div className="font-normal text-muted-foreground">Refunded item: {reportMoney(r.refund, r.currency)}</div>}</div>
    </div>)}
    {data?.count === 0 && <p className="text-xs text-muted-foreground">No matching invoices.</p>}
    {!!data?.count && <div className="flex items-center justify-between gap-2 text-xs"><span>{page * 50 + 1}–{Math.min((page + 1) * 50, data.count)} of {data.count}</span><div className="flex gap-1"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={(page + 1) * 50 >= data.count} onClick={() => setPage(p => p + 1)}>Next</Button></div></div>}
  </div>;
}
function ReportItemRow({ items, filters }: { items: ReportItem[]; filters: Filters }) {
  const [open, setOpen] = useState(false);
  const first = items[0];
  return <div className="rounded border overflow-hidden"><button type="button" aria-expanded={open} aria-label={`Invoices for ${first.item_label}`} onClick={() => setOpen(o => !o)} className="flex w-full items-start justify-between gap-2 p-2 text-left text-xs"><span className="flex min-w-0 items-start gap-1">{open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}<span className="break-words">{first.item_label}{items.some(i => i.reviews > 0) && <span className="ml-2 text-destructive">Needs review</span>}<span className="block text-muted-foreground">{items.map(i => `${i.currency}: ${Number(i.quantity).toLocaleString('en-SG', { maximumFractionDigits: 3 })} ${first.category === 'Classes' ? 'weeks' : 'allocated units'} · ${i.invoices} invoices`).join(' / ')}</span></span></span><MoneyLines totals={reportGroupTotals(items)} /></button>{open && <DetailRows filters={filters} group={first.group_key} item={first.item_key} />}</div>;
}
function ReportGroup({ label, items, filters }: { label: string; items: ReportItem[]; filters: Filters }) {
  const [open, setOpen] = useState(false);
  const byItem = new Map<string, ReportItem[]>();
  for (const item of items) byItem.set(item.item_key, [...(byItem.get(item.item_key) ?? []), item]);
  return <div className="rounded border"><button type="button" aria-expanded={open} aria-label={`Expand ${label}`} onClick={() => setOpen(o => !o)} className="flex w-full items-start justify-between gap-2 p-2 text-left text-sm"><span className="flex min-w-0 items-start gap-1">{open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}<span className="break-words">{label}</span></span><MoneyLines totals={reportGroupTotals(items)} /></button>{open && <div className="space-y-1 border-t p-2">{[...byItem.entries()].map(([key, rows]) => <ReportItemRow key={key} items={rows} filters={filters} />)}{items.length === 0 && <p className="text-xs text-muted-foreground">No fully paid sales in this period.</p>}</div>}</div>;
}
export default function ReportTab({ branches }: { branches: { id: string; name: string }[] }) {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const defaults = reportMonthRange();
  const filters = useMemo<Filters>(() => ({ from: params.get('report_from') || defaults.from, to: params.get('report_to') || defaults.to, branch: params.get('report_branch') || 'all', search: params.get('report_search') || '' }), [params, defaults.from, defaults.to]);
  const [draft, setDraft] = useState(filters);
  useEffect(() => setDraft(filters), [filters]);
  // Cancels in-flight reads and removes private rows when the tab/session closes.
  useEffect(() => () => { void qc.cancelQueries({ queryKey: ['access-sales-report'] }); qc.removeQueries({ queryKey: ['access-sales-report'] }); }, [qc]);
  const [hideZero, setHideZero] = useState(false);
  const valid = reportDateRangeValid(filters.from, filters.to);
  const { data, isLoading, isFetching, error, refetch } = useQuery({ queryKey: ['access-sales-report', 'summary', filters], queryFn: ({ signal }) => readReport(filters, undefined, undefined, 0, signal), enabled: valid && !!accessPassword(), retry: false, staleTime: 60_000, gcTime: 0 });
  const apply = (next = draft) => { if (!reportDateRangeValid(next.from, next.to)) return; setParams(prev => { const p = new URLSearchParams(prev); for (const [key, value] of Object.entries(next)) p.set(`report_${key}`, value); return p; }); };
  return <ApprovalLinksProvider readOnly><div className="space-y-3 text-left">
    <Card><CardContent className="p-3 space-y-3"><h2 className="text-base font-semibold">Paid-sales report</h2><div className="grid items-end gap-2 sm:grid-cols-2 lg:grid-cols-5">
      <div className="space-y-1" role="group" aria-label="Report start date"><div className="text-xs">Start date</div><DateField value={draft.from} onChange={from => setDraft(d => ({ ...d, from }))} /></div>
      <div className="space-y-1" role="group" aria-label="Report end date"><div className="text-xs">End date</div><DateField value={draft.to} onChange={to => setDraft(d => ({ ...d, to }))} /></div>
      <div className="space-y-1"><div className="text-xs">Branch</div><Select value={draft.branch} onValueChange={branch => setDraft(d => ({ ...d, branch }))}><SelectTrigger aria-label="Report branch" className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All branches</SelectItem>{branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select></div>
      <Input aria-label="Search report by student or invoice" className="h-8 text-xs" placeholder="Student or invoice" value={draft.search} onChange={e => setDraft(d => ({ ...d, search: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') apply(); }} />
      <Button size="sm" disabled={!reportDateRangeValid(draft.from, draft.to)} onClick={() => apply()}>Apply filters</Button>
    </div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => apply({ ...draft, ...reportMonthRange() })}>Current month</Button><Button size="sm" variant="outline" onClick={() => apply({ ...draft, ...reportMonthRange(-1) })}>Previous month</Button><Button size="sm" variant="outline" disabled={isFetching || !valid} onClick={() => refetch()}><RefreshCw className="mr-1 h-3 w-3" />Refresh report</Button><label className="flex items-center gap-2 text-xs"><Checkbox checked={hideZero} onCheckedChange={v => setHideZero(v === true)} />Hide zero totals</label></div>
      {!reportDateRangeValid(draft.from, draft.to) && <p role="alert" className="text-xs text-destructive">Choose valid dates with the end date on or after the start date.</p>}
      <p className="text-xs text-muted-foreground">Fully paid invoices only. Classes: four paid weeks per reporting month. Grading: month after the test. Products, competitions and seminars: payment received date. Class and grading totals include the months touched by your date range, without daily proration.</p>
      <p className="text-xs text-muted-foreground">Paid sales include GST and credit used; they are not bank deposits for the month. Refunds and pending verification are shown separately. Records needing review are excluded from totals.</p>
    </CardContent></Card>
    {isLoading && <div role="status" className="flex items-center gap-2 p-3 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Loading report…</div>}
    {error && <div role="alert" className="rounded border p-3 text-sm text-destructive">Could not load report: {error.message}<Button className="ml-2" size="sm" variant="outline" onClick={() => refetch()}>Retry report</Button></div>}
    {data && <><div className="grid gap-2 sm:grid-cols-2">{data.totals.map(t => <Card key={t.currency}><CardContent className="p-3 text-xs space-y-1"><div className="text-muted-foreground">{t.currency} paid sales</div><div className="text-xl font-semibold tabular-nums">{reportMoney(t.amount, t.currency)}</div><div>{t.invoices} invoices · Credit used {reportMoney(t.credit, t.currency)}</div><div>Pending verification {reportMoney(t.pending, t.currency)} · Refunded items {reportMoney(t.refund, t.currency)}</div>{t.reviews > 0 && <div className="text-destructive">{t.reviews} items need review — dates or saved amounts could not be confirmed.</div>}</CardContent></Card>)}</div>
      {data.totals.length === 0 && <p className="p-3 text-sm text-muted-foreground">No fully paid sales match this period.</p>}
      {REPORT_CATEGORIES.map(category => {
        const items = data.items.filter(i => i.category === category);
        const groups = new Map<string, { label: string; items: ReportItem[] }>();
        for (const i of items) { const g = groups.get(i.group_key) ?? { label: i.group_label, items: [] }; g.items.push(i); groups.set(i.group_key, g); }
        if (!hideZero && !filters.search) for (const c of data.catalogue.filter(c => c.category === category)) { if (!items.some(i => i.item_key.startsWith(c.key + ':') || i.group_key === c.key)) groups.set(`catalogue:${c.key}`, { label: c.label, items: [] }); }
        const shown = [...groups.entries()].filter(([,g]) => !hideZero || g.items.some(i => Number(i.amount) !== 0 || Number(i.refund) !== 0 || i.reviews > 0));
        return <details key={category} className="rounded border" open><summary className="cursor-pointer p-3 text-sm font-semibold"><span>{category} · {shown.length} groups</span><span className="float-right"><MoneyLines totals={reportGroupTotals(items)} /></span></summary><div className="space-y-2 border-t p-2">{shown.map(([key,g]) => <ReportGroup key={`${key}:${JSON.stringify(filters)}`} label={g.label} items={g.items} filters={filters} />)}{shown.length === 0 && <p className="p-2 text-xs text-muted-foreground">No matching {category.toLowerCase()}.</p>}</div></details>;
      })}</>}
  </div></ApprovalLinksProvider>;
}
