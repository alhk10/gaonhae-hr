import React, { useMemo, useState } from 'react';
import { useReadyForGradingToggle } from '@/components/grading/useReadyForGradingToggle';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Settings, UserPlus, X, Check, Ban, Clock, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { formatDate } from '@/utils/dateFormat';
import { PayBadgeView, useInvoiceDues } from '@/components/common/PayBadges';
import { termPayBadge, unpaidInvoiceBadge } from '@/utils/paymentBadges';
import { dayTotals, copyCandidates, isUnpaidTerm, addDays, classColor, classColorTint, classColorVar, mondayOf, parseIsoDate, toIsoDate, visibleDays, previousSessionDate, WEEKDAY_LABELS } from '@/utils/attendanceWeek';
import { getAttendanceSettings } from '@/services/lessonBookingService';
import {
  addStudentToSlot, getAttendanceWeek, markBooking, removeBooking, reviewBookingRequest, searchAttendanceStudents,
  setReadyForGrading, type LessonBooking, type TimetableSlot,
} from '@/services/lessonBookingService';
import { gradingBadgeState } from '@/utils/gradingReady';
import { adjacentAttendanceTerm } from '@/utils/attendanceTerm';
import AttendanceSettingsDialog from './AttendanceSettingsDialog';
import ProgressCardDialog from './ProgressCardDialog';
import { calendarTermSetting, muteUnpaidSetting, progressSettings, listProgressCards, getProgressReport } from '@/services/progressCardService';
import { termLabelOf } from '@/utils/progressCard';
import { buildProgressReportPdf } from '@/utils/progressCardPdf';
import { FileText } from 'lucide-react';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import StudentNameButton from '@/components/grading-list/StudentNameButton';
import MembershipBadge from '@/components/grading-list/MembershipBadge';
import { listMemberships, membershipIsPaid } from '@/services/membershipService';
import ConversionDialog from '@/components/conversion/ConversionDialog';
import { getConversionStatus, getGradingRecords, type ConversionStatus } from '@/services/certificateService';
import { checkConversionEligibility, conversionDue, formatRankWithPoom } from '@/utils/danConversion';

interface Props {
  lockedBranchId?: string | undefined;
  branches: { id: string; name: string }[];
  canEdit: boolean;
  /** Read-only attendance password: no edits, no student profiles, Report only. */
  viewOnly?: boolean | undefined;
}

const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '');

const slotMeta = (s: TimetableSlot) => {
  const parts: string[] = [];
  if (s.class_type) parts.push(s.class_type);
  if (s.age_from != null || s.age_to != null) parts.push(`Age ${s.age_from ?? '?'}–${s.age_to ?? '+'}`);
  if (s.belt_levels && s.belt_levels.length > 0) parts.push(s.belt_levels.join(', '));
  if (s.instructor_name) parts.push(s.instructor_name);
  return parts.join(' · ');
};

const AddStudentButton: React.FC<{
  branchId: string; date: string; disabled?: boolean | undefined;
  onPick: (s: { id: string; name: string; unpaid?: boolean | undefined }) => void;
}> = ({ branchId, date, disabled, onPick }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { data: options = [], isFetching } = useQuery({
    queryKey: ['attendance-students', branchId, date, search],
    queryFn: () => searchAttendanceStudents(branchId, search, date),
    enabled: open,
    staleTime: 15_000,
  });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={disabled}>
          <UserPlus className="mr-1 h-3.5 w-3.5" /> Add student
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,22rem)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search student name" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>{isFetching ? 'Searching…' : 'No students found'}</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.id}
                  value={o.id}
                  onSelect={() => { setOpen(false); setSearch(''); onPick({ id: o.id, name: o.name, unpaid: isUnpaidTerm({ term_payment: o.term_payment, student_status: o.status }) }); }}
                  className="flex flex-wrap items-center justify-between gap-1 text-xs"
                >
                  <span className="font-medium">{o.name}</span>
                  <span className="text-muted-foreground">
                    {o.current_belt || 'No belt'} · {o.unlimited ? 'Unlimited' : `${o.available} lesson${o.available === 1 ? '' : 's'} left`}
                    {o.status === 'trial' ? ' · Trial' : ''}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

