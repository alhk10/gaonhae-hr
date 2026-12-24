import type {PayrollSavedYear,RawRow} from '@/lib/payroll.types';
import {yearSummary} from '@/utils/payrollSavedMonths';
import {payslipMonthLabel} from '@/utils/payrollPayslips';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
const cash=(n:number)=>`S$${n.toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const COLUMNS='sm:grid-cols-[minmax(0,1.7fr)_0.6fr_repeat(4,minmax(0,1fr))]';
export default function PayrollYearOverview({year,data,openMonth,openRun}:{year:number;data:PayrollSavedYear;openMonth:(period:string)=>void;openRun:(run:RawRow)=>void}){
 const months=yearSummary(year,data);
 return <Card><CardHeader><CardTitle>{year} payroll by month</CardTitle><p className="text-sm text-muted-foreground">Select a month to see its saved payroll details.</p></CardHeader><CardContent>
  <div className={`hidden gap-3 border-b pb-2 text-xs font-medium text-muted-foreground sm:grid ${COLUMNS}`}><span>Month</span><span className="text-right">Staff paid</span><span className="text-right">Gross</span><span className="text-right">Claims</span><span className="text-right">CPF</span><span className="text-right">Bank total</span></div>
  <ul>{months.map(m=>{const has=m.totals.staff>0;return <li key={m.period} className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b py-3 sm:py-2 ${COLUMNS}`}>
   <div className="col-span-2 min-w-0 sm:col-span-1"><Button variant="link" className="h-auto p-0 text-left font-semibold" onClick={()=>m.run&&!m.historical?openRun(m.run):openMonth(m.period)}>{payslipMonthLabel(m.period)}</Button><p className="text-xs text-muted-foreground">{m.status}</p></div>
   {has&&([['Staff paid',String(m.paid)],['Gross',cash(m.totals.gross)],['Claims',cash(m.totals.claims)],['CPF',cash(m.totals.cpf)],['Bank total',cash(m.totals.net)]] as const).map(([name,value])=><p key={name} className="text-sm sm:text-right"><span className="block text-xs text-muted-foreground sm:hidden">{name}</span>{value}</p>)}
  </li>;})}</ul>
 </CardContent></Card>;
}
