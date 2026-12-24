import type {PayrollSavedYear,RawRow} from '@/lib/payroll.types';
import {normalisePayslips} from './payrollPayslips';
import {money} from './payrollRunCalculation';

const figure=(r:RawRow,key:string)=>Number(r['payroll_data']?.[key]??0);
/** Paid before payroll runs existed; these records are read-only and never recalculated. */
export const isHistorical=(r:RawRow)=>!r['run_id']&&!!r['salary_paid'];

export function savedTotals(rows:RawRow[]){
 const sum=(key:string)=>money(rows.reduce((s,r)=>s+figure(r,key),0));
 return{staff:new Set(rows.map(r=>r['employee_id'])).size,gross:sum('grossSalary'),claims:sum('approvedClaims'),employeeCPF:sum('employeeCPF'),employerCPF:sum('employerCPF'),cpf:sum('totalCPF'),net:sum('netSalary')};
}

/** Claims listed on the record that its bank amount did not pay, such as claims reimbursed in a later month. */
export function unpaidClaims(r:RawRow):number{
 const claims=figure(r,'approvedClaims');if(!claims)return 0;
 const before=figure(r,'grossSalary')-Number(r['payroll_data']?.['leaveRecovery']??0)-figure(r,'employeeCPF')-figure(r,'totalDeductions');
 return Math.abs(before-figure(r,'netSalary'))<0.02?claims:0;
}

export function sortStaff(rows:RawRow[]):RawRow[]{
 return[...rows].sort((a,b)=>Number(a['employee_type']==='Casual')-Number(b['employee_type']==='Casual')||String(a['employee_name']).localeCompare(String(b['employee_name']),undefined,{sensitivity:'base'}));
}

export interface PayrollMonthSummary{period:string;totals:ReturnType<typeof savedTotals>;paid:number;historical:number;unrecorded:number;run?:RawRow;status:string}
export function yearSummary(year:number,data:PayrollSavedYear):PayrollMonthSummary[]{
 const rows=normalisePayslips(data.records);
 return Array.from({length:12},(_,i)=>`${year}-${String(12-i).padStart(2,'0')}`).map(period=>{
  const own=rows.filter(r=>r['period']===period);const paid=own.filter(r=>r['salary_paid']).length;
  const run=data.runs.find(r=>r['period']===period&&r['kind']==='main');const historical=own.filter(isHistorical).length;
  const waiting=own.length-paid;const unrecorded=historical?Number(data.unrecorded[period]??0):0;
  const status=!own.length?run?'Draft':'No saved payroll':[waiting?`${waiting} awaiting payment`:'Paid',...(run?.['status']==='draft'&&!historical?['open for editing']:[]),...(unrecorded?[`${unrecorded} with no payment recorded`]:[])].join(' · ');
  return{period,totals:savedTotals(own),paid,historical,unrecorded,...(run?{run}:{}),status};
 });
}
