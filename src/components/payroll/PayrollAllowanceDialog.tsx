import {useState} from 'react';
import type {PayrollPreview,RawRow} from '@/lib/payroll.types';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {Loader2} from 'lucide-react';
import {formatDate} from '@/utils/dateFormat';
export interface AllowanceSave {employeeId:string;period:string;name:string;amount:number;scope:'month'|'recurring';action:'add'|'update'|'stop';}
const cash=(n:number)=>`S$${n.toFixed(2)}`;
export default function PayrollAllowanceDialog({row,choices,saving,error,close,save}:{row:PayrollPreview;choices:RawRow[];saving:boolean;error:unknown;close:()=>void;save:(v:AllowanceSave)=>void}){
 const [selected,setSelected]=useState('custom');const [name,setName]=useState('');const [amount,setAmount]=useState('');const [scope,setScope]=useState<''|'month'|'recurring'>('');const [action,setAction]=useState<'add'|'update'|'stop'>('add');
 const numeric=Number(amount);const duplicate=action==='add'&&row.allowances.some(a=>a.name.trim().toLowerCase()===name.trim().toLowerCase());
 const invalid=!name.trim()||!scope||duplicate||(action!=='stop'&&(!amount.trim()||!Number.isFinite(numeric)||numeric<=0||numeric>9999999999.99||Math.abs(numeric*100-Math.round(numeric*100))>0.0001));
 const previous=action==='add'?0:row.allowances.find(a=>a.name===name)?.amount??0;
 const total=row.totalAllowances-previous+(action==='stop'?0:Number.isFinite(numeric)?numeric:0);
 const edit=(n:string,a:number,mode:'update'|'stop')=>{setAction(mode);setName(n);setAmount(String(a));setScope('');};
 return <Dialog open onOpenChange={v=>!v&&!saving&&close()}><DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>Add allowance for {row.displayName}</DialogTitle><DialogDescription>Payroll month beginning {formatDate(`${row.period}-01`)}. Confirmed payroll cannot be changed.</DialogDescription></DialogHeader>
 <section className="space-y-2"><h2 className="text-sm font-medium">Existing allowances · {cash(row.totalAllowances)}</h2>{row.allowances.length?row.allowances.map(a=><div key={a.name} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm"><div>{a.name} · {cash(a.amount)}<p className="text-xs text-muted-foreground">{a.scope==='month'?'This month only':a.scope==='recurring'?'Recurring monthly':'Monthly settings'}</p></div><div className="flex gap-1"><Button size="sm" variant="outline" disabled={saving} onClick={()=>edit(a.name,a.amount,'update')}>Edit {a.name}</Button><Button size="sm" variant="outline" disabled={saving} onClick={()=>edit(a.name,a.amount,'stop')}>Stop {a.name}</Button></div></div>):<p className="text-sm text-muted-foreground">No allowances for this month.</p>}</section>
 {action!=='add'&&<div className="flex items-center justify-between gap-2"><p className="text-sm">{action==='stop'?'Stop':'Update'} {name}</p><Button variant="ghost" size="sm" onClick={()=>{setAction('add');setName('');setAmount('');setScope('');setSelected('custom');}}>Add another allowance</Button></div>}
 {action==='add'&&<><Label htmlFor="allowance-choice">Allowance</Label><Select value={selected} onValueChange={v=>{setSelected(v);const item=choices.find(c=>String(c['id'])===v);setName(item?String(item['name']):'');setAmount(item?String(item['default_amount']):'');}}><SelectTrigger id="allowance-choice"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="custom">Custom allowance</SelectItem>{choices.map(c=><SelectItem key={c['id']} value={String(c['id'])}>{c['name']}</SelectItem>)}</SelectContent></Select>{selected==='custom'&&<><Label htmlFor="allowance-name">Allowance name</Label><Input id="allowance-name" value={name} disabled={saving} onChange={e=>setName(e.target.value)}/></>}</>}
 {action!=='stop'&&<><Label htmlFor="allowance-amount">Amount (S$)</Label><Input id="allowance-amount" type="number" min="0.01" step="0.01" value={amount} disabled={saving} onChange={e=>setAmount(e.target.value)}/></>}
 <Label htmlFor="allowance-scope">Applies to</Label><Select value={scope} onValueChange={v=>setScope(v as 'month'|'recurring')} disabled={saving}><SelectTrigger id="allowance-scope"><SelectValue placeholder="Choose each time"/></SelectTrigger><SelectContent><SelectItem value="month">This month only</SelectItem><SelectItem value="recurring">Recurring monthly</SelectItem></SelectContent></Select>
 <p className="text-xs text-muted-foreground">{scope==='recurring'?`From ${formatDate(`${row.period}-01`)} onward until changed or stopped. Earlier months remain unchanged.`:scope==='month'?`Only the payroll month beginning ${formatDate(`${row.period}-01`)}. Recurring allowances resume in the next month.`:'Choose whether this change applies only to this month or repeats monthly.'}</p>
 {duplicate&&<p className="text-sm text-destructive">This allowance already exists; edit it instead.</p>}
 {!invalid&&<p className="rounded bg-muted p-3 text-sm">Allowance total: {cash(row.totalAllowances)} → {cash(total)}</p>}
 {!!error&&<Alert variant="destructive"><AlertDescription>{error instanceof Error?error.message:'Allowance could not be saved'}</AlertDescription></Alert>}
 <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={saving} onClick={close}>Cancel</Button><Button disabled={saving||invalid} onClick={()=>scope&&save({employeeId:row.employeeId,period:row.period,name:name.trim(),amount:action==='stop'?0:numeric,scope,action})}>{saving&&<Loader2 className="mr-2 h-4 w-4 animate-spin"/>}{action==='stop'?'Confirm stop allowance':'Save allowance'}</Button></div>
 </DialogContent></Dialog>;
}