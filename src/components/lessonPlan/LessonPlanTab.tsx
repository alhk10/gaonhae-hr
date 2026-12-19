import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatDate } from '@/utils/dateFormat';
import { toIsoDate } from '@/utils/attendanceWeek';
import { termWeeks, weekOfDate } from '@/utils/lessonPlanWeeks';
import { deleteLessonPlan, getLessonPlans, saveLessonPlan, type LessonPlan } from '@/services/lessonPlanService';
import LessonPlanDialog from './LessonPlanDialog';

interface Props { lockedBranchId?: string | undefined; branches: { id: string; name: string }[]; canEdit: boolean }

const LessonPlanTab: React.FC<Props> = ({ lockedBranchId, branches, canEdit }) => {
  const qc = useQueryClient();
  const [pickedBranch, setPickedBranch] = useState('');
  const branchId = lockedBranchId || pickedBranch || branches[0]?.id || '';
  const key = ['access-lesson-plans', branchId];
  const { data, isLoading, error } = useQuery({ queryKey: key, queryFn: () => getLessonPlans(branchId), enabled: !!branchId });
  const terms = data?.terms || [];
  const today = toIsoDate(new Date());
  const [termId, setTermId] = useState('');
  const [week, setWeek] = useState(1);
  const [editing, setEditing] = useState<LessonPlan | null>(null);
  const [deleting, setDeleting] = useState<LessonPlan | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  useEffect(() => {
    if (!terms.length || terms.some((t) => t.id === termId)) return;
    const cur = terms.find((t) => today >= t.start_date && today <= t.end_date)
      || terms.find((t) => t.start_date > today) || terms[terms.length - 1];
    setTermId(cur!.id);
    setWeek(weekOfDate(termWeeks(cur!.start_date, cur!.end_date, cur!.breaks, cur!.total_weeks), today));
  }, [terms, termId, today]);

  const term = terms.find((t) => t.id === termId);
  const weeks = useMemo(() => (term ? termWeeks(term.start_date, term.end_date, term.breaks, term.total_weeks) : []), [term]);
  const wk = weeks.find((w) => w.week === week) || weeks[0];
  const plans = (data?.plans || []).filter((p) => p.term_id === termId && p.week_number === wk?.week);
  const prevPlans = (data?.plans || []).filter((p) => p.term_id === termId && p.week_number === (wk?.week || 0) - 1);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const save = async (p: LessonPlan) => { await saveLessonPlan(branchId, p); toast.success('Lesson plan saved'); refresh(); };
  const copyPrev = async () => {
    try {
      for (const p of prevPlans) await saveLessonPlan(branchId, { ...p, id: undefined, week_number: wk!.week });
      toast.success(`Copied ${prevPlans.length} plan(s) from week ${wk!.week - 1}`); refresh();
    } catch (e: any) { toast.error(e.message); }
  };
  const doDelete = async () => {
    if (!deleting?.id) return;
    try { await deleteLessonPlan(deleting.id); toast.success('Lesson plan deleted'); refresh(); }
    catch (e: any) { toast.error(e.message); }
    finally { setDeleting(null); }
  };

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="p-3 flex flex-wrap gap-2 items-center">
          {!lockedBranchId && branches.length > 1 && (
            <Select value={branchId} onValueChange={(v) => { setPickedBranch(v); setTermId(''); }}>
              <SelectTrigger className="h-8 w-44" aria-label="Branch"><SelectValue /></SelectTrigger>
              <SelectContent>{branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Select value={termId} onValueChange={(v) => { setTermId(v); setWeek(1); }}>
            <SelectTrigger className="h-8 w-44" aria-label="Term"><SelectValue placeholder="Select term" /></SelectTrigger>
            <SelectContent>{terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
          </Select>
          {wk && (
            <div className="flex items-center gap-1">
              <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Previous week" disabled={wk.week <= 1} onClick={() => setWeek(wk.week - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="text-sm font-medium px-1">Week {wk.week} · {formatDate(wk.start)} – {formatDate(wk.end)}</span>
              <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Next week" disabled={wk.week >= weeks.length} onClick={() => setWeek(wk.week + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          )}
          {canEdit && wk && (
            <div className="flex gap-2 ml-auto">
              {prevPlans.length > 0 && <Button size="sm" variant="outline" onClick={copyPrev}><Copy className="h-4 w-4 mr-1" />Copy from previous week</Button>}
              <Button size="sm" onClick={() => setEditing({ term_id: termId, week_number: wk.week, title: '', notes: null, activities: [] })}><Plus className="h-4 w-4 mr-1" />Add plan</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {data && !terms.length && <p className="text-sm text-muted-foreground">No terms set up for this branch yet.</p>}
      {wk && !plans.length && <p className="text-sm text-muted-foreground">No lesson plans for this week yet.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {plans.map((p) => {
          const total = p.activities.reduce((s, a) => s + (a.duration_minutes || 0), 0);
          return (
            <Card key={p.id}>
              <CardHeader className="p-3 pb-1 flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="text-base break-words">{p.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">{total} min total</p>
                </div>
                {canEdit && (
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Edit ${p.title}`} onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={`Delete ${p.title}`} onClick={() => setDeleting(p)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="p-3 pt-1 space-y-2">
                {p.notes && <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">{p.notes}</p>}
                {p.activities.map((a, i) => (
                  <div key={a.id || i} className="flex gap-2 items-start border-t pt-2 first:border-t-0 first:pt-0">
                    <span className="text-xs font-semibold w-14 shrink-0">{a.duration_minutes} min</span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-sm break-words">{a.title || '—'}</p>
                      {a.description && <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">{a.description}</p>}
                      {a.link_url && <a href={a.link_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary inline-flex items-center gap-1 break-all"><ExternalLink className="h-3 w-3 shrink-0" />{a.link_url}</a>}
                    </div>
                    {a.image_url && <button type="button" onClick={() => setZoom(a.image_url)} aria-label="View image"><img src={a.image_url} alt="" className="h-14 w-14 rounded object-cover border" /></button>}
                  </div>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <LessonPlanDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} initial={editing} onSave={save} />
      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-3xl p-2">{zoom && <img src={zoom} alt="" className="w-full h-auto max-h-[80vh] object-contain" />}</DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete lesson plan?</AlertDialogTitle>
            <AlertDialogDescription>"{deleting?.title}" and its activities will be removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={doDelete}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default LessonPlanTab;
