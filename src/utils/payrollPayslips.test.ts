import {describe,it,expect} from 'vitest';
import {normalisePayslips,payslipPeriod} from './payrollPayslips';
import {payrollPaymentState} from './payrollPaymentState';
const record=(id:string,month:string,data:object={},extra:object={})=>({id,month,year:2026,employee_id:'a',payroll_data:data,...extra});
describe('Latest saved payslips',()=>{
 it('normalises all saved month formats and sorts December first',()=>{expect(payslipPeriod('02',2026)).toBe('2026-02');expect(payslipPeriod('December 2026',2026)).toBe('2026-12');expect(normalisePayslips([record('n','November 2026'),record('d','2026-12')]).map(r=>r['id'])).toEqual(['d','n']);});
 it('keeps one latest month and reads missing paid figures without overwriting the saved record',()=>{const paid=record('paid','August 2026',{}, {salary_paid:true,fallback_data:{netPay:720,grossPay:900,cpfEmployee:180}});const out=normalisePayslips([paid,record('work','08',{netPay:720,grossPay:900})]);expect(out).toHaveLength(1);expect(out[0]?.['id']).toBe('paid');expect(out[0]?.['payroll_data']['netSalary']).toBe(720);expect(out[0]?.['fromWorking']).toBe(true);expect(paid.payroll_data).toEqual({});});
 it('keeps zero values and labels working copies rather than presenting them as issued',()=>{const r=normalisePayslips([record('w','07',{netPay:0,grossPay:0,cpfEmployee:0})])[0]!;expect(r['unconfirmed']).toBe(true);expect(r['hasFigures']).toBe(true);expect(r['payroll_data']['netSalary']).toBe(0);});
 it('never replaces a payment already made with a later run for the same month',()=>{const r=normalisePayslips([record('new','2026-11',{netSalary:0},{run_id:'r',salary_paid:true}),record('paid','November 2026',{netSalary:3800},{salary_paid:true})]);expect(r).toHaveLength(1);expect(r[0]?.['id']).toBe('paid');});
 it('uses the locked run over an unpaid working copy',()=>{const r=normalisePayslips([record('work','12',{netPay:100}),record('new','2026-12',{netSalary:120},{run_id:'r'})]);expect(r).toHaveLength(1);expect(r[0]?.['id']).toBe('new');});
 it('does not mix separate supplement payments or employee records',()=>{expect(normalisePayslips([record('main','2026-12',{netSalary:2400},{run_id:'main'}),record('supp','2026-12',{netSalary:100},{run_id:'supp',kind:'supplement'})])).toHaveLength(2);});
});
describe('Retained payroll payments',()=>{
 const rec={run_id:'r',employee_id:'a',salary_paid:true,payroll_data:{netSalary:2400}};
 it('keeps old payment settled when the new pay is unchanged',()=>{expect(payrollPaymentState(rec,[{run_id:'r',employee_id:'a',amount:2400}]).settled).toBe(true);});
 it('requires a top-up for higher pay, without charging full salary again',()=>{expect(payrollPaymentState({...rec,payroll_data:{netSalary:2480}},[{run_id:'r',employee_id:'a',amount:2400}])).toMatchObject({sent:2400,due:80,action:'topup',settled:false});});
 it('requires an explicit repayment for lower pay',()=>{expect(payrollPaymentState({...rec,payroll_data:{netSalary:2300}},[{run_id:'r',employee_id:'a',amount:2400}])).toMatchObject({due:-100,action:'repayment',settled:false});});
 it('cancels a payment not sent and excludes another employee',()=>{expect(payrollPaymentState({...rec,salary_paid:false},[{run_id:'r',employee_id:'a',amount:2400},{run_id:'r',employee_id:'a',amount:-2400},{run_id:'r',employee_id:'b',amount:100}])).toMatchObject({sent:0,due:2400,action:'salary',settled:false});});
});
