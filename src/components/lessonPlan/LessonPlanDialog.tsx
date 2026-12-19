import { loose } from "@/lib/legacyTypes";
import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { uploadLessonPlanImage, type LessonActivity, type LessonPlan } from '@/services/lessonPlanService';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: LessonPlan | null;
  onSave: (plan: LessonPlan) => Promise<void>;
}

const blankActivity = (): LessonActivity => ({ duration_minutes: 10, title: '', image_url: null, link_url: null, description: null });

const LessonPlanDialog: React.FC<Props> = ({ open, onOpenChange, initial, onSave }) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<LessonActivity[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !initial) return;
    setTitle(initial.title);
    setNotes(initial.notes || '');
    setRows(initial.activities.length ? initial.activities.map((a) => ({ ...a })) : [blankActivity()]);
  }, [open, initial]);

  const patch = (i: number, p: Partial<LessonActivity>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: number) => setRows((r) => {
    const j = i + d; if (j < 0 || j >= r.length) return r;
    const c = [...r]; [c[i], c[j]] = [c[j]!, c[i]!]; return c;
  });
  const total = rows.reduce((s, r) => s + (Number(r.duration_minutes) || 0), 0);

  const upload = async (i: number, f?: File | null) => {
    if (!f) return;
    setUploading(i);
    try { patch(i, { image_url: await uploadLessonPlanImage(f) }); }
    catch (e: any) { toast.error(e.message); }
    finally { setUploading(null); }
  };

  const submit = async () => {
    if (!title.trim()) return toast.error('Please enter a plan title');
    const bad = rows.find((r) => r.link_url && !/^https?:\/\//i.test(r.link_url.trim()));
    if (bad) return toast.error('Links must start with http:// or https://');
    setSaving(true);
    try {
      await onSave({ ...initial!, title: title.trim(), notes: notes.trim() || null,
        activities: rows.filter((r) => r.title.trim() || r.description?.trim() || r.image_url || r.link_url) });
      onOpenChange(false);
    } catch (e: any) { toast.error(e.message || 'Could not save plan'); }
    finally { setSaving(false); }
  return undefined;
};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{initial?.id ? 'Edit lesson plan' : 'Add lesson plan'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="lp-title">Plan title</Label>
            <Input id="lp-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Beginners class" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lp-notes">Notes</Label>
            <Textarea id="lp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Activities</Label>
              <span className="text-xs text-muted-foreground">Total {total} min</span>
            </div>
            {rows.map((r, i) => (
              <div key={i} className="rounded-md border p-2 space-y-2" data-testid="lp-activity-row">
                <div className="flex gap-2 items-end">
                  <div className="w-20 space-y-1">
                    <Label className="text-[11px]" htmlFor={`lp-dur-${i}`}>Minutes</Label>
                    <Input id={`lp-dur-${i}`} type="number" min={0} className="h-8" value={r.duration_minutes}
                      onChange={(e) => patch(i, { duration_minutes: Math.max(0, parseInt(e.target.value || '0', 10)) })} />
                  </div>
                  <div className="flex-1 space-y-1">
                    <Label className="text-[11px]" htmlFor={`lp-act-${i}`}>Activity</Label>
                    <Input id={`lp-act-${i}`} className="h-8" value={r.title} onChange={(e) => patch(i, { title: e.target.value })} placeholder="e.g. Warm up" />
                  </div>
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label="Remove activity" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                </div>
                <Textarea rows={2} className="text-sm min-h-[56px]" placeholder="Description (optional)" aria-label={`Description ${i + 1}`} value={r.description || ''} onChange={(e) => patch(i, { description: e.target.value || null })} />
                <div className="flex flex-wrap gap-2 items-center">
                  <Input className="h-8 flex-1 min-w-[180px]" placeholder="Link (https://…)" aria-label={`Link ${i + 1}`} value={r.link_url || ''} onChange={(e) => patch(i, { link_url: e.target.value || null })} />
                  {r.image_url ? (
                    <div className="relative">
                      <img src={r.image_url} alt="" className="h-12 w-12 rounded object-cover border" />
                      <button type="button" aria-label="Remove image" className="absolute -top-1 -right-1 rounded-full bg-background border" onClick={() => patch(i, { image_url: null })}><X className="h-3 w-3" /></button>
                    </div>
                  ) : (
                    <label className="inline-flex items-center gap-1 h-8 px-2 rounded-md border text-xs cursor-pointer">
                      <ImagePlus className="h-4 w-4" />{uploading === i ? 'Uploading…' : 'Image'}
                      <input type="file" accept="image/*" className="hidden" disabled={uploading !== null}
                        onChange={(e) => { void upload(i, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setRows((r) => [...r, blankActivity()])}><Plus className="h-4 w-4 mr-1" />Add activity</Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={saving || uploading !== null}>{saving ? 'Saving…' : 'Save plan'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default LessonPlanDialog;
