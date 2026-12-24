import type { PayrollPreview, RawRow } from '@/lib/payroll.types';
import {payslipMonthLabel} from './payrollPayslips';
import {unpaidClaims} from './payrollSavedMonths';
import { formatDate } from './dateFormat';
import { payrollMonthEnd } from './payrollRunCalculation';
const escapeCsv=(v:unknown)=>{const text=String(v??'');return `"${(typeof v==='string'&&/^[=+@\-]/.test(text)?"'"+text:text).replaceAll('"','""')}"`;};
export function payrollCsv(rows:PayrollPreview[],mode:'bank'|'cpf'|'review'){
 const heads=mode==='bank'?['Employee','Bank','Account','Payment amount','Payroll month']:mode==='cpf'?['Employee','NRIC','Contribution month','Actual OW','AW','Employee CPF','Employer CPF','Total CPF']:['Employee','Type','Gross salary','Leave recovery','Claims','Employee CPF','Employer CPF','Deductions','Bank amount','Allowance items','Pay basis','Paid leave','Encashment'];
 const data=rows.map(r=>mode==='bank'?[r.name,r.employee['bank_name'],r.employee['bank_account'],r.netSalary,r.period]:mode==='cpf'?[r.name,r.employee['nric'],r.period,r.ordinaryWages,r.additionalWages,r.employeeCPF,r.employerCPF,r.totalCPF]:[r.name,r.type,r.grossSalary,r.leaveRecovery,r.approvedClaims,r.employeeCPF,r.employerCPF,r.totalDeductions,r.netSalary,r.allowances.map(a=>`${a.name}: S$${a.amount.toFixed(2)} (${a.baseline?'recurring employee':a.origin_month?`carried from ${a.origin_month}`:'this month'})`).join('; '),r.payBasis??r.type,r.paidLeaveAmount??0,r.encashmentAmount]);
 return '\uFEFF'+[heads,...data].map(row=>row.map(escapeCsv).join(',')).join('\r\n');
}
export function downloadPayrollCsv(rows:PayrollPreview[],mode:'bank'|'cpf'|'review',period:string){
 saveCsv(payrollCsv(rows,mode),`payroll-${mode}-${period}.csv`);
}
export function savedMonthCsv(rows:RawRow[]){
 const heads=['Employee','Type','Payroll month','Gross salary','Allowances','Claims','Deductions','Employee CPF','Employer CPF','Bank amount','Salary paid on','Payment reference','CPF payment'];
 const list=rows.map(r=>{const d=r['payroll_data'];return[r['employee_name'],r['employee_type'],payslipMonthLabel(r['period']),d['grossSalary'],d['totalAllowances']??0,d['approvedClaims']??0,d['totalDeductions']??0,d['employeeCPF'],d['employerCPF'],d['netSalary'],r['salary_paid']?formatDate(d['salaryPaymentDate']??r['salary_paid_at']):'Awaiting payment',d['salaryReference']??'Not recorded',r['cpf_paid']?'Paid':'Not recorded'];});
 return '\uFEFF'+[heads,...list].map(row=>row.map(escapeCsv).join(',')).join('\r\n');
}
export const downloadSavedMonth=(rows:RawRow[],period:string)=>saveCsv(savedMonthCsv(rows),`payroll-saved-${period}.csv`);
function saveCsv(text:string,name:string){
 const blob=new Blob([text],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
type PayslipRow=PayrollPreview&{claimsExcluded?:boolean};
export async function buildPayrollPayslip(row:PayslipRow,actualDate?:string,paymentReference?:string){
 const {default:jsPDF}=await import('jspdf');const {default:autoTable}=await import('jspdf-autotable');
 const doc=new jsPDF({format:'a5',compress:true});
 try {const img=new Image();img.src='/images/company-logo.jpg';await img.decode();doc.addImage(img,'JPEG',12,8,23,16);}catch{/* The company name remains visible if the saved logo is unavailable. */}
 doc.setFontSize(11);doc.text('GAONHAE TAEKWONDO LLP',40,14);doc.setFontSize(9);doc.text('PAYSLIP',40,20);
 const cash=(n:unknown)=>`S$${Number(n??0).toFixed(2)}`;
 const body:string[][]=[['Employee',row.name],['Payroll month',payslipMonthLabel(row.period)],['Salary period',`${formatDate(row.period+'-01')} to ${formatDate(payrollMonthEnd(row.period))}`],['Payment date',actualDate?formatDate(actualDate):'Not recorded'],['Payment reference',paymentReference??'Not recorded'],['Pay basis',row.payBasis==='slot'?'Per slot booking':'Monthly salary'],['Basic salary',cash(row.baseSalary)],...row.allowances.map(a=>[a.name,cash(a.amount)]),['Total allowances',cash(row.totalAllowances)],['Paid leave',cash(row.paidLeaveAmount)],['Leave encashment',cash(row.encashmentAmount)],['Gross salary',cash(row.grossSalary)],['No-pay leave recovery',cash(row.leaveRecovery)],[row.claimsExcluded?'Approved claims (not in bank amount)':'Approved reimbursements',cash(row.approvedClaims)],['Employee CPF',cash(row.employeeCPF)],...row.deductions.map(a=>[a.name,cash(a.amount)]),['Other deductions',cash(row.totalDeductions)],['Bank amount',cash(row.netSalary)],['Employer CPF',cash(row.employerCPF)],['Total CPF',cash(row.totalCPF)],['CPF contribution month',payslipMonthLabel(row.period)]];
 autoTable(doc,{startY:28,body,margin:12,theme:'plain',styles:{fontSize:8,cellPadding:1.6},columnStyles:{0:{cellWidth:61}},didParseCell:data=>{if(['Bank amount','Gross salary','Total CPF'].includes(Array.isArray(data.row.raw)?String(data.row.raw[0]):''))data.cell.styles.fontStyle='bold';}});
 const y=()=>Number((doc as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY)+5;
 if(row.slots.length)autoTable(doc,{startY:y(),head:[['Work date','Branch','Hours','Pay']],body:row.slots.map(b=>[formatDate(b['date']),String(b['branch_name']??b['branchName']??''),Number(b['hours']??b['hoursWorked']??0).toFixed(2),cash(b['pay'])]),margin:12,styles:{fontSize:7,cellPadding:1.5}});
 if(row.leave.length)autoTable(doc,{startY:y(),head:[['Leave','Dates','Quantity']],body:row.leave.map(l=>[String(l['type']),`${formatDate(l['start_date'])} - ${formatDate(l['end_date'])}`,l['leave_hours']!=null?`${l['leave_hours']} hours`:`${l['days_requested']} days`]),margin:12,styles:{fontSize:7,cellPadding:1.5}});
 return doc;
}
export async function downloadPayrollPayslip(row:PayslipRow,actualDate?:string,paymentReference?:string){
 const doc=await buildPayrollPayslip(row,actualDate,paymentReference);doc.save(`payslip-${row.employeeId}-${row.period}.pdf`);
}
export async function downloadSavedPayslip(record:RawRow){
 const d=record['payroll_data']??{};
 const row={...d,employeeId:record['employee_id'],name:d['name']??record['employee']?.['name']??record['employee_name'],type:d['type']??record['employee_type'],payBasis:d['payBasis']??((d['type']??record['employee_type'])==='Casual'?'slot':'monthly'),claimsExcluded:unpaidClaims(record)>0,period:record['period'],baseSalary:d['baseSalary']??0,totalAllowances:d['totalAllowances']??0,totalDeductions:d['totalDeductions']??0,grossSalary:d['grossSalary']??0,netSalary:d['netSalary']??0,employeeCPF:d['employeeCPF']??0,employerCPF:d['employerCPF']??0,totalCPF:d['totalCPF']??0,approvedClaims:d['approvedClaims']??0,encashmentAmount:d['encashmentAmount']??0,leaveRecovery:d['leaveRecovery']??d['unpaidDeduction']??0,allowances:d['allowances']??[],deductions:d['deductions']??[],slots:d['slots']??d['slotBreakdown']??[],leave:d['leave']??[]} as PayslipRow;
 await downloadPayrollPayslip(row,d['salaryPaymentDate']??record['salary_paid_at'],d['salaryReference']);
}
