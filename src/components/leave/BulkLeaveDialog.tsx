import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { DatePicker } from '@/components/ui/date-picker';
import { toast } from '@/components/ui/sonner';
import { Calendar, Users, Search, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getEmployees } from '@/services/employeeService';
import { getLeaveTypes } from '@/services/leaveTypesService';
import { formatDate, toISODate } from '@/utils/dateFormat';
import { bulkLeaveLine, bulkLeaveTotals, WEEKDAYS, type BulkLeaveResult } from '@/utils/leaveWorkingWeek';

interface BulkLeaveDialogProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: Date | null;
  onSuccess: () => void;
}

interface EmployeeData { id: string; name: string; }

const errorText = (e: unknown) => (e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Leave could not be checked. Please try again.');

const BulkLeaveDialog: React.FC<BulkLeaveDialogProps> = ({ isOpen, onClose, selectedDate, onSuccess }) => {
  const [employees, setEmployees] = useState<EmployeeData[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<string[]>([]);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [leaveType, setLeaveType] = useState('');
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState<Date | undefined>(selectedDate || undefined);
  const [toDate, setToDate] = useState<Date | undefined>(selectedDate || undefined);
  const [weeks, setWeeks] = useState<Record<string, number[]>>({});
  const [preview, setPreview] = useState<BulkLeaveResult[] | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState<BulkLeaveResult[] | null>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    setSearchTerm(''); setFromDate(selectedDate || new Date()); setToDate(selectedDate || new Date());
    setSelectedEmployees([]); setWeeks({}); setPreview(null); setPreviewError(''); setConfirming(false); setSummary(null);
    let live = true;
    setLoadingEmployees(true);
    // Casual employees have no leave benefits.
    Promise.all([getEmployees(), getLeaveTypes()]).then(([all, types]) => {
      if (!live) return;
      setEmployees(all.filter(emp => emp.type === 'Full-Time' && !emp.resignDate).map(emp => ({ id: emp.id, name: emp.display_name || emp.name })).sort((a, b) => a.name.localeCompare(b.name)));
      const names = types.map(t => t.name);
      setLeaveTypes(names); setLeaveType(names.includes('Annual Leave') ? 'Annual Leave' : '');
    }).catch(() => { if (live) toast.error('Employees or leave types could not be loaded. Please try again.'); })
      .finally(() => { if (live) setLoadingEmployees(false); });
    return () => { live = false; };
  }, [isOpen, selectedDate]);

  const ordered = !!fromDate && !!toDate && toDate >= fromDate;
  const ready = ordered && !!leaveType && selectedEmployees.length > 0;
  const start = fromDate ? toISODate(fromDate) : ''; const end = toDate ? toISODate(toDate) : '';
  const weeksKey = JSON.stringify(weeks); const idsKey = [...selectedEmployees].sort().join(',');
  const call = (dryRun: boolean) => supabase.rpc('leave_bulk_add', {
    p_employees: selectedEmployees, p_type: leaveType, p_start: start, p_end: end,
    p_days: Object.fromEntries(Object.entries(weeks).filter(([id, w]) => w.length > 0 && selectedEmployees.includes(id))), p_dry_run: dryRun,
  });

  // Check every selected employee before anything is saved.
  useEffect(() => {
    setConfirming(false);
    if (!isOpen || !ready || summary) { setPreview(null); setPreviewError(''); setChecking(false); return; }
    const mine = ++request.current; setChecking(true);
    const timer = setTimeout(async () => {
      const { data, error } = await call(true);
      if (mine !== request.current) return;
      setChecking(false);
      if (error) { setPreview(null); setPreviewError(errorText(error)); return; }
      setPreviewError(''); setPreview((data ?? []) as unknown as BulkLeaveResult[]);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, ready, idsKey, leaveType, start, end, weeksKey, summary]);

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return q ? employees.filter(emp => emp.name.toLowerCase().includes(q)) : employees;
  }, [employees, searchTerm]);
  const allFilteredSelected = filteredEmployees.length > 0 && filteredEmployees.every(emp => selectedEmployees.includes(emp.id));
  const toggle = (id: string) => setSelectedEmployees(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  const handleSelectAll = () => {
    const ids = filteredEmployees.map(emp => emp.id);
    setSelectedEmployees(prev => (allFilteredSelected ? prev.filter(id => !ids.includes(id)) : [...new Set([...prev, ...ids])]));
  };
  const nameOf = (r: BulkLeaveResult) => employees.find(e => e.id === r.employee_id)?.name ?? r.name ?? r.employee_id;

  const totals = preview ? bulkLeaveTotals(preview) : null;
  const needWeek = preview?.filter(r => r.needs_week || (weeks[r.employee_id]?.length ?? 0) > 0) ?? [];
  const canSave = ready && !checking && !saving && !!totals && totals.saved.length > 0 && !previewError;

  const submit = async () => {
    if (!canSave || !totals) return;
    if (totals.unpaidDays > 0 && !confirming) { setConfirming(true); return; }
    setSaving(true);
    const { data, error } = await call(false);
    setSaving(false);
    if (error) { toast.error(errorText(error)); return; }
    const results = (data ?? []) as unknown as BulkLeaveResult[]; const done = bulkLeaveTotals(results);
    setSummary(results); setConfirming(false);
    if (done.saved.length) { toast.success(`Leave approved for ${done.saved.length} employee${done.saved.length === 1 ? '' : 's'}`); onSuccess(); }
    else toast.error('No leave was saved. See the reasons listed.');
  };

  const done = summary ? bulkLeaveTotals(summary) : null;

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2"><Calendar className="w-5 h-5" /><span>Add Bulk Leave</span></DialogTitle>
          <DialogDescription>Leave is approved straight away. Annual leave beyond an employee's limit is saved as no-pay leave.</DialogDescription>
        </DialogHeader>

        {summary && done ? (
          <div className="space-y-3 text-sm">
            <p className="font-medium">{formatDate(start)} – {formatDate(end)} · {leaveType}</p>
            {done.saved.length > 0 && <div><p className="font-medium">Approved ({done.saved.length})</p><ul className="mt-1 space-y-1">{done.saved.map(r => <li key={r.employee_id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{nameOf(r)}</span><span className="shrink-0 text-muted-foreground">{bulkLeaveLine(r, leaveType)}</span></li>)}</ul></div>}
            {done.skipped.length > 0 && <div><p className="font-medium text-destructive">Not saved ({done.skipped.length})</p><ul className="mt-1 space-y-1">{done.skipped.map(r => <li key={r.employee_id}><span className="break-words">{nameOf(r)}</span><span className="block text-xs text-destructive">{r.skipped_reason}</span></li>)}</ul></div>}
            <Button className="w-full" onClick={onClose}>Done</Button>
          </div>
        ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="bulk-leave-from" className="text-sm font-medium">From Date</label><DatePicker id="bulk-leave-from" className="mt-1 w-full" selected={fromDate} onSelect={date => { setFromDate(date); if (date && toDate && date > toDate) setToDate(date); }} /></div>
            <div><label htmlFor="bulk-leave-to" className="text-sm font-medium">To Date</label><DatePicker id="bulk-leave-to" className="mt-1 w-full" selected={toDate} onSelect={setToDate} /></div>
          </div>
          {fromDate && toDate && !ordered && <p className="text-xs text-destructive">To Date cannot be before From Date.</p>}
          <p className="text-xs text-muted-foreground">Only each employee's working days are counted. Public holidays are left out.</p>

          <div>
            <label className="text-sm font-medium">Leave Type</label>
            <Select value={leaveType} onValueChange={setLeaveType}>
              <SelectTrigger className="mt-1" aria-label="Leave type"><SelectValue placeholder="Select leave type" /></SelectTrigger>
              <SelectContent>{leaveTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Full-Time Employees</label>
              <Button variant="outline" size="sm" onClick={handleSelectAll} className="text-xs" disabled={loadingEmployees || filteredEmployees.length === 0}>{allFilteredSelected ? 'Deselect All' : 'Select All'}</Button>
            </div>
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search employee..." aria-label="Search employee" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
            </div>
            <div className="max-h-48 overflow-y-auto border rounded-md p-2 space-y-2">
              {loadingEmployees ? (
                <p className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading employees...</p>
              ) : filteredEmployees.length > 0 ? filteredEmployees.map(employee => {
                const r = selectedEmployees.includes(employee.id) ? preview?.find(p => p.employee_id === employee.id) : undefined;
                return (
                  <div key={employee.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2">
                    <Checkbox id={`bulk-${employee.id}`} checked={selectedEmployees.includes(employee.id)} onCheckedChange={() => toggle(employee.id)} />
                    <label htmlFor={`bulk-${employee.id}`} className="cursor-pointer text-sm font-medium leading-tight break-words">
                      {employee.name}
                      {r && <span className={`block text-xs font-normal ${r.skipped_reason ? 'text-destructive' : r.unpaid_days > 0 ? 'text-amber-700' : 'text-muted-foreground'}`}>{bulkLeaveLine(r, leaveType)}</span>}
                    </label>
                  </div>
                );
              }) : (
                <div className="text-center py-4 text-muted-foreground"><Users className="w-6 h-6 mx-auto mb-1 opacity-50" /><p className="text-xs">{searchTerm ? 'No matching employees found' : 'No full-time employees found'}</p></div>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-2">{selectedEmployees.length} employee(s) selected{checking ? ' · checking…' : ''}</p>
          </div>

          {needWeek.length > 0 && <div className="space-y-3 rounded-md border p-3">
            <p className="text-sm font-medium">Working week needed</p>
            <p className="text-xs text-muted-foreground">Tick the days each person works so their leave days can be counted. It is saved with the leave.</p>
            {needWeek.map(r => <fieldset key={r.employee_id}><legend className="text-xs font-medium">{nameOf(r)}</legend><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">{WEEKDAYS.map((day, n) => <label key={day} className="flex items-center gap-1 text-xs"><Checkbox aria-label={`${nameOf(r)} works ${day}`} checked={weeks[r.employee_id]?.includes(n) ?? false} onCheckedChange={v => setWeeks(prev => { const cur = prev[r.employee_id] ?? []; return { ...prev, [r.employee_id]: v ? [...cur, n] : cur.filter(d => d !== n) }; })} />{day.slice(0, 3)}</label>)}</div></fieldset>)}
          </div>}

          {previewError && <Alert variant="destructive"><AlertDescription>{previewError}</AlertDescription></Alert>}
          {totals && totals.skipped.length > 0 && <Alert variant="destructive"><AlertDescription>{totals.skipped.length} selected employee{totals.skipped.length === 1 ? '' : 's'} will not be saved. The reason is shown under each name.</AlertDescription></Alert>}
          {confirming && totals && <Alert><AlertDescription>
            <p className="font-medium">{totals.unpaidDays} day{totals.unpaidDays === 1 ? '' : 's'} will be saved as no-pay leave</p>
            <ul className="mt-1 list-disc pl-4 text-xs">{totals.unpaidStaff.map(r => <li key={r.employee_id}>{nameOf(r)}: {bulkLeaveLine(r, leaveType)}</li>)}</ul>
            <p className="mt-1 text-xs">No-pay leave reduces salary in payroll. Save to confirm.</p>
          </AlertDescription></Alert>}

          <div className="flex space-x-2 pt-2">
            <Button onClick={submit} disabled={!canSave} className="flex-1">
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Users className="w-4 h-4 mr-2" />}
              {saving ? 'Saving...' : confirming ? 'Confirm & save' : `Add Leave (${totals?.saved.length ?? selectedEmployees.length})`}
            </Button>
            <Button variant="outline" onClick={onClose} disabled={saving} className="flex-1">Cancel</Button>
          </div>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default BulkLeaveDialog;
