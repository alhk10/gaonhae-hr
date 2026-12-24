import type { PayrollPreview } from '@/lib/payroll.types';
import { formatDate } from './dateFormat';
import { payrollMonthEnd } from './payrollRunCalculation';
const escapeCsv=(v:unknown)=>{const text=String(v??'');return `"${(typeof v==='string'&&/^[=+@\-]/.test(text)?"'"+text:text).replaceAll('"','""')}"`;};
export function payrollCsv(rows:PayrollPreview[],mode:'bank'|'cpf'|'review'){
 const heads=mode==='bank'?['Employee','Bank','Account','Payment amount','Payroll month']:mode==='cpf'?['Employee','NRIC','Contribution month','Actual OW','AW','Employee CPF','Employer CPF','Total CPF']:['Employee','Type','Gross salary','Leave recovery','Claims','Employee CPF','Employer CPF','Deductions','Bank amount','Allowance items','Pay basis','Paid leave','Encashment'];
 const data=rows.map(r=>mode==='bank'?[r.name,r.employee['bank_name'],r.employee['bank_account'],r.netSalary,r.period]:mode==='cpf'?[r.name,r.employee['nric'],r.period,r.ordinaryWages,r.additionalWages,r.employeeCPF,r.employerCPF,r.totalCPF]:[r.name,r.type,r.grossSalary,r.leaveRecovery,r.approvedClaims,r.employeeCPF,r.employerCPF,r.totalDeductions,r.netSalary,r.allowances.map(a=>`${a.name}: S$${a.amount.toFixed(2)} (${a.baseline?'recurring employee':a.origin_month?`carried from ${a.origin_month}`:'this month'})`).join('; '),r.payBasis??r.type,r.paidLeaveAmount??0,r.encashmentAmount]);
 return '\uFEFF'+[heads,...data].map(row=>row.map(escapeCsv).join(',')).join('\r\n');
}
export function downloadPayrollCsv(rows:PayrollPreview[],mode:'bank'|'cpf'|'review',period:string){
 const blob=new Blob([payrollCsv(rows,mode)],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`payroll-${mode}-${period}.csv`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function downloadPayrollPayslip(row:PayrollPreview, actualDate?:string, paymentReference?:string){
 const {default:jsPDF}=await import('jspdf');const doc=new jsPDF({compress:true});let y=18;
 const line=(text:string)=>{if(y>275){doc.addPage();y=18;}const lines=doc.splitTextToSize(text,180);doc.text(lines,15,y);y+=lines.length*5;};
 doc.setFontSize(13);line('GAONHAE TAEKWONDO LLP — PAYSLIP');doc.setFontSize(10);
 line(`${row.name} | ${row.period} | ${row.type}`);
 line(`Salary period: ${formatDate(row.period+'-01')} to ${formatDate(payrollMonthEnd(row.period))}`);
 line(`Actual payment date: ${actualDate?formatDate(actualDate):'See recorded payment history'} | Reference: ${paymentReference??'Not recorded'}`);
 line(`Pay basis: ${row.payBasis??row.type} | Paid leave: S$${Number(row.paidLeaveAmount??0).toFixed(2)} | Encashment: S$${row.encashmentAmount.toFixed(2)}`);
 line(`Monthly basic salary: S$${row.baseSalary.toFixed(2)} | Allowances: S$${row.totalAllowances.toFixed(2)}`);
 for(const a of row.allowances)line(`Allowance: ${a.name} | S$${a.amount.toFixed(2)} | ${a.baseline?'recurring employee allowance':a.origin_month?`carried from ${a.origin_month}`:'added or updated this month'}`);
 for(const [label,value] of [['Gross salary',row.grossSalary],['No-pay leave recovery',-row.leaveRecovery],['Approved reimbursements',row.approvedClaims],['Employee CPF',-row.employeeCPF],['Other deductions',-row.totalDeductions],['Bank amount',row.netSalary],['Employer CPF',row.employerCPF]])line(`${label}: S$${Number(value).toFixed(2)}`);
 line(`CPF month: ${row.period}; OW S$${row.ordinaryWages.toFixed(2)}; AW S$${row.additionalWages.toFixed(2)}`);
 line('Leave records');for(const l of row.leave)line(`${l['type']}: ${formatDate(l['start_date'])}–${formatDate(l['end_date'])}, ${l['leave_hours']!=null?`${l['leave_hours']} hour(s)`:`${l['days_requested']} day(s)`}, ${l['status']}`);
 line('Claims');for(const c of row.claims)line(`${c['type']} | ${formatDate(c['submitted_date'])} | S$${Number(c['amount']).toFixed(2)} | ${c['status']} | ${c['payrollEligible']&&c['status']==='Approved'?'included in this run':'excluded / already allocated'}`);
 for(const b of row.slots)line(`${formatDate(b['date'])} | ${b['branch_name']} | ${Number(b['hours']??0).toFixed(2)}h | S$${Number(b['pay']).toFixed(2)}${b['carryover']?' | carried over':''}`);
 doc.save(`payslip-${row.employeeId}-${row.period}.pdf`);
}
