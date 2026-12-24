import type {RawRow} from '@/lib/payroll.types';
export function payrollPaymentState(record:RawRow,entries:RawRow[]){
 const own=entries.filter(e=>e['run_id']===record['run_id']&&e['employee_id']===record['employee_id']);
 const sent=own.length?Math.round(own.reduce((s,e)=>s+Number(e['amount']),0)*100)/100:record['salary_paid']?Number(record['payroll_data']?.['netSalary']??0):0;
 const due=Math.round((Number(record['payroll_data']?.['netSalary']??0)-sent)*100)/100;
 return{sent,due,settled:!!record['salary_paid']&&due===0,action:due<0?'repayment':sent>0?'topup':'salary' as 'salary'|'topup'|'repayment'};
}
