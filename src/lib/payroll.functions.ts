import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { attachPayrollAuth } from './payroll.auth';
import type { HolidayRecountPreview, PayrollBundle, PreparedPayroll } from './payroll.types';
import { preparePayroll } from '@/utils/payrollRunCalculation';
const runInput=z.object({runId:z.string().uuid()});
const employmentDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Choose a valid date');
export const savePayrollAllowance=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),period:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),name:z.string().trim().min(1),amount:z.number().nonnegative().max(9999999999.99).refine(v=>Math.abs(v*100-Math.round(v*100))<0.0001,'Use at most two decimal places'),scope:z.enum(['month','recurring']),action:z.enum(['add','update','stop'])}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_save_allowance',{p_employee:data.employeeId,p_period:data.period,p_name:data.name,p_amount:data.amount,p_scope:data.scope,p_action:data.action});if(error)throw new Error(error.message);return true;
});
const casualWorkInput=z.object({employeeId:z.string().min(1),date:employmentDate,branchId:z.string().min(1),checkIn:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),checkOut:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),bookingId:z.string().min(1).optional()}).refine(v=>v.checkOut>v.checkIn,'Clock-out must be after clock-in');
export const savePayrollCasualWork=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>casualWorkInput.parse(v)).handler(async({data,context})=>{
 const {data:result,error}=await context.supabase.rpc('payroll_save_casual_work',{p_employee:data.employeeId,p_date:data.date,p_branch:data.branchId,p_check_in:data.checkIn,p_check_out:data.checkOut,...(data.bookingId?{p_booking_id:data.bookingId}:{})});if(error)throw new Error(error.message);return result as {booking_id:string;amount:number};
});
export const removePayrollCasualWork=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),bookingId:z.string().min(1)}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_remove_casual_work',{p_employee:data.employeeId,p_booking_id:data.bookingId});if(error)throw new Error(error.message);return true;
});
export const previewPayrollHolidayRecount=createServerFn({method:'GET'}).middleware([attachPayrollAuth,requireSupabaseAuth]).handler(async({context}):Promise<HolidayRecountPreview>=>{
 const {data,error}=await context.supabase.rpc('payroll_holiday_recount_preview');if(error)throw new Error(error.message);return data as unknown as HolidayRecountPreview;
});
export const applyPayrollHolidayRecount=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({fingerprint:z.string().min(32).max(32)}).parse(v)).handler(async({data,context})=>{
 const {data:result,error}=await context.supabase.rpc('payroll_holiday_recount_apply',{p_fingerprint:data.fingerprint});if(error)throw new Error(error.message);return result;
});
export const setPayrollResignation=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),date:employmentDate}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_set_resignation',{p_employee:data.employeeId,p_date:data.date});if(error)throw new Error(error.message);return true;
});
export const updatePayrollMonthlySalary=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),salary:z.number().positive().max(9999999999.99).refine(v=>Math.abs(v*100-Math.round(v*100))<0.0001,'Use at most two decimal places'),start:employmentDate}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_update_monthly_salary',{p_employee:data.employeeId,p_salary:data.salary,p_start:data.start});if(error)throw new Error(error.message);return true;
});
export const openPayrollRun=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>z.object({period:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),kind:z.enum(['main','supplement'])}).parse(v)).handler(async({data,context})=>{
 const {data:id,error}=await context.supabase.rpc('payroll_open_run',{p_period:data.period,p_kind:data.kind});if(error)throw new Error(error.message);return id as string;
});
export const preparePayrollRun=createServerFn({method:'GET'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.parse(v)).handler(async({data,context}):Promise<PreparedPayroll>=>{
 const {data:raw,error}=await context.supabase.rpc('payroll_run_bundle',{p_run_id:data.runId});if(error)throw new Error(error.message);
 const bundle=raw as unknown as PayrollBundle;return {bundle,rows:bundle.run.status==='draft'?preparePayroll(bundle):bundle.history.filter(r=>r['run_id']===data.runId).map(r=>r['payroll_data'])};
});
export const savePayrollSettings=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>z.object({employeeId:z.string(),period:z.string().regex(/^20\d{2}-\d{2}$/),days:z.array(z.number().int().min(0).max(6)).min(1),leaveComplete:z.boolean(),recoveryReviewed:z.boolean(),salary:z.number().nonnegative().nullable()}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_save_settings',{p_employee:data.employeeId,p_period:data.period,p_days:data.days,p_leave_complete:data.leaveComplete,p_recovery_reviewed:data.recoveryReviewed,...(data.salary===null?{}:{p_salary:data.salary})});if(error)throw new Error(error.message);return true;
});
export const addPayrollLeave=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>z.object({employeeId:z.string(),type:z.string().min(1),start:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),end:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reason:z.string().trim().min(1),days:z.array(z.number().int().min(0).max(6)).min(1).max(7).refine(d=>new Set(d).size===d.length,'Choose each working day once').optional()}).parse(v)).handler(async({data,context})=>{
 const {data:id,error}=await context.supabase.rpc('payroll_add_leave',{p_employee:data.employeeId,p_type:data.type,p_start:data.start,p_end:data.end,p_reason:data.reason,...(data.days?{p_days:data.days}:{})});if(error)throw new Error(error.message);return id;
});
export const confirmPayrollRun=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.extend({fingerprint:z.string(),employeeIds:z.array(z.string()).min(1)}).parse(v)).handler(async({data,context})=>{
 const {data:raw,error}=await context.supabase.rpc('payroll_run_bundle',{p_run_id:data.runId});if(error)throw new Error(error.message);const bundle=raw as unknown as PayrollBundle;
 if(bundle.fingerprint!==data.fingerprint)throw new Error('Payroll inputs changed. Review and confirm the cards again.');
 const rows=preparePayroll(bundle).filter(r=>data.employeeIds.includes(r.employeeId));
 if(rows.length!==new Set(data.employeeIds).size||rows.some(r=>r.errors.length>0))throw new Error('Resolve employee exceptions before confirming payroll');
 const {error:saveError}=await context.supabase.rpc('payroll_confirm_run',{p_run_id:data.runId,p_fingerprint:data.fingerprint,p_rows:rows as any});if(saveError)throw new Error(saveError.message);return true;
});
export const payrollRunAction=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.extend({action:z.enum(['salary','cpf_submit','cpf_paid','close']),employeeId:z.string().optional(),reference:z.string().min(1),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_run_action',{p_run_id:data.runId,p_action:data.action,p_employee:data.employeeId??'',p_reference:data.reference,p_date:data.date});if(error)throw new Error(error.message);return true;
});
