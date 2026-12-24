/**
 * Merge Students dialog for the /access Students tab.
 * Scan finds likely duplicates; Search & pick lets staff choose any records by hand
 * (misspelled names, wrong birth dates). Either way staff review what will be
 * combined and send a merge request for superadmin approval.
 */
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Loader2, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { formatDate } from '@/utils/dateFormat';
import { getPendingStudentMergeRequests, mergeAlreadyRequested } from '@/services/studentMergeRequestService';
import {
  findDuplicateStudentsPublic,
  previewStudentMerge,
  requestStudentMerge,
  searchStudentsForMerge,
  type PublicDuplicateGroup,
} from '@/services/studentDirectoryService';
import {
  buildMergeOverrides, mergeCountSummary, mergeFieldOptions, type MergeFieldKey,
} from '@/utils/studentMergeFields';

const REASON_LABEL: Record<string, string> = {
  name: 'Same name',
  phone: 'Same mobile',
  email: 'Same email',
  dob_name: 'Same birth date + name',
  similar_name: 'Similar name',
  manual: 'Picked by hand',
};
const DETAIL_LABEL: Record<string, string> = {
  same_dob: 'same birth date',
  dob_near: 'birth date one digit apart or day and month swapped',
  same_contact: 'same mobile or email',
  name_only: 'name only',
};
const CRITERIA = ['name', 'phone', 'email', 'dob_name', 'similar_name'] as const;

type Row = PublicDuplicateGroup['students'][number] | any;
interface ReviewTarget { key: string; rows: Row[]; source: 'scan' | 'manual'; reason: string; detail?: string | null | undefined }

