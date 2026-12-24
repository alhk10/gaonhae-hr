import {describe,it,expect} from 'vitest';
import {normalisePayslips} from './payrollPayslips';
import {savedTotals,sortStaff,unpaidClaims,yearSummary} from './payrollSavedMonths';
const saved=(id:string,month:string,data:object,extra:object={})=>({id,employee_id:id,employee_name:id,employee_type:'Full-Time',month,year:2026,salary_paid:true,payroll_data:data,...extra});
describe('Saved payroll months',()=>{
 it('totals each month exactly as saved, using the working record only where figures are missing',()=>{
  const records=[saved('a','August 2026',{grossSalary:3500.1,netSalary:2800.1,totalCPF:1295,approvedClaims:88.25}),saved('b','August 2026',{},{fallback_data:{grossPay:900,netPay:720,cpfEmployee:180,cpfEmployer:153}}),saved('c','November 2026',{netSalary:330,grossSalary:330})];
  const months=yearSummary(2026,{records,runs:[],unrecorded:{'2026-11':7}});const august=months.find(m=>m.period==='2026-08')!;
  expect(months).toHaveLength(12);expect(months[0]!.period).toBe('2026-12');expect(august.totals).toMatchObject({staff:2,gross:4400.1,net:3520.1,cpf:1628,claims:88.25});expect(august.status).toBe('Paid');
  expect(months.find(m=>m.period==='2026-11')!.status).toBe('Paid · 7 with no payment recorded');expect(months.find(m=>m.period==='2026-05')!.status).toBe('No saved payroll');
 });
 it('counts only recorded payments as paid, and does not list left-out staff for a month run through payroll steps',()=>{
  const records=[saved('a','2026-12',{netSalary:100},{run_id:'r'}),saved('b','2026-12',{netSalary:200},{run_id:'r',salary_paid:false})];
  const december=yearSummary(2026,{records,runs:[{id:'r',period:'2026-12',kind:'main',status:'confirmed'}],unrecorded:{}})[0]!;
  expect(december).toMatchObject({paid:1,historical:0,status:'1 awaiting payment',totals:{staff:2,net:300}});
 });
 it('flags claims listed on a payslip that the bank amount did not include',()=>{
  expect(unpaidClaims({payroll_data:{grossSalary:6800,netSalary:6800,employeeCPF:0,totalDeductions:0,approvedClaims:61}})).toBe(61);
  expect(unpaidClaims({payroll_data:{grossSalary:6800,netSalary:6861,employeeCPF:0,totalDeductions:0,approvedClaims:61}})).toBe(0);
 });
 it('lists full-time staff before casual staff',()=>{
  const rows=normalisePayslips([saved('CASUAL A','July 2026',{netSalary:1},{employee_type:'Casual'}),saved('FULL Z','July 2026',{netSalary:1})]);
  expect(sortStaff(rows).map(r=>r['employee_name'])).toEqual(['FULL Z','CASUAL A']);expect(savedTotals(rows).staff).toBe(2);
 });
});
