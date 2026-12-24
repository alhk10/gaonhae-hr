import {useEffect,useMemo,useState} from 'react';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {DatePicker} from '@/components/ui/date-picker';
import {Pencil,Plus,Trash2} from 'lucide-react';
import {formatDate} from '@/utils/dateFormat';
import {quoteCasualWork} from '@/utils/payrollRunCalculation';
import type {PayrollBundle,PayrollPreview,RawRow} from '@/lib/payroll.types';

export interface CasualWorkSave {employeeId:string;date:string;branchId:string;checkIn:string;checkOut:string;bookingId?:string}
const iso=(d?:Date)=>d?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`:'';
const money=(n:number)=>`S$${n.toFixed(2)}`;
const time=(v:unknown)=>typeof v==='string'?v.slice(0,5):'';
interface CasualWorkItem {id?:string|null;date?:string;branch_name?:string;branch_id?:string;check_in?:string;check_out?:string;pay?:number;hours?:number;issue?:string;attendance?:RawRow[]}

export default function PayrollCasualAttendanceDialog({row,bundle,saving,removing,error,close,save,remove}:{row:PayrollPreview|null;bundle:PayrollBundle;saving:boolean;removing:boolean;error:unknown;close:()=>void;save:(input:CasualWorkSave)=>void;remove:(bookingId:string)=>void}){
 const [editing,setEditing]=useState<CasualWorkItem|null>(null);const [date,setDate]=useState('');const [branch,setBranch]=useState('');const [checkIn,setCheckIn]=useState('09:00');const [checkOut,setCheckOut]=useState('17:00');const [confirmRemove,setConfirmRemove]=useState<string|null>(null);
 const items=useMemo<CasualWorkItem[]>(()=>{if(!row)return[];const slots:CasualWorkItem[]=row.slots.map(s=>({...s,attendance:bundle.attendance.filter(a=>a['employee_id']===row.employeeId&&a['date']===s['date'])}));const booked=new Set(slots.map(s=>s.date));const unmatched=bundle.attendance.filter(a=>a['employee_id']===row.employeeId&&String(a['date']).startsWith(row.period)&&!booked.has(a['date'])).map(a=>({id:null,date:a['date'],branch_name:a['location'],check_in:a['check_in'],check_out:a['check_out'],pay:0,hours:0,issue:'No approved booking',attendance:[a]}));return[...slots,...unmatched].sort((a,b)=>String(a.date).localeCompare(String(b.date)));},[row,bundle.attendance]);
 useEffect(()=>{setEditing(null);setConfirmRemove(null);setDate('');setBranch('');},[row?.employeeId,row?.period]);
 const branches=bundle.branches??[];
 const openEditor=(item?:CasualWorkItem)=>{const a=item?.attendance?.[0]??item;const branchId=item?.branch_id??branches.find(b=>b.name===item?.branch_name)?.id??branches[0]?.id??'';setEditing(item??{});setDate(item?.date??'');setBranch(branchId);setCheckIn(time(a?.['check_in'])||'09:00');setCheckOut(time(a?.['check_out'])||'17:00');setConfirmRemove(null);};
 const quote=row&&date&&branch?quoteCasualWork(bundle,row.employeeId,{date,branchId:branch,checkIn,checkOut,...(editing?.id?{bookingId:editing.id}:{})}):{amount:0,issue:'Choose the work details',eligible:false};
 const valid=!!row&&!!date&&!!branch&&/^\d{2}:\d{2}$/.test(checkIn)&&/^\d{2}:\d{2}$/.test(checkOut)&&checkOut>checkIn&&!quote.issue;
 const submit=()=>{if(!row||!valid)return;save({employeeId:row.employeeId,date,branchId:branch,checkIn,checkOut,...(editing?.id?{bookingId:editing.id}:{})});};
 return <Dialog open={!!row} onOpenChange={v=>!v&&!saving&&!removing&&close()}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Attendance for {row?.displayName}</DialogTitle></DialogHeader>
  <p className="text-sm text-muted-foreground">Review every booking and attendance record for {row?.period}. Add missing work, correct clock times or remove an entry. Confirmed payroll cannot be changed.</p>
  <div className="space-y-2">{items.map((item,index)=><div key={item.id??`${item.date}-${index}`} className="rounded-md border p-3"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><div className="min-w-0"><p className="text-sm font-medium">{formatDate(item.date)} · {item.branch_name??'Branch not recorded'}</p><p className="text-xs text-muted-foreground">{time(item.attendance?.[0]?.['check_in']??item.check_in)||'Missing clock-in'} – {time(item.attendance?.[0]?.['check_out']??item.check_out)||'Missing clock-out'} · {Number(item.hours??0).toFixed(2)} hours · {row?.payBasis==='monthly'?'attendance only · monthly salary unchanged':money(Number(item.pay??0))}</p></div><div className="flex shrink-0 flex-wrap gap-1"><Button size="sm" variant="outline" onClick={()=>openEditor(item)}><Pencil className="mr-1 h-3 w-3"/>{item.id?'Edit':'Add booking'}</Button>{item.id&&<Button size="sm" variant="outline" onClick={()=>{setConfirmRemove(item.id??null);setEditing(null);}}><Trash2 className="mr-1 h-3 w-3"/>Remove</Button>}</div></div>{item.issue&&<p className="mt-2 text-xs text-destructive">{item.issue}. Excluded until corrected.</p>}{confirmRemove===item.id&&<Alert className="mt-3" variant="destructive"><AlertDescription><p>Remove this booking and its attendance on {formatDate(item.date)}?</p><div className="mt-2 flex gap-2"><Button size="sm" variant="outline" onClick={()=>setConfirmRemove(null)}>Keep work</Button><Button size="sm" variant="destructive" disabled={removing} onClick={()=>item.id&&remove(item.id)}>Confirm remove work</Button></div></AlertDescription></Alert>}</div>)}{!items.length&&<p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No bookings or attendance in this month.</p>}</div>
  {!editing&&<Button variant="outline" onClick={()=>openEditor()}><Plus className="mr-2 h-4 w-4"/>Add work date & time</Button>}
  {editing&&<div className="space-y-3 rounded-md border p-3"><p className="text-sm font-medium">{editing.id?'Edit work':'Add work'}</p><Label htmlFor="casual-work-date">Work date</Label><DatePicker id="casual-work-date" selected={date?new Date(`${date}T00:00:00`):undefined} onSelect={d=>setDate(iso(d))} disabled={saving||!!editing.id}/>{editing.id&&<p className="text-xs text-muted-foreground">To change the date, remove this entry and add a new one.</p>}
   <Label htmlFor="casual-work-branch">Branch</Label><Select value={branch} onValueChange={setBranch}><SelectTrigger id="casual-work-branch" aria-label="Work branch"><SelectValue placeholder="Choose branch"/></SelectTrigger><SelectContent>{branches.map(b=><SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent></Select>
   <div className="grid grid-cols-2 gap-3"><div><Label htmlFor="casual-check-in">Clock-in</Label><Input id="casual-check-in" type="time" value={checkIn} onChange={e=>setCheckIn(e.target.value)}/></div><div><Label htmlFor="casual-check-out">Clock-out</Label><Input id="casual-check-out" type="time" value={checkOut} onChange={e=>setCheckOut(e.target.value)}/></div></div>
   {row?.payBasis==='monthly'?<p className="text-sm">Attendance only — monthly salary unchanged.</p>:<p className="text-sm">Pay for this attendance: <strong>{money(quote.amount)}</strong></p>}{quote.issue&&<p className="text-sm text-destructive">{quote.issue}</p>}{!quote.eligible&&!quote.issue&&<p className="text-xs text-muted-foreground">This date is outside the current cutoff or already allocated; the record will be retained for the appropriate payroll run.</p>}
   <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setEditing(null)}>Cancel edit</Button><Button disabled={!valid||saving} onClick={submit}>Save attendance</Button></div></div>}
  {!!error&&<Alert variant="destructive"><AlertDescription>{error instanceof Error?error.message:String(error)}</AlertDescription></Alert>}
  <div className="flex justify-end"><Button variant="outline" disabled={saving||removing} onClick={close}>Close</Button></div>
 </DialogContent></Dialog>;
}