/** DD/MM/YYYY typed by staff, as yyyy-MM-dd; null when incomplete or impossible. */
const parseDob = (text: string): string | null => {
  const m = text.trim().match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

const showValue = (key: string, v: string | null) => (key === 'date_of_birth' && v ? formatDate(v) : v || '—');

const RecordTable: React.FC<{
  rows: Row[];
  first: 'keep' | 'tick' | 'remove';
  groupName?: string | undefined;
  keepId?: string | undefined;
  onKeep?: ((id: string) => void) | undefined;
  ticked?: Set<string> | undefined;
  onTick?: ((row: Row, on: boolean) => void) | undefined;
  onRemove?: ((id: string) => void) | undefined;
  disabled?: boolean | undefined;
}> = ({ rows, first, groupName, keepId, onKeep, ticked, onTick, onRemove, disabled }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-[11px]">
      <thead className="text-muted-foreground border-b">
        <tr className="text-left">
          <th className="py-1 pr-2">{first === 'keep' ? 'Keep' : first === 'tick' ? 'Pick' : ''}</th>
          <th className="py-1 pr-2">Name</th>
          <th className="py-1 pr-2">Mobile</th>
          <th className="py-1 pr-2">Email</th>
          <th className="py-1 pr-2">DOB</th>
          <th className="py-1 pr-2">Belt</th>
          <th className="py-1 pr-2">Branch</th>
          <th className="py-1 pr-2">Status</th>
          <th className="py-1 pr-2">Last activity</th>
          <th className="py-1 pr-2" title="Invoices">Inv</th>
          <th className="py-1 pr-2" title="Lessons attended or absent">Att</th>
          <th className="py-1 pr-2" title="Grading registrations">Grd</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => {
          const isKeep = first === 'keep' && keepId === s.student_id;
          const label = `${s.first_name || ''} ${s.last_name || ''}`.trim();
          return (
            <tr key={s.student_id} className={`border-b ${isKeep ? 'bg-primary/5' : ''}`}>
              <td className="py-1 pr-2">
                {first === 'keep' && (
                  <input type="radio" name={`keep-${groupName}`} aria-label={`Keep ${label} ${s.student_number || ''}`}
                    checked={isKeep} disabled={disabled} onChange={() => onKeep?.(s.student_id)} />
                )}
                {first === 'tick' && (
                  <Checkbox aria-label={`Pick ${label} ${s.student_number || ''}`} checked={!!ticked?.has(s.student_id)}
                    onCheckedChange={(v) => onTick?.(s, !!v)} />
                )}
                {first === 'remove' && onRemove && (
                  <button type="button" aria-label={`Remove ${label} ${s.student_number || ''} from selection`}
                    className="text-muted-foreground hover:text-destructive" onClick={() => onRemove?.(s.student_id)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </td>
              <td className="py-1 pr-2 font-medium uppercase whitespace-nowrap">
                {label}
                <div className="text-[10px] text-muted-foreground normal-case">{s.student_number || ''}</div>
              </td>
              <td className="py-1 pr-2 whitespace-nowrap">{s.phone || '—'}</td>
              <td className="py-1 pr-2 break-all">{s.email || '—'}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{s.date_of_birth ? formatDate(s.date_of_birth) : '—'}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{s.current_belt || '—'}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{s.branch_id || '—'}</td>
              <td className="py-1 pr-2">{s.status || '—'}</td>
              <td className="py-1 pr-2 whitespace-nowrap">{s.last_activity_at ? formatDate(s.last_activity_at) : '—'}</td>
              <td className="py-1 pr-2">{s.invoices_count}</td>
              <td className="py-1 pr-2">{s.attendance_count}</td>
              <td className="py-1 pr-2">{s.grading_count}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Step 2: choose the record to keep and the correct details, see what will be combined, send. */
const MergeReview: React.FC<{
  target: ReviewTarget;
  actor: string;
  onBack: () => void;
  onSent: (key: string) => void;
}> = ({ target, actor, onBack, onSent }) => {
  const { rows } = target;
  const [keepId, setKeepId] = useState<string>(rows[0].student_id);
  const [picked, setPicked] = useState<Partial<Record<MergeFieldKey, string>>>({});
  const [sending, setSending] = useState(false);
  const dropIds = useMemo(() => rows.filter((r) => r.student_id !== keepId).map((r) => r.student_id), [rows, keepId]);

  const preview = useQuery({
    queryKey: ['student-merge-preview', keepId, dropIds.join(',')],
    queryFn: () => previewStudentMerge(keepId, dropIds),
    retry: false,
    staleTime: 0,
  });
  const suggestedBelt = preview.data?.suggested_belt || null;
  const choices = useMemo(() => mergeFieldOptions(rows, keepId, suggestedBelt), [rows, keepId, suggestedBelt]);
  const valueOf = (key: MergeFieldKey, keepValue: string | null, options: string[]) => {
    const p = picked[key];
    if (p && options.includes(p)) return p;
    if (key === 'current_belt' && suggestedBelt && options.includes(suggestedBelt)) return suggestedBelt;
    return keepValue ?? options[0];
  };
  const counts = mergeCountSummary(preview.data?.counts);

  const send = async () => {
    const chosen: Partial<Record<MergeFieldKey, string>> = {};
    choices.forEach((c) => { chosen[c.key] = valueOf(c.key, c.keepValue, c.options)!; });
    setSending(true);
    try {
      await requestStudentMerge(keepId, dropIds, actor, {
        source: target.source,
        match_reason: target.reason,
        detail: target.detail || null,
        students: rows,
        keep_id: keepId,
        overrides: buildMergeOverrides(choices, chosen),
      });
      toast.success('Merge request sent for superadmin approval');
      onSent(target.key);
    } catch (e: any) {
      toast.error(e?.message || 'Could not send the merge request');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      <Button size="sm" variant="ghost" className="h-7 px-1 text-xs" onClick={onBack}>
        <ArrowLeft className="h-3.5 w-3.5 mr-1" />Back to list
      </Button>

      <div className="rounded-md border p-2">
        <p className="text-xs font-medium mb-1">1. Which record stays?</p>
        <RecordTable rows={rows} first="keep" groupName="review" keepId={keepId} onKeep={setKeepId} disabled={sending} />
      </div>

      <div className="rounded-md border p-2">
        <p className="text-xs font-medium mb-1">2. Which details are correct?</p>
        {choices.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">The records agree on name, birth date, belt, branch, mobile and email. Blanks are filled in automatically.</p>
        ) : (
          <div className="space-y-1.5">
            {choices.map((c) => {
              const current = valueOf(c.key, c.keepValue, c.options);
              return (
                <div key={c.key} role="radiogroup" aria-label={c.label} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span className="w-20 shrink-0 text-muted-foreground">{c.label}</span>
                  {c.options.map((o) => (
                    <label key={o} className={`flex items-center gap-1 rounded border px-1.5 py-0.5 cursor-pointer ${current === o ? 'border-primary bg-primary/5 font-medium' : ''}`}>
                      <input type="radio" name={`field-${c.key}`} checked={current === o} disabled={sending}
                        onChange={() => setPicked((p) => ({ ...p, [c.key]: o }))} />
                      {showValue(c.key, o)}
                      {c.key === 'current_belt' && o === suggestedBelt && <span className="text-muted-foreground font-normal">(latest passed grading)</span>}
                    </label>
                  ))}
                </div>
              );
            })}
            <p className="text-[10px] text-muted-foreground">A mobile or email that is not chosen is kept as an alternate contact.</p>
          </div>
        )}
      </div>

      <div className="rounded-md border p-2 space-y-1">
        <p className="text-xs font-medium">3. What will be combined</p>
        {preview.isLoading && <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />Checking the records…</p>}
        {preview.isError && <p className="text-[11px] text-destructive">Could not check the records: {(preview.error as any)?.message}</p>}
        {preview.data && (
          <>
            <p className="text-[11px]">
              {counts.length ? <>Moves to the kept record: {counts.join(', ')}.</> : 'The other record has nothing linked to it; it will simply be removed.'}
            </p>
            {preview.data.overlaps.map((o, i) => <p key={`o${i}`} className="text-[11px] text-amber-700">{o.text}</p>)}
            {preview.data.warnings.map((w, i) => (
              <p key={`w${i}`} className="text-[11px] text-destructive flex items-start gap-1"><AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />{w.text}</p>
            ))}
          </>
        )}
      </div>

      <div className="flex justify-end">
        <Button size="sm" variant="destructive" className="h-8 text-xs" disabled={sending || preview.isLoading || dropIds.length === 0} onClick={send}>
          {sending && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Request merge
        </Button>
      </div>
    </div>
  );
};

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  actor: string;
}

const MergeStudentsDialog: React.FC<Props> = ({ open, onOpenChange, actor }) => {
  const [tab, setTab] = useState<'scan' | 'manual'>('scan');
  const [criteria, setCriteria] = useState({ name: true, phone: true, email: true, dob_name: true, similar_name: true });
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<PublicDuplicateGroup[]>([]);
  const [scanned, setScanned] = useState(false);
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [review, setReview] = useState<ReviewTarget | null>(null);

  const [queryText, setQueryText] = useState('');
  const [dobText, setDobText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState<{ q: string; dob: string | null } | null>(null);
  const [selected, setSelected] = useState<Row[]>([]);
  const selectedIds = useMemo(() => new Set<string>(selected.map((s) => s.student_id)), [selected]);

  const search = useQuery({
    queryKey: ['student-merge-search', submittedSearch?.q, submittedSearch?.dob],
    queryFn: () => searchStudentsForMerge(submittedSearch!.q, submittedSearch!.dob),
    enabled: !!submittedSearch,
    retry: false,
  });

  // A sent request stays marked after rescanning, reopening or on another device.
  const pending = useQuery({ queryKey: ['pending-student-merge-requests'], queryFn: getPendingStudentMergeRequests, enabled: open, retry: false });
  const awaitingApproval = (g: PublicDuplicateGroup) => !!submitted[g.group_key] || mergeAlreadyRequested(g.students.map((s) => s.student_id), pending.data ?? []);

  const scan = async () => {
    setLoading(true);
    try {
      const result = await findDuplicateStudentsPublic(criteria);
      setGroups(result);
      setScanned(true);
      setSubmitted({});
      void pending.refetch();
      toast.success(`Found ${result.length} possible duplicate group${result.length === 1 ? '' : 's'}`);
    } catch (e: any) {
      toast.error(e?.message || 'Scan failed');
    } finally {
      setLoading(false);
    }
  };

  const runSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const dob = dobText.trim() ? parseDob(dobText) : null;
    if (dobText.trim() && !dob) { toast.error('Enter the birth date as DD/MM/YYYY'); return; }
    if (queryText.trim().length < 2 && !dob) { toast.error('Type at least 2 letters, or a birth date'); return; }
    setSubmittedSearch({ q: queryText.trim(), dob });
  };

  const tick = (row: Row, on: boolean) =>
    setSelected((prev) => (on ? (prev.some((p) => p.student_id === row.student_id) ? prev : [...prev, row]) : prev.filter((p) => p.student_id !== row.student_id)));

  const onSent = (key: string) => {
    if (review?.source === 'scan') setSubmitted((p) => ({ ...p, [key]: true }));
    else setSelected([]);
    setReview(null);
    void pending.refetch();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[96vw] sm:max-w-4xl top-[4%] translate-y-0 max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Merge Students</DialogTitle>
          <DialogDescription className="text-xs">
            Everything on the other record — invoices, payments, gradings and results, lessons, credits — moves to the record you keep.
            Merging is done only after a superadmin approves, because it cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {review ? (
          <MergeReview key={review.key} target={review} actor={actor} onBack={() => setReview(null)} onSent={onSent} />
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'scan' | 'manual')}>
            <TabsList className="h-8">
              <TabsTrigger value="scan" className="text-xs">Scan</TabsTrigger>
              <TabsTrigger value="manual" className="text-xs">Search &amp; pick</TabsTrigger>
            </TabsList>

            <TabsContent value="scan" className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                {CRITERIA.map((k) => (
                  <label key={k} className="flex items-center gap-1.5 text-xs">
                    <Checkbox checked={criteria[k]} onCheckedChange={(v) => setCriteria((c) => ({ ...c, [k]: !!v }))} />
                    {REASON_LABEL[k]}
                  </label>
                ))}
                <Button size="sm" className="ml-auto h-8" onClick={scan} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}
                  Scan
                </Button>
              </div>

              {!loading && groups.length === 0 && (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {scanned ? 'No possible duplicates found. Try Search & pick to choose records yourself.' : 'Click Scan to look for duplicate student records.'}
                </div>
              )}

              {groups.map((g) => {
                const done = awaitingApproval(g);
                return (
                  <div key={g.group_key} className="rounded-md border p-2">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="text-[11px]">{REASON_LABEL[g.match_reason] || g.match_reason}</Badge>
                        {g.detail && <span className="text-[11px] text-muted-foreground">{DETAIL_LABEL[g.detail] || g.detail}</span>}
                        <span className="text-[11px] text-muted-foreground">{g.students.length} records</span>
                      </div>
                      <Button size="sm" className="h-7 text-xs" variant={done ? 'outline' : 'destructive'} disabled={done}
                        onClick={() => setReview({ key: g.group_key, rows: g.students, source: 'scan', reason: g.match_reason, detail: g.detail })}>
                        {done ? 'Awaiting approval' : 'Review merge'}
                      </Button>
                    </div>
                    <RecordTable rows={g.students} first="remove" />
                  </div>
                );
              })}
            </TabsContent>

            <TabsContent value="manual" className="space-y-3">
              <form onSubmit={runSearch} className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[180px]">
                  <label htmlFor="merge-search" className="text-[11px] text-muted-foreground">Name, student number, mobile or email</label>
                  <Input id="merge-search" className="h-8 text-xs" value={queryText} onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Spelling does not have to be exact" />
                </div>
                <div className="w-36">
                  <label htmlFor="merge-dob" className="text-[11px] text-muted-foreground">Birth date (optional)</label>
                  <Input id="merge-dob" className="h-8 text-xs" inputMode="numeric" value={dobText} onChange={(e) => setDobText(e.target.value)} placeholder="DD/MM/YYYY" />
                </div>
                <Button type="submit" size="sm" className="h-8" disabled={search.isFetching}>
                  {search.isFetching ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Search className="h-4 w-4 mr-1" />}
                  Search
                </Button>
              </form>

              {selected.length > 0 && (
                <div className="rounded-md border border-primary/40 p-2">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-xs font-medium">Selected ({selected.length})</p>
                    <Button size="sm" variant="destructive" className="h-7 text-xs" disabled={selected.length < 2}
                      onClick={() => setReview({ key: `manual:${selected.map((s) => s.student_id).join(',')}`, rows: selected, source: 'manual', reason: 'manual' })}>
                      Review merge
                    </Button>
                  </div>
                  <RecordTable rows={selected} first="remove" onRemove={(id) => setSelected((p) => p.filter((s) => s.student_id !== id))} />
                  {selected.length < 2 && <p className="text-[11px] text-muted-foreground mt-1">Pick at least one more record. You can search again; your selection stays.</p>}
                </div>
              )}

              {search.isError && <p className="text-xs text-destructive">{(search.error as any)?.message || 'Search failed'}</p>}
              {!submittedSearch && selected.length === 0 && (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Search for each record, tick it, then search again for the other one. Misspelled names and a wrong birth date are still found.
                </div>
              )}
              {search.data && (search.data.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No students found. Try part of the name, the mobile number or the email.</p>
              ) : (
                <div className="rounded-md border p-2">
                  <p className="text-[11px] text-muted-foreground mb-1">{search.data.length} result{search.data.length === 1 ? '' : 's'}, closest first</p>
                  <RecordTable rows={search.data} first="tick" ticked={selectedIds} onTick={tick} />
                </div>
              ))}
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default MergeStudentsDialog;
