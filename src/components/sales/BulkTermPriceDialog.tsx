import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useBranches } from '@/hooks/useBranches';
import { accessPassword } from '@/utils/accessBranchScope';
import { taxRound } from '@/utils/invoiceTotals';
import { resolveTermPrice, termLabel, TermPriceRow } from '@/utils/termPrice';

const CLASSES_CATEGORY = 'a416f120-4ec2-4826-8d37-375db3e002bc';
const FROM_YEAR = 2027, FROM_TERM = 1;
const TODAY_KEY = 20264;

interface Row { key: string; productId: string; productName: string; branchId: string | null; branchName: string; country: string; current: number; ex: number | null }
const incl = (v: number, c: string | undefined, rate: any) => c === 'Australia' ? v : taxRound(v * (1 + (Number(rate) || 9) / 100));
const money = (n: number) => `$${n.toFixed(2)}`;

export function BulkTermPriceDialog({ open, onOpenChange, onChanged }: { open: boolean; onOpenChange: (o: boolean) => void; onChanged?: () => void }) {
  const { branches } = useBranches();
  const [rows, setRows] = useState<Row[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [initial, setInitial] = useState<Record<string, string>>({});
  const [country, setCountry] = useState('all');
  const [search, setSearch] = useState('');
  const [pct, setPct] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !branches.length) return;
    (async () => {
      setLoading(true);
      const [{ data: prods }, { data: rules }, { data: tp }] = await Promise.all([
        supabase.from('products').select('id, name, base_price, tax_rate').eq('category_id', CLASSES_CATEGORY).eq('is_active', true).order('name'),
        supabase.from('price_rules').select('product_id, branch_id, price_override').eq('is_active', true).not('price_override', 'is', null),
        supabase.from('product_term_prices' as any).select('product_id, branch_id, from_year, from_term, price'),
      ]);
      const termRows = ((tp as any[]) || []) as TermPriceRow[];
      const out: Row[] = []; const pre: Record<string, string> = {};
      for (const p of (prods as any[]) || []) {
        const branchIds = new Set<string>();
        ((rules as any[]) || []).filter(r => r.product_id === p.id && r.branch_id).forEach(r => branchIds.add(r.branch_id));
        termRows.filter(r => r.product_id === p.id && r.branch_id).forEach(r => branchIds.add(r.branch_id!));
        const entries: (string | null)[] = [null, ...Array.from(branchIds)];
        for (const bid of entries) {
          const b = bid ? branches.find(x => x.id === bid) : null;
          if (bid && !b) continue;
          const rule = bid ? ((rules as any[]) || []).find(r => r.product_id === p.id && r.branch_id === bid) : null;
          const base = rule ? Number(rule.price_override) : Number(p.base_price) || 0;
          const scheduledNow = resolveTermPrice(termRows.filter(r => (r.branch_id ?? null) === bid || r.branch_id == null), p.id, bid, TODAY_KEY);
          const key = `${p.id}|${bid ?? ''}`;
          out.push({ key, productId: p.id, productName: p.name, branchId: bid, branchName: b?.name || 'All branches (default)', country: (b as any)?.country || 'all', current: incl(scheduledNow ?? base, (b as any)?.country, p.tax_rate), ex: (b as any)?.country === 'Australia' ? null : (scheduledNow ?? base) });
          const exact = termRows.find(r => r.product_id === p.id && (r.branch_id ?? null) === bid && r.from_year === FROM_YEAR && r.from_term === FROM_TERM);
          if (exact) pre[key] = String(Number(exact.price));
        }
      }
      setRows(out); setEdits(pre); setInitial(pre); setLoading(false);
    })();
  }, [open, branches]);

  const visible = useMemo(() => rows.filter(r =>
    (country === 'all' || r.country === country || r.country === 'all') &&
    (!search || `${r.productName} ${r.branchName}`.toLowerCase().includes(search.toLowerCase()))), [rows, country, search]);

  const changed = rows.filter(r => (edits[r.key] ?? '') !== '' && edits[r.key] !== initial[r.key]);

  const applyPct = () => {
    const p = parseFloat(pct); if (isNaN(p)) { toast.error('Enter a percentage'); return; }
    const next = { ...edits };
    visible.forEach(r => { if (!next[r.key]) next[r.key] = (Math.round(r.current * (1 + p / 100) * 100) / 100).toFixed(2); });
    setEdits(next);
  };
  const copyCurrent = () => { const next = { ...edits }; visible.forEach(r => { if (!next[r.key]) next[r.key] = r.current.toFixed(2); }); setEdits(next); };

  const save = async () => {
    const bad = changed.find(r => isNaN(parseFloat(edits[r.key])) || parseFloat(edits[r.key]) < 0);
    if (bad) { toast.error(`Check the price for ${bad.productName} · ${bad.branchName}`); return; }
    if (!changed.length) { toast.info('No changes to save'); return; }
    if (!window.confirm(`Save ${changed.length} new fee(s) from ${termLabel(FROM_YEAR, FROM_TERM)}?`)) return;
    setSaving(true);
    const { error } = await supabase.rpc('access_product_term_prices_bulk_set' as any, {
      p_password: accessPassword(), p_from_year: FROM_YEAR, p_from_term: FROM_TERM,
      p_rows: changed.map(r => ({ product_id: r.productId, branch_id: r.branchId, price: parseFloat(edits[r.key]) })),
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${changed.length} fee(s) saved from ${termLabel(FROM_YEAR, FROM_TERM)}`);
    setInitial({ ...edits }); onChanged?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[98vw] w-[98vw] max-h-[92vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Bulk fee update · from {termLabel(FROM_YEAR, FROM_TERM)}</DialogTitle>
          <DialogDescription>Enter the new weekly fee. Blank rows keep the current fee. Earlier terms and existing invoices are not changed. New fees from {termLabel(FROM_YEAR, FROM_TERM)} include GST. Current fees are shown as parents pay them today, including GST.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 items-center">
          <Input className="h-8 w-48" placeholder="Search product or branch" value={search} onChange={e => setSearch(e.target.value)} />
          <Select value={country} onValueChange={setCountry}><SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All countries</SelectItem><SelectItem value="Singapore">Singapore</SelectItem><SelectItem value="Australia">Australia</SelectItem></SelectContent></Select>
          <Input className="h-8 w-20" placeholder="+%" value={pct} onChange={e => setPct(e.target.value)} />
          <Button size="sm" variant="outline" onClick={applyPct}>Apply % to blanks</Button>
          <Button size="sm" variant="outline" onClick={copyCurrent}>Copy current to blanks</Button>
          <div className="ml-auto flex items-center gap-2 text-xs">
            <span>{changed.length} change(s)</span>
            <Button size="sm" onClick={save} disabled={saving || !changed.length}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
        <div className="overflow-auto flex-1 border rounded">
          <table className="w-full text-xs">
            <thead className="bg-muted sticky top-0"><tr className="text-left">
              <th className="p-1.5">Product</th><th className="p-1.5">Branch</th>
              <th className="p-1.5 text-right">Current weekly (incl. GST)</th><th className="p-1.5 text-right">Current 4 wks</th><th className="p-1.5 text-right">Current 12 wks</th>
              <th className="p-1.5">New weekly (incl. GST)</th><th className="p-1.5 text-right">New 4 wks</th><th className="p-1.5 text-right">New 12 wks</th><th className="p-1.5 text-right">Change</th>
            </tr></thead>
            <tbody>
              {loading && <tr><td colSpan={9} className="p-3 text-center text-muted-foreground">Loading…</td></tr>}
              {visible.map(r => {
                const v = edits[r.key] ?? ''; const n = parseFloat(v); const has = v !== '' && !isNaN(n);
                const isChanged = v !== '' && v !== initial[r.key];
                return (
                  <tr key={r.key} className={`border-t ${isChanged ? 'bg-amber-50' : ''}`}>
                    <td className="p-1.5">{r.productName}</td><td className="p-1.5">{r.branchName}</td>
                    {[1, 4, 12].map(w => <td key={w} className="p-1.5 text-right">{money(r.current * w)}{r.ex != null && <div className="text-[10px] text-muted-foreground">{money(r.ex * w)} before GST</div>}</td>)}
                    <td className="p-1.5"><Input className="h-7 w-24 text-xs" inputMode="decimal" value={v} aria-label={`New weekly fee ${r.productName} ${r.branchName}`}
                      onChange={e => setEdits(s => ({ ...s, [r.key]: e.target.value }))} /></td>
                    <td className="p-1.5 text-right">{has ? money(n * 4) : '—'}</td><td className="p-1.5 text-right">{has ? money(n * 12) : '—'}</td>
                    <td className={`p-1.5 text-right ${has && n > r.current ? 'text-green-700' : has && n < r.current ? 'text-red-600' : ''}`}>{has ? `${n - r.current >= 0 ? '+' : ''}${money(n - r.current)}` : ''}</td>
                  </tr>);
              })}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
