import {useEffect,useMemo,useState} from 'react';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {Pencil,Plus,Trash2} from 'lucide-react';
import type {PayrollPreview} from '@/lib/payroll.types';

export interface AllowanceSave {employeeId:string;period:string;name:string;amount:number;scope:'month'|'recurring';action:'add'|'update'|'stop'}
const money=(n:number)=>`S$${n.toFixed(2)}`;
const origin=(item:PayrollPreview['allowances'][number],period:string)=>{
 if(item.baseline)return 'Recurring employee allowance';
 if(item.origin_month&&item.origin_month<period)return `Carried from ${item.origin_month}`;
 return item.scope==='recurring'?'Recurring from this month':'Added this month';
};

export default function PayrollAllowanceDialog({row,choices,saving,error,close,save}:{row:PayrollPreview|null;choices:string[];saving:boolean;error:unknown;close:()=>void;save:(input:AllowanceSave)=>void}){
 const [editing,setEditing]=useState<string|null>(null);const [name,setName]=useState('');const [amount,setAmount]=useState('');const [removing,setRemoving]=useState<string|null>(null);const [formOpen,setFormOpen]=useState(false);
 useEffect(()=>{setEditing(null);setName('');setAmount('');setRemoving(null);setFormOpen(false);},[row?.employeeId,row?.period]);
 const items=useMemo(()=>[...(row?.allowances??[])].sort((a,b)=>a.name.localeCompare(b.name)),[row?.allowances]);
 const value=Number(amount);const key=name.trim().toLowerCase();
 const duplicate=items.some(i=>i.name.trim().toLowerCase()===key&&i.name!==editing);
 const valid=!!key&&Number.isFinite(value)&&value>0&&Math.abs(value*100-Math.round(value*100))<0.0001&&!duplicate;
 const previous=editing?items.find(i=>i.name===editing)?.amount??0:0;
 const proposed=(row?.totalAllowances??0)-previous+(valid?value:0);
 const removed=items.find(i=>i.name===removing);
 const beginAdd=()=>{setEditing(null);setName('');setAmount('');setRemoving(null);setFormOpen(true);};
 const beginEdit=(itemName:string)=>{const item=items.find(i=>i.name===itemName);if(!item)return;setEditing(itemName);setName(item.name);setAmount(String(item.amount));setRemoving(null);setFormOpen(true);};
 const submit=()=>{if(!row||!valid)return;save({employeeId:row.employeeId,period:row.period,name:name.trim(),amount:value,scope:'recurring',action:editing?'update':'add'});};
 return <Dialog open={!!row} onOpenChange={v=>!v&&!saving&&close()}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Allowances for {row?.displayName}</DialogTitle></DialogHeader>
  <p className="text-sm text-muted-foreground">All items carry into later draft months until removed. Adding, editing or removing an item changes this month’s total and the fingerprint used for confirmation.</p>
  <div className="space-y-2">{items.map(item=><div key={item.name} className="rounded-md border p-3"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><div className="min-w-0"><p className="break-words text-sm font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{origin(item,row?.period??'')}</p></div><p className="text-sm font-semibold">{money(item.amount)}</p></div><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={saving} onClick={()=>beginEdit(item.name)}><Pencil className="mr-1 h-3 w-3"/>Edit {item.name}</Button><Button size="sm" variant="outline" disabled={saving} onClick={()=>{setRemoving(item.name);setFormOpen(false);}}><Trash2 className="mr-1 h-3 w-3"/>Remove {item.name}</Button></div></div>)}{!items.length&&<p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No allowances. Add the first item below.</p>}</div>
  {removed&&<Alert><AlertDescription><p>Remove <strong>{removed.name}</strong> ({money(removed.amount)}) from this and later draft months?</p><p className="mt-1">New total: {money((row?.totalAllowances??0)-removed.amount)}</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>setRemoving(null)}>Keep allowance</Button><Button size="sm" variant="destructive" disabled={saving} onClick={()=>row&&save({employeeId:row.employeeId,period:row.period,name:removed.name,amount:0,scope:'recurring',action:'stop'})}>Confirm remove allowance</Button></div></AlertDescription></Alert>}
  {!formOpen&&<Button variant="outline" disabled={saving} onClick={beginAdd}><Plus className="mr-2 h-4 w-4"/>Add allowance</Button>}
  {formOpen&&<div className="space-y-3 rounded-md border p-3"><p className="text-sm font-medium">{editing?'Edit allowance':'New allowance'}</p><Label htmlFor="allowance-name">Allowance name</Label><Input id="allowance-name" list="payroll-allowance-names" value={name} onChange={e=>setName(e.target.value)} disabled={saving}/><datalist id="payroll-allowance-names">{choices.map(c=><option key={c} value={c}/>)}</datalist>
   <Label htmlFor="allowance-amount">Amount (S$)</Label><Input id="allowance-amount" type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} disabled={saving}/>
   {duplicate&&<p className="text-sm text-destructive">An allowance with this name already exists.</p>}<p className="text-sm">Allowance total: {money(row?.totalAllowances??0)} → {money(proposed)}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setFormOpen(false)}>Cancel edit</Button><Button disabled={!valid||saving} onClick={submit}>{editing?'Update allowance':'Save allowance'}</Button></div></div>}
  {!!error&&<Alert variant="destructive"><AlertDescription>{error instanceof Error?error.message:String(error)}</AlertDescription></Alert>}
  <div className="flex justify-end"><Button variant="outline" disabled={saving} onClick={close}>Close</Button></div>
 </DialogContent></Dialog>;
}
