import {supabase} from '@/integrations/supabase/client';
import {formatPeriodForAPI} from '@/utils/periodUtils';
import type {PayrollAllowance} from '@/lib/payroll.types';
export const currentPayrollMonth=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit'}).format(new Date());
export async function loadPayrollAllowances(ids:string[],period?:string){
 const {data,error}=await supabase.rpc('payroll_allowance_items',{p_employees:ids,p_period:formatPeriodForAPI(period??currentPayrollMonth())});
 if(error)throw new Error(error.message);
 return data as unknown as Array<PayrollAllowance&{employee_id:string}>;
}
export async function replaceMonthlyAllowances(employeeId:string,period:string,items:PayrollAllowance[]){
 const {error}=await supabase.rpc('payroll_replace_month_allowances',{p_employee:employeeId,p_period:formatPeriodForAPI(period),p_items:items.map(i=>({name:i.name,amount:i.amount}))});if(error)throw new Error(error.message);
}