import {useState,type ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {getPayrollMonth} from '@/lib/payroll.functions';
import type {RawRow} from '@/lib/payroll.types';
import {normalisePayslips,payslipMonthLabel} from '@/utils/payrollPayslips';
import {isHistorical,savedTotals,sortStaff,unpaidClaims} from '@/utils/payrollSavedMonths';
import {downloadSavedMonth,downloadSavedPayslip} from '@/utils/payrollRunExports';
import {formatDate,formatDateTime} from '@/utils/dateFormat';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '@/components/ui/table';
import {Loader2} from 'lucide-react';
import {toast} from 'sonner';
const cash=(n:unknown)=>`S$${Number(n??0).toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const NOT_RECORDED='Not recorded';
const errorText=(e:unknown)=>e instanceof Error?e.message:'Saved payroll could not be loaded';
const amount=(v:unknown)=>v==null?NOT_RECORDED:cash(v);
const paidOn=(r:RawRow)=>r['salary_paid']?formatDate(r['payroll_data']['salaryPaymentDate']??r['salary_paid_at'],NOT_RECORDED):'Awaiting payment';
const kindLabel=(r:RawRow)=>`${r['employee_type']}${r['kind']==='supplement'?' · Supplement':''}${r['fromWorking']?' · from saved working record':''}`;
export default function PayrollSavedMonth({period,openSteps,processMissing,busy}:{period:string;openSteps?:()=>void;processMissing:()=>void;busy:boolean}){
 const monthFn=useServerFn(getPayrollMonth);const [detailId,setDetailId]=useState<string|null>(null);
 const query=useQuery({queryKey:['payroll-month',period],queryFn:()=>monthFn({data:{period}}),retry:false});
 const label=payslipMonthLabel(period);
 if(query.isPending)return <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin"/>Loading saved payroll…</p>;
 if(query.error)return <Alert variant="destructive"><AlertDescription>{errorText(query.error)} <Button variant="outline" onClick={()=>query.refetch()}>Try again</Button></AlertDescription></Alert>;
 const rows=sortStaff(normalisePayslips(query.data.records));const historical=rows.some(isHistorical);const detail=rows.find(r=>r['id']===detailId);
 const missing=historical?query.data.unrecorded:[];const totals=savedTotals(rows);
 if(!rows.length)return <p className="text-sm text-muted-foreground">No payroll is saved for {label}. Use Open payroll to prepare it.</p>;
 return <><Card><CardHeader><CardTitle>{label} saved payroll</CardTitle><p className="text-sm text-muted-foreground">{historical?'Figures are shown as saved when salaries were paid. They are read-only; use a supplement for corrections.':'Figures are shown as locked. Use the payroll steps to make changes.'}</p></CardHeader><CardContent className="space-y-4">
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{([['Staff',String(totals.staff)],['Gross',cash(totals.gross)],['Claims',cash(totals.claims)],['Employee CPF',cash(totals.employeeCPF)],['Employer CPF',cash(totals.employerCPF)],['Bank total',cash(totals.net)]] as const).map(([name,value])=><div key={name} className="rounded bg-muted p-3"><dt className="text-xs text-muted-foreground">{name}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
  <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>downloadSavedMonth(rows,period)}>Download month list</Button>{openSteps&&<Button size="sm" variant="outline" onClick={openSteps}>Open payroll steps</Button>}</div>
  <ul className="sm:hidden">{rows.map(r=><li key={r['id']} className="flex items-start justify-between gap-3 border-b py-3"><div className="min-w-0"><p className="font-medium">{r['employee_name']}</p><p className="text-xs text-muted-foreground">{kindLabel(r)}</p><p className="text-sm">Bank {cash(r['payroll_data']['netSalary'])} · Gross {cash(r['payroll_data']['grossSalary'])}</p><p className="text-xs text-muted-foreground">{r['salary_paid']?`Paid ${paidOn(r)}`:paidOn(r)} · CPF {r['cpf_paid']?'paid':'payment not recorded'}</p></div><Button size="sm" variant="outline" className="shrink-0" aria-label={`Details for ${r['employee_name']}`} onClick={()=>setDetailId(r['id'])}>Details</Button></li>)}</ul>
  <div className="hidden overflow-x-auto sm:block"><Table className="[&_td]:px-2 [&_th]:px-2"><TableHeader><TableRow><TableHead>Employee</TableHead>{['Gross','Allowances','Claims','Deductions','Employee CPF','Employer CPF','Bank amount'].map(h=><TableHead key={h} className="text-right">{h}</TableHead>)}<TableHead>Payment</TableHead></TableRow></TableHeader><TableBody>{rows.map(r=>{const d=r['payroll_data'];return <TableRow key={r['id']}><TableCell><Button variant="link" className="h-auto whitespace-normal p-0 text-left" aria-label={`Details for ${r['employee_name']}`} onClick={()=>setDetailId(r['id'])}>{r['employee_name']}</Button><div className="text-xs text-muted-foreground">{kindLabel(r)}</div></TableCell>{[d['grossSalary'],d['totalAllowances'],d['approvedClaims'],d['totalDeductions'],d['employeeCPF'],d['employerCPF'],d['netSalary']].map((n,i)=><TableCell key={i} className={`whitespace-nowrap text-right${i===6?' font-semibold':''}`}>{cash(n)}</TableCell>)}<TableCell className="whitespace-nowrap">{paidOn(r)}<div className="text-xs text-muted-foreground">CPF {r['cpf_paid']?'paid':'not recorded'}</div></TableCell></TableRow>;})}</TableBody></Table><p className="pt-2 text-xs text-muted-foreground">Select an employee’s name for full details and the payslip.</p></div>
 </CardContent></Card>
 {missing.length>0&&<Card><CardHeader><CardTitle>No payment recorded</CardTitle><p className="text-sm text-muted-foreground">These staff were due pay in {label} but have no saved payment. Check whether they were paid.</p></CardHeader><CardContent className="space-y-3"><ul className="grid gap-1 text-sm sm:grid-cols-2">{missing.map(s=><li key={s.id}>{s.name} <span className="text-xs text-muted-foreground">· {s.type}</span></li>)}</ul><p className="text-xs text-muted-foreground">Check each salary first. If they were already paid, record the actual payment date and reference.</p><Button disabled={busy} onClick={processMissing}>{busy&&<Loader2 className="mr-2 h-4 w-4 animate-spin"/>}Process these staff</Button></CardContent></Card>}
 {detail&&<SavedDetails row={detail} leave={query.data.leave.filter(l=>l['employee_id']===detail['employee_id'])} close={()=>setDetailId(null)}/>}</>;
}
function Line({name,children}:{name:string;children:ReactNode}){return <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-muted-foreground">{name}</dt><dd className="min-w-0 break-words text-right">{children}</dd></div>;}
function SavedDetails({row,leave,close}:{row:RawRow;leave:RawRow[];close:()=>void}){
 const [busy,setBusy]=useState(false);const d:RawRow=row['payroll_data'];const casual=row['employee_type']==='Casual';
 const items=(v:unknown):RawRow[]=>Array.isArray(v)?v:[];const slots=items(d['slots']??d['slotBreakdown']);const excluded=unpaidClaims(row);
 const noPay=d['leaveRecovery']??d['unpaidLeaveDeduction']??d['unpaidDeduction'];
 const download=async()=>{setBusy(true);try{await downloadSavedPayslip(row);}catch(e){toast.error(e instanceof Error?e.message:'Payslip could not be downloaded');}finally{setBusy(false);}};
 return <Dialog open onOpenChange={v=>!v&&close()}><DialogContent className="max-h-[85vh] w-[95vw] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>{row['employee_name']}</DialogTitle><DialogDescription>{payslipMonthLabel(row['period'])} · {kindLabel(row)}</DialogDescription></DialogHeader>
  <dl className="divide-y"><Line name="Basic salary">{casual&&!Number(d['baseSalary'])?'Paid by work date':cash(d['baseSalary'])}</Line>{casual&&d['slotBookingPay']!=null&&<Line name="Work date pay">{cash(d['slotBookingPay'])}</Line>}
  {items(d['allowances']).map((a,i)=><Line key={i} name={`Allowance: ${a['name']}`}>{cash(a['amount'])}</Line>)}<Line name="Total allowances">{cash(d['totalAllowances'])}</Line>
  <Line name="Leave encashment">{amount(d['encashmentAmount'])}</Line><Line name="Gross salary"><strong>{cash(d['grossSalary'])}</strong></Line><Line name="No-pay leave">{amount(noPay)}{d['unpaidLeaveDays']?` · ${d['unpaidLeaveDays']} days`:''}</Line>
  <Line name="Claims">{cash(d['approvedClaims'])}{excluded>0&&<span className="block text-xs text-muted-foreground">Listed only. Not included in this payment.</span>}</Line>
  {items(d['deductions']).map((a,i)=><Line key={i} name={`Deduction: ${a['name']}`}>{cash(a['amount'])}</Line>)}<Line name="Other deductions">{cash(d['totalDeductions'])}</Line>
  <Line name="Employee CPF">{cash(d['employeeCPF'])}</Line><Line name="Employer CPF">{cash(d['employerCPF'])}</Line><Line name="Bank amount"><strong>{cash(d['netSalary'])}</strong></Line>
  <Line name="Salary paid">{paidOn(row)}</Line><Line name="Payment reference">{d['salaryReference']??NOT_RECORDED}</Line><Line name="Payment recorded by">{row['salary_paid']?`${row['salary_paid_by']??NOT_RECORDED}${row['salary_paid_at']?` · ${formatDateTime(row['salary_paid_at'])}`:''}`:'Awaiting payment'}</Line>
  <Line name="CPF payment">{row['cpf_paid']?`Marked paid${row['cpf_paid_at']?` · ${formatDateTime(row['cpf_paid_at'])}`:''}${row['cpf_paid_by']?` · ${row['cpf_paid_by']}`:''}`:NOT_RECORDED}</Line></dl>
  {casual&&<section><h3 className="text-sm font-semibold">Work dates</h3>{slots.length?<ul>{slots.map((s,i)=>{const start=String(s['checkIn']??s['check_in']??'').slice(0,5);const end=String(s['checkOut']??s['check_out']??'').slice(0,5);return <li key={i} className="flex justify-between gap-3 border-b py-2 text-xs"><span>{formatDate(s['date'])} · {s['branchName']??s['branch_name']??'Branch not recorded'} · {start||end?`${start||'no clock-in'} – ${end||'no clock-out'}`:'Clock times not recorded'} · {Number(s['hoursWorked']??s['hours']??0).toFixed(2)} hours</span><span className="whitespace-nowrap">{cash(s['pay'])}</span></li>;})}</ul>:<p className="text-xs text-muted-foreground">{NOT_RECORDED}</p>}</section>}
  <section><h3 className="text-sm font-semibold">Leave dates</h3><p className="text-xs text-muted-foreground">From current Leave Management records, not saved with this payroll.</p>{leave.length?<ul>{leave.map(l=><li key={l['id']} className="py-1 text-xs">{formatDate(l['start_date'])} – {formatDate(l['end_date'])} · {l['type']} · {l['leave_hours']!=null?`${l['leave_hours']} hours`:`${l['days_requested']} days`}</li>)}</ul>:<p className="py-1 text-xs">No approved leave in this month.</p>}</section>
  <Button variant="outline" disabled={!row['hasFigures']||busy} onClick={download}>{busy?'Preparing…':'Download payslip'}</Button>
 </DialogContent></Dialog>;
}