const AttendanceTab: React.FC<Props> = ({ lockedBranchId, branches, canEdit, viewOnly = false }) => {
  const qc = useQueryClient();
  const { toggleReady, dialog: readyDialog } = useReadyForGradingToggle();
  const [pickedBranch, setPickedBranch] = useState<string>('');
  const branchId = lockedBranchId || pickedBranch || branches[0]?.id || '';
  const [day, setDay] = useState<Date>(() => new Date());
  const monday = mondayOf(day);
  const weekStart = toIsoDate(monday);
  const dayIso = toIsoDate(day);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [limitPrompt, setLimitPrompt] = useState<null | { slot: TimetableSlot; date: string; student: { id: string; name: string }; remaining: number; pending: number }>(null);

  const [unpaidPrompt, setUnpaidPrompt] = useState<null | { slot: TimetableSlot; date: string; student: { id: string; name: string } }>(null);
  const [markPrompt, setMarkPrompt] = useState<null | LessonBooking>(null);
  const [overLimit, setOverLimit] = useState<null | { slot: TimetableSlot; date: string; added: number; skipped: string[]; items: { id: string; name: string; remaining: number; pending: number; on: boolean }[] }>(null);
  const [copyPrompt, setCopyPrompt] = useState<null | { slot: TimetableSlot; date: string; fromDate: string; items: LessonBooking[]; selected: Record<string, boolean> }>(null);
  const queryKey = ['access-attendance-week', branchId, weekStart];
  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: () => getAttendanceWeek(branchId, weekStart),
    enabled: !!branchId,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['access-attendance-week', branchId] });

  const days = useMemo(() => {
    if (!data) return [];
    return visibleDays([dayIso], data.slots || [], (data.holidays || []).map((h) => h.date), data.breaks || []);
  }, [data, dayIso]);

  const { data: settings } = useQuery({
    queryKey: ['access-attendance-settings', branchId],
    queryFn: () => getAttendanceSettings(branchId),
    enabled: !!branchId,
  });
  const savedColors = useMemo(() => {
    const m: Record<string, string | null | undefined> = {};
    (settings?.class_types || []).forEach((c) => { m[c.name.trim().toLowerCase()] = c.color; });
    return m;
  }, [settings]);
  const colorOf = (name?: string | null) => classColor(name, savedColors[(name || '').trim().toLowerCase()]);
  const legend = useMemo(() => Array.from(new Set(days.flatMap((d) => d.slots.map((s) => s.class_type).filter(Boolean) as string[]))), [days]);

  const bookingsBySlot = useMemo(() => {
    const m: Record<string, LessonBooking[]> = {};
    (data?.bookings || []).forEach((b) => { (m[`${b.lesson_date}_${b.timetable_id}`] ||= []).push(b); });
    return m;
  }, [data]);

  const studentIds = useMemo(() => Array.from(new Set((data?.bookings || [])
    .filter((b) => /Poom|Dan/.test(b.current_belt || '')).map((b) => b.student_id))).sort(), [data]);
  const { data: convRows } = useQuery({
    queryKey: ['conversion-status', studentIds],
    queryFn: () => getConversionStatus(studentIds),
    enabled: studentIds.length > 0,
    retry: false,
  });
  const convById = useMemo(() => {
    const m: Record<string, { due: boolean; pending: boolean; row: ConversionStatus }> = {};
    (convRows || []).forEach((r) => {
      m[r.id] = { row: r, pending: r.pending_certificate, due: r.pending_certificate || conversionDue(checkConversionEligibility(r.belt, r.dob, r.last_dan_conversion_at, new Date(), r.pre_conversion_poom)) };
    });
    return m;
  }, [convRows]);
  const [convertFor, setConvertFor] = useState<null | { id: string; name: string; cert: { id: string; rank: string | null } | null }>(null);

  const hiddenHolidays = (data?.holidays || []).filter((h) => h.date === dayIso);
  const inBreak = (data?.breaks || []).some((b) => dayIso >= b.start_date && dayIso <= b.end_date);
  const termLabel = (data?.terms || []).map((t) => t.name).join(', ');
  const dues = useInvoiceDues(useMemo(() => (data?.bookings || []).map((b) => ({ id: b.student_id, term_id: b.term_id })), [data])!);
  const memberIds = useMemo(() => [...new Set((data?.bookings || []).map((b) => b.student_id))].sort(), [data]);
  const { data: memberships = [], refetch: refetchMemberships } = useQuery({ queryKey: ['student-memberships', memberIds], queryFn: () => listMemberships(memberIds), enabled: memberIds.length > 0, retry: false });
  const membershipBy = useMemo(() => new Map(memberships.filter((m) => membershipIsPaid(m.invoice_status)).map((m) => [m.student_id, m])), [memberships]);
  const termIds = useMemo(() => (data?.terms || []).map((t) => t.id).sort(), [data]);
  const termNameOf = (id?: string | null) => { const t = (data?.terms || []).find((x) => x.id === id); return termLabelOf(t?.name, t?.start_date); };
  const { data: muted } = useQuery({ queryKey: ['mute-unpaid', branchId], queryFn: () => muteUnpaidSetting(branchId), enabled: !!branchId, retry: false });
  const unpaid = (b: Parameters<typeof isUnpaidTerm>[0]) => !muted && isUnpaidTerm(b);
  const { data: termView } = useQuery({ queryKey: ['calendar-term', branchId], queryFn: () => calendarTermSetting(branchId), enabled: !!branchId, retry: false });
  const curTerm = (data?.terms || []).find((t) => dayIso >= t.start_date && dayIso <= t.end_date) || (data?.terms || [])[0];
  const termWeeks = useMemo(() => {
    if (!curTerm) return [] as string[];
    const out: string[] = []; let d = mondayOf(parseIsoDate(curTerm.start_date));
    while (toIsoDate(d) <= curTerm.end_date) { out.push(toIsoDate(d)); d = addDays(d, 7); }
    return out;
  }, [curTerm?.id, curTerm?.start_date, curTerm?.end_date]);
  const { data: termData, isLoading: termLoading } = useQuery({
    queryKey: ['access-attendance-week', branchId, 'term', curTerm?.id, termWeeks.join()],
    queryFn: async () => {
      const weeks = await Promise.all(termWeeks.map((w) => getAttendanceWeek(branchId, w)));
      const slots = new Map<string, TimetableSlot>(); const bookings = new Map<string, LessonBooking>();
      const holidays: string[] = []; const breaks: { start_date: string; end_date: string }[] = [];
      weeks.forEach((w) => {
        (w.slots || []).forEach((x) => slots.set(x.id, x));
        (w.bookings || []).forEach((x) => bookings.set(x.id, x));
        (w.holidays || []).forEach((h) => holidays.push(h.date));
        (w.breaks || []).forEach((b) => breaks.push(b));
      });
      return { slots: [...slots.values()], bookings: [...bookings.values()], holidays, breaks };
    },
    enabled: !!termView && !!branchId && termWeeks.length > 0,
  });
  const termGrid = useMemo(() => {
    if (!termData || !curTerm) return [];
    const dates: string[] = []; let d = parseIsoDate(curTerm.start_date);
    while (toIsoDate(d) <= curTerm.end_date) { dates.push(toIsoDate(d)); d = addDays(d, 1); }
    const vis = visibleDays(dates, termData.slots, termData.holidays, termData.breaks as any);
    const bySlot = new Map<string, { slot: TimetableSlot; dates: string[] }>();
    vis.forEach((v) => v.slots.forEach((sl) => {
      const e = bySlot.get(sl.id) || { slot: sl, dates: [] }; e.dates.push(v.date); bySlot.set(sl.id, e);
    }));
    return [...bySlot.values()].sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time)).map((e) => {
      const bk = termData.bookings.filter((b) => b.timetable_id === e.slot.id);
      const cell: Record<string, LessonBooking> = {}; const latest: Record<string, LessonBooking> = {};
      bk.forEach((b) => {
        cell[`${b.student_id}_${b.lesson_date}`] = b;
        if (!latest[b.student_id] || b.lesson_date > latest[b.student_id]!.lesson_date) latest[b.student_id] = b;
      });
      const students = Object.values(latest).sort((a, b) => a.student_name.localeCompare(b.student_name));
      return { ...e, cell, students };
    });
  }, [termData, curTerm]);
  const showTerm = !!termView && !!curTerm;
  const previousTerm = adjacentAttendanceTerm(settings?.terms || [], curTerm, dayIso, -1);
  const nextTerm = adjacentAttendanceTerm(settings?.terms || [], curTerm, dayIso, 1);
  const navigate = (direction: -1 | 1) => {
    if (!termView) { setDay(addDays(day, direction)); return; }
    const target = direction === -1 ? previousTerm : nextTerm;
    if (target) setDay(parseIsoDate(target.start_date));
  };
  const { data: progressOn } = useQuery({ queryKey: ['progress-settings', branchId], queryFn: () => progressSettings(branchId), enabled: !!branchId, retry: false });
  const { data: cardRows } = useQuery({
    queryKey: ['progress-cards', branchId, termIds], queryFn: () => listProgressCards(branchId, termIds),
    enabled: !!progressOn && termIds.length > 0, retry: false,
  });
  const cardDone = useMemo(() => new Set((cardRows || []).map((r) => `${r.student_id}_${r.term_id}`)), [cardRows]);
  const [cardFor, setCardFor] = useState<null | LessonBooking>(null);
  const [reporting, setReporting] = useState(false);
  const downloadReport = async () => {
    if (!termIds.length) { toast.error('No term for this date'); return; }
    setReporting(true);
    try {
      const rows = await getProgressReport(branchId, termIds);
      const bName = branches.find((b) => b.id === branchId)?.name || branchId;
      await buildProgressReportPdf(rows, bName, termIds.map((id) => termNameOf(id)).join(', '));
    } catch (e) { toast.error((e as Error).message); } finally { setReporting(false); }
  };

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try { await fn(); if (ok) toast.success(ok); refresh(); }
    catch (e: any) { toast.error(e?.message || 'Something went wrong'); }
    finally { setBusy(null); }
  };

  const doAdd = async (slot: TimetableSlot, date: string, student: { id: string; name: string }, force = false) => {
    setBusy(`add-${slot.id}-${date}`);
    try {
      const res = await addStudentToSlot(slot.id, date, student.id, force);
      if (!res.ok && res.limit_reached) {
        setLimitPrompt({ slot, date, student, remaining: res.remaining ?? 0, pending: res.pending ?? 0 });
        return;
      }
      toast.success(`${student.name} added`);
      refresh();
    } catch (e: any) {
      toast.error(e?.message || 'Could not add student');
    } finally {
      setBusy(null);
    }
  };

  const today = toIsoDate(new Date());

  const startCopy = async (slot: TimetableSlot, date: string) => {
    const fromDate = previousSessionDate(slot, date);
    if (!fromDate) { toast.info('No earlier session for this timeslot'); return; }
    setBusy(`copy-${slot.id}`);
    try {
      const prev = await getAttendanceWeek(branchId, toIsoDate(mondayOf(parseIsoDate(fromDate))));
      const prevList = (prev.bookings || []).filter((b) => b.timetable_id === slot.id && b.lesson_date === fromDate);
      const current = (bookingsBySlot[`${date}_${slot.id}`] || []).map((b) => b.student_id);
      const items = copyCandidates(prevList, current);
      if (items.length === 0) { toast.info(`No new students to copy from ${formatDate(fromDate)}`); return; }
      const selected: Record<string, boolean> = {};
      items.forEach((b) => { selected[b.student_id] = true; });
      setCopyPrompt({ slot, date, fromDate, items, selected });
    } catch (e: any) { toast.error(e?.message || 'Could not load last week'); }
    finally { setBusy(null); }
  };

  const doCopy = async () => {
    const p = copyPrompt; if (!p) return; setCopyPrompt(null);
    setBusy(`copy-${p.slot.id}`);
    let added = 0; const skipped: string[] = [];
    const over: { id: string; name: string; remaining: number; pending: number; on: boolean }[] = [];
    const cap = p.slot.max_capacity;
    let count = (bookingsBySlot[`${p.date}_${p.slot.id}`] || []).length;
    for (const b of p.items.filter((i) => p.selected[i.student_id])) {
      if (cap != null && count >= cap) { skipped.push(`${b.student_name} (full)`); continue; }
      try {
        const res = await addStudentToSlot(p.slot.id, p.date, b.student_id, false);
        if (!res.ok && res.limit_reached) over.push({ id: b.student_id, name: b.student_name, remaining: res.remaining ?? 0, pending: res.pending ?? 0, on: true });
        else { added++; count++; }
      } catch (e: any) { skipped.push(`${b.student_name} (${e?.message || 'error'})`); }
    }
    setBusy(null); refresh();
    if (over.length) { setOverLimit({ slot: p.slot, date: p.date, added, skipped, items: over }); return; }
    toast.success(`Added ${added}${skipped.length ? `, skipped ${skipped.length}: ${skipped.join(', ')}` : ''}`);
  };

  const finishOverLimit = async (addSelected: boolean) => {
    const o = overLimit; if (!o) return; setOverLimit(null);
    let forced = 0; const skipped = [...o.skipped];
    const cap = o.slot.max_capacity;
    let count = (bookingsBySlot[`${o.date}_${o.slot.id}`] || []).length + o.added;
    setBusy(`copy-${o.slot.id}`);
    for (const it of o.items) {
      if (!addSelected || !it.on) { skipped.push(`${it.name} (lesson limit)`); continue; }
      if (cap != null && count >= cap) { skipped.push(`${it.name} (full)`); continue; }
      try { await addStudentToSlot(o.slot.id, o.date, it.id, true); forced++; count++; }
      catch (e: any) { skipped.push(`${it.name} (${e?.message || 'error'})`); }
    }
    setBusy(null); refresh();
    toast.success(`Added ${o.added}${forced ? `, ${forced} over limit` : ''}${skipped.length ? `, skipped ${skipped.length}: ${skipped.join(', ')}` : ''}`);
  };

  const badgesFor = (b: LessonBooking) => (<>
                          <span className="text-muted-foreground">{formatRankWithPoom(b.current_belt, convById[b.student_id]?.row.pre_conversion_poom) || 'No belt'}</span>
                          {convById[b.student_id]?.due && (
                            <button type="button" disabled={!canEdit} onClick={async () => {
                              let cert: { id: string; rank: string | null } | null = null;
                              if (convById[b.student_id]!.pending) {
                                try { const c = (await getGradingRecords(b.student_id)).certificates.find((x) => x.status === 'awaiting_upload'); if (c) cert = { id: c.id, rank: c.rank }; } catch { /* open without */ }
                              }
                              setConvertFor({ id: b.student_id, name: b.student_name, cert });
                            }}>
                              <Badge className="text-[10px]">{convById[b.student_id]!.pending ? 'Certificate needed' : 'Conversion due'}</Badge>
                            </button>
                          )}
                          {b.status === 'requested' && <Badge variant="secondary" className="text-[10px]">Requested</Badge>}
                          {b.cancel_requested && <Badge variant="destructive" className="text-[10px]">Cancel requested</Badge>}
                          {b.student_status === 'trial' && <Badge variant="outline" className="text-[10px]">Trial</Badge>}
                          {membershipBy.has(b.student_id) && <MembershipBadge m={membershipBy.get(b.student_id)!} canEdit={false} onChanged={() => void refetchMemberships()} />}
                          {!muted && b.student_status !== 'trial' && <PayBadgeView badge={termPayBadge(b.term_payment, dues.get(b.student_id)?.term_invoice_date)} />}
                          {!muted && <PayBadgeView badge={unpaidInvoiceBadge(dues.get(b.student_id)?.other_unpaid_total, dues.get(b.student_id)?.other_unpaid_oldest)} />}
                          {b.term_id && (() => {
                            const st = gradingBadgeState(b.grading);
                            if (st === 'paid') return <Badge className="text-[10px]">Grading paid</Badge>;
                            return (
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={async () => {
                                  try { if (await toggleReady(b.student_id, b.term_id!, st !== 'ready')) refresh(); }
                                  catch (e) { toast.error((e as Error).message); }
                                }}
                                className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                                  st === 'ready' ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground')}
                              >
                                <span className={cn('flex h-3 w-3 items-center justify-center rounded-sm border', st === 'ready' && 'border-primary bg-primary text-primary-foreground')}>
                                  {st === 'ready' && <Check className="h-2.5 w-2.5" />}
                                </span>
                                Ready for grading
                              </button>
                            );
                          })()}
                          {progressOn && b.term_id && (() => {
                            const done = cardDone.has(`${b.student_id}_${b.term_id}`);
                            return (
                              <button type="button" disabled={!canEdit} onClick={() => setCardFor(b)}>
                                <Badge variant={done ? 'default' : 'outline'} className="text-[10px]">{done ? 'Progress card ✓' : 'Progress card'}</Badge>
                              </button>
                            );
                          })()}
  </>);

  return (
    <div className="space-y-3">
      {readyDialog}
      <div className="flex flex-wrap items-center gap-2">
        {!lockedBranchId && branches.length > 0 && (
          <Select value={branchId} onValueChange={setPickedBranch}>
            <SelectTrigger className="h-8 w-[12rem] text-xs"><SelectValue placeholder="Branch" /></SelectTrigger>
            <SelectContent>
              {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => navigate(-1)} disabled={!!termView && !previousTerm} aria-label={termView ? 'Previous term' : 'Previous day'}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setDay(new Date())}>Today</Button>
          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => navigate(1)} disabled={!!termView && !nextTerm} aria-label={termView ? 'Next term' : 'Next day'}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <span className="text-xs font-medium">
          {showTerm && curTerm ? <>{curTerm.name} · {formatDate(curTerm.start_date)} – {formatDate(curTerm.end_date)}</> : <>{WEEKDAY_LABELS[day.getDay()]} {formatDate(dayIso)}</>}
          {!showTerm && termLabel && <span className="text-muted-foreground"> · {termLabel}</span>}
        </span>
        {(canEdit || viewOnly) && branchId && progressOn && (
          <Button size="sm" variant="outline" className="ml-auto h-8 text-xs" disabled={reporting} onClick={downloadReport}>
            <FileText className="mr-1 h-3.5 w-3.5" /> Report
          </Button>
        )}
        {canEdit && branchId && (
          <Button size="sm" variant="outline" className={cn('h-8 text-xs', !progressOn && 'ml-auto')} onClick={() => setSettingsOpen(true)}>
            <Settings className="mr-1 h-3.5 w-3.5" /> Settings
          </Button>
        )}
      </div>

      {error && <p className="text-xs text-destructive">{(error as Error).message}</p>}

      {(data?.requests || []).length > 0 && (
        <Card className="border-primary/40">
          <CardHeader className="px-3 py-2"><CardTitle className="text-sm">Requests from /hello ({data!.requests.length})</CardTitle></CardHeader>
          <CardContent className="space-y-1.5 px-3 pb-3">
            {data!.requests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border px-2 py-1.5 text-xs">
                <StudentNameButton name={r.student_name} studentId={r.student_id} onOpen={setProfileId} className="font-medium" />
                <span>{WEEKDAY_LABELS[parseIsoDate(r.lesson_date).getDay()]} {formatDate(r.lesson_date)} · {hhmm(r.start_time)}–{hhmm(r.end_time)}{r.class_type ? ` · ${r.class_type}` : ''}</span>
                <Badge variant={r.cancel_requested ? 'destructive' : 'secondary'} className="text-[10px]">
                  {r.cancel_requested ? 'Cancel request' : 'Booking request'}
                </Badge>
                {r.notes && <span className="text-muted-foreground">“{r.notes}”</span>}
                <span className="ml-auto flex gap-1">
                  <Button size="sm" className="h-7 text-xs" disabled={!canEdit || busy === r.id}
                    onClick={() => run(r.id, () => reviewBookingRequest(r.id, true), r.cancel_requested ? 'Lesson cancelled' : 'Booking approved')}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!canEdit || busy === r.id}
                    onClick={() => run(r.id, () => reviewBookingRequest(r.id, false), 'Request rejected')}>
                    Reject
                  </Button>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {legend.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {legend.map((n) => (
            <span key={n} className="flex items-center gap-1"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: classColorVar(colorOf(n)) }} />{n}</span>
          ))}
        </div>
      )}
      {(isLoading || (showTerm && termLoading)) && <p className="text-xs text-muted-foreground">Loading…</p>}
      {showTerm && termGrid.map((g) => (
        <div key={g.slot.id} className="rounded-md border border-l-4" style={{ borderLeftColor: classColorVar(colorOf(g.slot.class_type)) }}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-2 py-1.5 text-xs" style={{ backgroundColor: classColorTint(colorOf(g.slot.class_type)) }}>
            <span className="flex items-center gap-1 font-semibold"><Clock className="h-3.5 w-3.5" />{WEEKDAY_LABELS[parseIsoDate(g.dates[0]!).getDay()]} {hhmm(g.slot.start_time)}–{hhmm(g.slot.end_time)}</span>
            <span className="text-muted-foreground">{slotMeta(g.slot)}</span>
            <Badge variant="outline" className="text-[10px]">{g.students.length} students</Badge>
          </div>
          {g.students.length === 0 ? <p className="px-2 py-1.5 text-xs text-muted-foreground">No students yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead><tr>
                <th className="sticky left-0 z-10 bg-background px-2 py-1 text-left font-medium">Student</th>
                {g.dates.map((d) => <th key={d} className={cn('px-1 py-1 text-center font-medium whitespace-nowrap', d === today && 'bg-primary/10 text-primary')}>{formatDate(d).slice(0, 5)}</th>)}
              </tr></thead>
              <tbody className="divide-y">
                {g.students.map((st) => (
                  <tr key={st.student_id}>
                    <td className="sticky left-0 z-10 bg-background px-2 py-1">
                      <div className="flex min-w-[16rem] flex-wrap items-center gap-x-2 gap-y-1">
                        <StudentNameButton name={st.student_name} studentId={st.student_id} onOpen={setProfileId} className="font-medium" />
                        {badgesFor(st)}
                      </div>
                    </td>
                    {g.dates.map((d) => {
                      const b = g.cell[`${st.student_id}_${d}`];
                      return (
                        <td key={d} className={cn('px-1 py-1 text-center', d === today && 'bg-primary/5')}>
                          {b && b.status !== 'requested' ? (
                            <button type="button" disabled={!canEdit || busy === b.id} title={b.status === 'attended' ? 'Present' : 'Absent'}
                              className={cn('h-6 w-6 rounded text-[10px] font-semibold', b.status === 'attended' ? 'bg-success text-success-foreground' : 'bg-destructive text-destructive-foreground', (!canEdit) && 'opacity-80')}
                              onClick={() => (b.status !== 'attended' && unpaid(b)) ? setMarkPrompt(b) : run(b.id, () => markBooking(b.id, b.status === 'attended' ? 'booked' : 'attended'))}>
                              {b.status === 'attended' ? 'P' : 'A'}
                            </button>
                          ) : b ? <span className="text-[10px] text-muted-foreground">Req</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>)}
        </div>
      ))}
      {!showTerm && !isLoading && data && days.length === 0 && (
        <Card><CardContent className="p-4 text-xs text-muted-foreground">
          No lessons {dayIso === today ? 'today' : 'on this day'}{hiddenHolidays.length > 0 ? ` (public holiday: ${hiddenHolidays.map((h) => h.name).join(', ')})` : inBreak ? ' (term break)' : ''}.
        </CardContent></Card>
      )}

      {!showTerm && days.map((day) => (
        <Card key={day.date} className={cn(day.date === today && 'border-primary')}>
          <CardHeader className="px-3 py-2">
            <CardTitle className="text-sm">
              {WEEKDAY_LABELS[parseIsoDate(day.date).getDay()]} {formatDate(day.date)}
              {day.date === today && <Badge className="ml-2 text-[10px]">Today</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 px-3 pb-3">
            {day.slots.map((slot) => {
              const list = (bookingsBySlot[`${day.date}_${slot.id}`] || []);
              const count = list.length;
              const full = slot.max_capacity != null && count >= slot.max_capacity;
              return (
                <div key={slot.id} className="rounded-md border border-l-4" style={{ borderLeftColor: classColorVar(colorOf(slot.class_type)) }}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-2 py-1.5 text-xs" style={{ backgroundColor: classColorTint(colorOf(slot.class_type)) }}>
                    <span className="flex items-center gap-1 font-semibold"><Clock className="h-3.5 w-3.5" />{hhmm(slot.start_time)}–{hhmm(slot.end_time)}</span>
                    <span className="text-muted-foreground">{slotMeta(slot)}</span>
                    <Badge variant={full ? 'destructive' : 'outline'} className="text-[10px]">{count}/{slot.max_capacity ?? '∞'}</Badge>
                    {canEdit && (
                      <span className="ml-auto flex items-center gap-1">
                        <Button type="button" size="icon" variant="outline" className="h-7 w-7" title="Copy last week" aria-label="Copy last week"
                          disabled={busy === `copy-${slot.id}`} onClick={() => startCopy(slot, day.date)}>
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <AddStudentButton branchId={branchId} date={day.date} disabled={busy === `add-${slot.id}-${day.date}`}
                          onPick={(s) => s.unpaid && !muted ? setUnpaidPrompt({ slot, date: day.date, student: s }) : doAdd(slot, day.date, s)} />
                      </span>
                    )}
                  </div>
                  {list.length === 0 ? (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">No students yet.</p>
                  ) : (
                    <ul className="divide-y">
                      {list.map((b) => (
                        <li key={b.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1 text-xs">
                          <StudentNameButton name={b.student_name} studentId={b.student_id} onOpen={setProfileId} className="min-w-0 font-medium" />
                          {badgesFor(b)}
                          <span className="ml-auto flex items-center gap-1">
                            {b.status !== 'requested' && (
                              <Button size="sm"
                                variant={b.status === 'attended' ? 'default' : 'destructive'}
                                className={`h-7 min-w-[84px] px-2 text-xs ${b.status === 'attended' ? 'bg-success text-success-foreground hover:bg-success/90' : ''}`}
                                disabled={!canEdit || busy === b.id}
                                onClick={() => (b.status !== 'attended' && unpaid(b))
                                  ? setMarkPrompt(b)
                                  : run(b.id, () => markBooking(b.id, b.status === 'attended' ? 'booked' : 'attended'))}>
                                {b.status === 'attended'
                                  ? <><Check className="mr-1 h-3.5 w-3.5" />Present</>
                                  : <><Ban className="mr-1 h-3.5 w-3.5" />Absent</>}
                              </Button>
                            )}
                            {b.status === 'requested' && canEdit && (
                              <Button size="sm" className="h-7 px-2 text-xs" disabled={busy === b.id}
                                onClick={() => run(b.id, () => reviewBookingRequest(b.id, true), 'Booking approved')}>Approve</Button>
                            )}
                            {canEdit && (
                              <Button size="icon" variant="ghost" className="h-7 w-7" disabled={busy === b.id} aria-label="Remove from timeslot"
                                onClick={() => {
                                  if (!window.confirm(`Remove ${b.student_name} from this timeslot?`)) return;
                                  run(b.id, () => removeBooking(b.id), 'Removed');
                                }}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
            {(() => {
              const t = dayTotals(day.slots.flatMap((sl) => bookingsBySlot[`${day.date}_${sl.id}`] || []));
              return (
                <div className="rounded-md bg-muted px-2 py-1.5 text-xs">
                  <span className="font-semibold">Day total: {t.total} student{t.total === 1 ? '' : 's'}</span>
                  {t.unique !== t.total && <span className="text-muted-foreground"> ({t.unique} unique)</span>}
                  <span> · {t.attended} attended · {t.absent} absent · {t.unmarked} not marked</span>
                  {t.requested > 0 && <span> · {t.requested} requested</span>}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      ))}

      <AlertDialog open={!!limitPrompt} onOpenChange={(o) => !o && setLimitPrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Term lesson limit reached</AlertDialogTitle>
            <AlertDialogDescription>
              {limitPrompt?.student.name} has no paid lessons left this term
              ({limitPrompt?.remaining ?? 0} unused, {limitPrompt?.pending ?? 0} already booked). Add to this timeslot anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              const p = limitPrompt; setLimitPrompt(null);
              if (p) doAdd(p.slot, p.date, p.student, true);
            }}>Add anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!overLimit} onOpenChange={(o) => { if (!o && overLimit) finishOverLimit(false); }}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Lesson limit reached</AlertDialogTitle>
            <AlertDialogDescription>These students have no paid lessons left this term. Tick who to add anyway.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            {overLimit?.items.map((it, i) => (
              <label key={it.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={it.on} onChange={(e) => setOverLimit((s) => s && { ...s, items: s.items.map((x, j) => j === i ? { ...x, on: e.target.checked } : x) })} />
                <span className="font-medium">{it.name}</span>
                <span className="text-xs text-muted-foreground">{it.remaining} unused · {it.pending} booked</span>
              </label>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={(e) => { e.preventDefault(); finishOverLimit(false); }}>Skip all</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); finishOverLimit(true); }}>Add selected anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!unpaidPrompt} onOpenChange={(o) => !o && setUnpaidPrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Term not paid</AlertDialogTitle>
            <AlertDialogDescription>{unpaidPrompt?.student.name} has not paid for this term. Add anyway?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const p = unpaidPrompt; setUnpaidPrompt(null); if (p) doAdd(p.slot, p.date, p.student); }}>Add anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!markPrompt} onOpenChange={(o) => !o && setMarkPrompt(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Term not paid</AlertDialogTitle>
            <AlertDialogDescription>{markPrompt?.student_name} has not paid for this term. Mark attended anyway?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const b = markPrompt; setMarkPrompt(null); if (b) run(b.id, () => markBooking(b.id, 'attended')); }}>Mark attended</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!copyPrompt} onOpenChange={(o) => !o && setCopyPrompt(null)}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Copy {copyPrompt?.items.length} student{copyPrompt?.items.length === 1 ? '' : 's'} from {copyPrompt ? `${WEEKDAY_LABELS[parseIsoDate(copyPrompt.fromDate).getDay()]} ${formatDate(copyPrompt.fromDate)}` : ''}?</AlertDialogTitle>
            <AlertDialogDescription>Untick anyone you don't want to add. Students who haven't paid for this term are marked.</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="space-y-1 text-xs">
            {copyPrompt?.items.map((b) => (
              <li key={b.student_id}>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={!!copyPrompt.selected[b.student_id]}
                    onChange={(e) => setCopyPrompt({ ...copyPrompt, selected: { ...copyPrompt.selected, [b.student_id]: e.target.checked } })} />
                  <span className="font-medium">{b.student_name}</span>
                  {unpaid(b) && <PayBadgeView badge={termPayBadge(b.term_payment, dues.get(b.student_id)?.term_invoice_date)} />}
                </label>
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doCopy}>Copy</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {settingsOpen && branchId && (
        <AttendanceSettingsDialog open={settingsOpen} onOpenChange={(o) => { setSettingsOpen(o); if (!o) refresh(); }} branchId={branchId} branches={lockedBranchId ? [] : branches} />
      )}
      {cardFor && cardFor.term_id && (
        <ProgressCardDialog open onOpenChange={(o) => !o && setCardFor(null)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ['progress-cards', branchId] }); refresh(); }}
          student={{ id: cardFor.student_id, name: cardFor.student_name, belt: cardFor.current_belt || null, dob: cardFor.date_of_birth || null }}
          termId={cardFor.term_id} termLabel={termNameOf(cardFor.term_id)} />
      )}
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} canEdit={canEdit && !viewOnly} readOnly={viewOnly} />
      {convertFor && convById[convertFor.id] && (
        <ConversionDialog open onOpenChange={(o) => !o && setConvertFor(null)}
          certificateId={convertFor.cert?.id} defaultRank={convertFor.cert?.rank}
          student={{ id: convertFor.id, name: convertFor.name, belt: convById[convertFor.id]!.row.belt, dob: convById[convertFor.id]!.row.dob,
            branchId, lastConversion: convById[convertFor.id]!.row.last_dan_conversion_at, prePoom: convById[convertFor.id]!.row.pre_conversion_poom }} />
      )}
    </div>
  );
};

export default AttendanceTab;
