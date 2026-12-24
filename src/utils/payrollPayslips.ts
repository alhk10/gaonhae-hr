import type {RawRow} from '@/lib/payroll.types';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function payslipPeriod(month:string,year:number):string|null{
 if(/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return month;
 if(/^\d{1,2}$/.test(month)&&+month>=1&&+month<=12)return`${year}-${month.padStart(2,'0')}`;
 const parts=month.split(' ');const n=MONTHS.indexOf(parts[0]??'');return n<0?null:`${parts[1]??year}-${String(n+1).padStart(2,'0')}`;
}
export const payslipMonthLabel=(p:string)=>`${MONTHS[Number(p.slice(5))-1]??p} ${p.slice(0,4)}`;
export function normalisePayslips(records:RawRow[]):RawRow[]{
 const grouped=new Map<string,RawRow[]>();
 for(const r of records){const period=payslipPeriod(String(r['month']),Number(r['year']));if(!period)continue;const key=`${r['employee_id']}:${period}:${r['kind']==='supplement'?r['run_id']:'main'}`;grouped.set(key,[...(grouped.get(key)??[]),{...r,period}]);}
 return [...grouped.values()].map<RawRow>(group=>{
  // A payment already made keeps its own payslip; a later run for the same month never replaces it.
  const r=group.sort((a,b)=>Number(!b['run_id']&&!!b['salary_paid'])-Number(!a['run_id']&&!!a['salary_paid'])||Number(!!b['run_id'])-Number(!!a['run_id'])||Number(!!b['salary_paid'])-Number(!!a['salary_paid'])||Number(!!b['is_locked'])-Number(!!a['is_locked'])||String(b['updated_at']).localeCompare(String(a['updated_at'])))[0]!;
  const raw=r['payroll_data']??{};const fallback=r['fallback_data']??group.find(x=>x['payroll_data']?.['netSalary']!=null||x['payroll_data']?.['netPay']!=null)?.['payroll_data'];
  const missing=raw['netSalary']==null&&raw['netPay']==null;const data=missing&&fallback?{...fallback,...raw}:raw;
  return {...r,fromWorking:missing&&!!fallback,hasFigures:data['netSalary']!=null||data['netPay']!=null,unconfirmed:!r['run_id']&&!r['salary_paid']&&!r['is_locked'],payroll_data:{...data,baseSalary:data['baseSalary']??data['contractBase']??0,grossSalary:data['grossSalary']??data['grossPay']??0,netSalary:data['netSalary']??data['netPay']??0,employeeCPF:data['employeeCPF']??data['cpfEmployee']??0,employerCPF:data['employerCPF']??data['cpfEmployer']??0,totalCPF:data['totalCPF']??Number(data['employeeCPF']??data['cpfEmployee']??0)+Number(data['employerCPF']??data['cpfEmployer']??0)}};
 }).sort((a,b)=>String(b['period']).localeCompare(String(a['period']))||String(a['employee_name']).localeCompare(String(b['employee_name'])));
}
