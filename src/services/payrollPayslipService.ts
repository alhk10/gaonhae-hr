import {supabase} from '@/integrations/supabase/client';
import type {RawRow} from '@/lib/payroll.types';
import {normalisePayslips} from '@/utils/payrollPayslips';
export async function loadPayrollPayslips(year:number,employeeId?:string){
 const all:RawRow[]=[];
 for(let page=0;;page++){
  const {data,error}=await supabase.rpc('payroll_payslip_records',{p_year:year,p_page:page,...(employeeId?{p_employee:employeeId}:{})});if(error)throw new Error(error.message);
  const rows=data as unknown as RawRow[];all.push(...rows);if(rows.length<200)break;
 }
 return normalisePayslips(all);
}
