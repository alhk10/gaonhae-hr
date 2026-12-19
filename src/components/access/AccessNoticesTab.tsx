import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { accessPassword } from '@/utils/accessBranchScope';
import { uploadLimitedEditionImage } from '@/services/limitedEditionService';
import { formatDate } from '@/utils/dateFormat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Plus, Pencil, Trash2, Link as LinkIcon, ArrowUp, ArrowDown } from 'lucide-react';

interface Branch { id: string; name: string }
type Notice = Record<string, any>;

const empty = { id: '', subject: '', content: '', image_url: '', link: '', delete_on: '', target_branches: [] as string[], payment_product_id: '', payment_variant: '', payment_amount: '' };

export default function AccessNoticesTab({ branches }: { branches: Branch[] }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<typeof empty | null>(null);
  const [allBranches, setAllBranches] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const { data: notices = [] } = useQuery({
    queryKey: ['access-notices'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('access_notices_list' as any, { p_password: accessPassword() });
      if (error) throw error;
      return (data || []) as Notice[];
    },
  });
  const { data: products = [] } = useQuery({
    queryKey: ['notice-products'],
    queryFn: async () => {
      const { data } = await supabase.from('products').select('id, name, price:base_price').eq('is_active', true).order('name');
      return (data || []) as { id: string; name: string; price: number }[];
    },
  });
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name || id;
  const productName = (id: string) => products.find((p) => p.id === id)?.name || 'Product';
  const refresh = () => qc.invalidateQueries({ queryKey: ['access-notices'] });

  const openForm = (n?: Notice) => {
    if (n) {
      setForm({ ...empty, ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v ?? ''])), target_branches: n["target_branches"] || [], payment_amount: n["payment_amount"] != null ? String(n["payment_amount"]) : '' } as any);
      setAllBranches(!n["target_branches"]?.length);
    } else { setForm({ ...empty }); setAllBranches(true); }
    setProductSearch('');
  };

  const save = async () => {
    if (!form) return;
    if (!form.subject.trim()) { toast({ title: 'Subject is required', variant: 'destructive' }); return; }
    if (!allBranches && form.target_branches.length === 0) { toast({ title: 'Pick at least one branch', variant: 'destructive' }); return; }
    setBusy(true);
    const { error } = await supabase.rpc('access_notice_upsert' as any, { p_password: accessPassword(), p_row: { ...form, target_branches: allBranches ? [] : form.target_branches } });
    setBusy(false);
    if (error) { toast({ title: 'Could not save notice', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Notice saved' });
    setForm(null); refresh();
  };

  const move = (i: number, dir: number) => {
    const ids = notices.map((x) => x["id"]);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    call('access_notice_reorder', { p_ids: ids });
  };
  const call = async (fn: string, args: object) => {
    const { error } = await supabase.rpc(fn as any, { p_password: accessPassword(), ...args });
    if (error) toast({ title: 'Action failed', description: error.message, variant: 'destructive' }); else refresh();
  };

  const filteredProducts = products.filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase())).slice(0, 30);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Notices</h2>
        <Button size="sm" onClick={() => openForm()}><Plus className="h-4 w-4 mr-1" />Add Notice</Button>
      </div>
      {notices.length === 0 && <p className="text-sm text-muted-foreground">No notices yet.</p>}
      {notices.map((n, i) => (
        <Card key={n["id"]} className={n["is_active"] ? '' : 'opacity-50'}>
          <CardContent className="p-3 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium break-words">{n["subject"]}</p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {!n["is_active"] && <Badge variant="secondary">Disabled</Badge>}
                  {n["target_branches"]?.length ? n["target_branches"].map((b: string) => <Badge key={b} variant="outline">{branchName(b)}</Badge>) : <Badge variant="outline">All branches</Badge>}
                  {n["payment_product_id"] && <Badge>{productName(n["payment_product_id"])}{n["payment_amount"] != null ? ` · $${Number(n["payment_amount"]).toFixed(2)}` : ''}</Badge>}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Created {formatDate(n["created_at"])}{n["delete_on"] ? ` · deletes on ${formatDate(n["delete_on"])}` : ''}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={i === notices.length - 1} aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Switch checked={n["is_active"]} onCheckedChange={(v) => call('access_notice_set_active', { p_id: n["id"], p_active: v })} aria-label="Active" />
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openForm(n)} aria-label="Edit notice"><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Delete notice" onClick={() => confirm('Delete this notice?') && call('access_notice_delete', { p_id: n["id"] })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? 'Edit Notice' : 'Add Notice'}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-3">
              <div><Label htmlFor="n-subject">Subject *</Label><Input id="n-subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
              <div>
                <Label>Image</Label>
                {form.image_url && <img src={form.image_url} alt="" className="max-w-full rounded mb-1" />}
                <Input type="file" accept="image/*" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  try { const url = await uploadLimitedEditionImage(f); setForm((p) => p && { ...p, image_url: url }); } catch (err: any) { toast({ title: err.message, variant: 'destructive' }); }
                }} />
              </div>
              <div><Label htmlFor="n-content">Content</Label><Textarea id="n-content" rows={5} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></div>
              <div><Label htmlFor="n-link">Link</Label><Input id="n-link" placeholder="https://..." value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} /></div>
              <div><Label htmlFor="n-del">Delete notice on</Label><Input id="n-del" type="date" value={form.delete_on} onChange={(e) => setForm({ ...form, delete_on: e.target.value })} /></div>
              <div className="space-y-2">
                <div className="flex items-center gap-2"><Switch id="n-all" checked={allBranches} onCheckedChange={setAllBranches} /><Label htmlFor="n-all">All branches</Label></div>
                {!allBranches && (
                  <div className="grid grid-cols-2 gap-1">
                    {branches.map((b) => (
                      <label key={b.id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={form.target_branches.includes(b.id)} onCheckedChange={(v) => setForm({ ...form, target_branches: v ? [...form.target_branches, b.id] : form.target_branches.filter((x) => x !== b.id) })} />
                        {b.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-1 border rounded p-2">
                <Label className="flex items-center gap-1"><LinkIcon className="h-3 w-3" />Link to product/service (optional)</Label>
                {form.payment_product_id ? (
                  <div className="flex items-center justify-between text-sm">
                    <span>{productName(form.payment_product_id)}</span>
                    <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, payment_product_id: '', payment_variant: '', payment_amount: '' })}>Remove</Button>
                  </div>
                ) : (
                  <>
                    <Input placeholder="Search products..." value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
                    {productSearch && (
                      <div className="max-h-40 overflow-y-auto border rounded">
                        {filteredProducts.map((p) => (
                          <button key={p.id} type="button" className="w-full text-left text-sm px-2 py-1 hover:bg-muted" onClick={() => setForm({ ...form, payment_product_id: p.id, payment_amount: String(p.price ?? '') })}>
                            {p.name} <span className="text-muted-foreground">${Number(p.price || 0).toFixed(2)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {form.payment_product_id && (
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label htmlFor="n-var">Variant</Label><Input id="n-var" placeholder="e.g. Red / L" value={form.payment_variant} onChange={(e) => setForm({ ...form, payment_variant: e.target.value })} /></div>
                    <div><Label htmlFor="n-amt">Amount</Label><Input id="n-amt" type="number" step="0.01" value={form.payment_amount} onChange={(e) => setForm({ ...form, payment_amount: e.target.value })} /></div>
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={save} disabled={busy}>{form?.id ? 'Save' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
