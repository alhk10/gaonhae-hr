import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useBranches } from '@/hooks/useBranches';
import { accessPassword } from '@/utils/accessBranchScope';
import { termLabel } from '@/utils/termPrice';

interface Props { productId: string; productName: string; basePrice: number; open: boolean; onOpenChange: (o: boolean) => void; onChanged?: (() => void) | undefined }

export function TermPriceScheduleDialog({ productId, productName, basePrice, open, onOpenChange, onChanged }: Props) {
  const { branches } = useBranches();
  const [rows, setRows] = useState<any[]>([]);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(String(thisYear + 1));
  const [term, setTerm] = useState('1');
  const [branch, setBranch] = useState('all');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data } = await supabase.from('product_term_prices' as any).select('*').eq('product_id', productId).order('from_year').order('from_term');
    setRows((data as any[]) || []);
  };
  useEffect(() => { if (open) load(); }, [open, productId]);

  const branchName = (id: string | null) => id ? (branches.find(b => b.id === id)?.name || id) : 'All branches';

  const add = async () => {
    const p = parseFloat(price);
    if (isNaN(p) || p < 0) { toast.error('Enter the new price'); return; }
    setSaving(true);
    const { error } = await supabase.rpc('access_product_term_price_set' as any, {
      p_password: accessPassword(), p_product_id: productId, p_branch_id: branch === 'all' ? null : branch,
      p_from_year: Number(year), p_from_term: Number(term), p_price: p,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`New price from ${termLabel(Number(year), Number(term))} saved`);
    setPrice(''); load(); onChanged?.();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.rpc('access_product_term_price_delete' as any, { p_password: accessPassword(), p_id: id });
    if (error) { toast.error(error.message); return; }
    load(); onChanged?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scheduled price changes</DialogTitle>
          <DialogDescription>{productName} · current base price ${basePrice.toFixed(2)}. Invoices for the chosen term onward use the new price; earlier terms keep the old one.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {rows.length === 0 && <p className="text-sm text-muted-foreground">No price changes scheduled.</p>}
          {rows.map(r => (
            <div key={r.id} className="flex items-center justify-between rounded border p-2 text-sm">
              <div><span className="font-medium">From {termLabel(r.from_year, r.from_term)}</span> · {branchName(r.branch_id)}</div>
              <div className="flex items-center gap-2"><span className="font-semibold">${Number(r.price).toFixed(2)}</span>
                <Button variant="ghost" size="sm" aria-label="Remove price change" onClick={() => remove(r.id)}><Trash2 className="w-4 h-4" /></Button></div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t">
          <div><Label className="text-xs">Year</Label>
            <Select value={year} onValueChange={setYear}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>{[thisYear, thisYear + 1, thisYear + 2].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select></div>
          <div><Label className="text-xs">Term</Label>
            <Select value={term} onValueChange={setTerm}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>{[1, 2, 3, 4].map(t => <SelectItem key={t} value={String(t)}>Term {t}</SelectItem>)}</SelectContent></Select></div>
          <div><Label className="text-xs">Branch</Label>
            <Select value={branch} onValueChange={setBranch}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All branches</SelectItem>
                {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select></div>
          <div><Label className="text-xs" htmlFor="term-new-price">New price</Label>
            <Input id="term-new-price" type="number" min="0" step="0.01" className="h-8" value={price} onChange={e => setPrice(e.target.value)} /></div>
        </div>
        <Button onClick={add} disabled={saving}>Add price change</Button>
      </DialogContent>
    </Dialog>
  );
}
