import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { attachPayrollAuth } from './payroll.auth';
import type { HolidayRecountPreview, PayrollBundle, PayrollReview, PayrollSavedMonth, PayrollSavedYear, PreparedPayroll } from './payroll.types';
import { preparePayroll } from '@/utils/payrollRunCalculation';
import { payrollReviewFingerprint, reviewState } from '@/utils/payrollReview';
const runInput=z.object({runId:z.string().uuid()});
const employmentDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,'Choose a valid date');
export const savePayrollAllowance=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),period:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),name:z.string().trim().min(1),amount:z.number().nonnegative().max(9999999999.99).refine(v=>Math.abs(v*100-Math.round(v*100))<0.0001,'Use at most two decimal places'),scope:z.enum(['month','recurring']),action:z.enum(['add','update','stop'])}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_save_allowance',{p_employee:data.employeeId,p_period:data.period,p_name:data.name,p_amount:data.amount,p_scope:data.scope,p_action:data.action});if(error)throw new Error(error.message);return true;
});
const casualWorkInput=z.object({employeeId:z.string().min(1),date:employmentDate,branchId:z.string().min(1),checkIn:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),checkOut:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),bookingId:z.string().min(1).optional()}).refine(v=>v.checkOut>v.checkIn,'Clock-out must be after clock-in');
export const savePayrollCasualWork=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>casualWorkInput.parse(v)).handler(async({data,context})=>{
 const {data:result,error}=await context.supabase.rpc('payroll_save_casual_work',{p_employee:data.employeeId,p_date:data.date,p_branch:data.branchId,p_check_in:data.checkIn,p_check_out:data.checkOut,...(data.bookingId?{p_booking_id:data.bookingId}:{})});if(error)throw new Error(error.message);return result as {booking_id:string;amount:number};
});
const attendanceSnapshotInput=z.object({bookings:z.array(z.object({id:z.string(),branch:z.string().nullable(),status:z.string().nullable()})).max(100),attendance:z.array(z.object({id:z.string(),checkIn:z.string().nullable(),checkOut:z.string().nullable(),location:z.string().nullable(),status:z.string().nullable()})).max(100)});
export const savePayrollCasualWorkBatch=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),changes:z.array(z.object({action:z.enum(['save','remove']),date:employmentDate,expected:attendanceSnapshotInput,bookingId:z.string().min(1).optional(),branchId:z.string().min(1).optional(),checkIn:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),checkOut:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional()}).superRefine((c,ctx)=>{if(c.action==='remove'?!c.bookingId:!c.branchId||!c.checkIn||!c.checkOut||c.checkOut<=c.checkIn)ctx.addIssue({code:'custom',message:'Check attendance details'});})).min(1).max(100)}).parse(v)).handler(async({data,context})=>{
 const {data:result,error}=await context.supabase.rpc('payroll_save_casual_work_batch',{p_employee:data.employeeId,p_changes:data.changes});if(error)throw new Error(error.message);return result;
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
export const getPayrollYear=createServerFn({method:'GET'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({year:z.number().int().min(2000).max(2099)}).parse(v)).handler(async({data,context}):Promise<PayrollSavedYear>=>{
 const {data:saved,error}=await context.supabase.rpc('payroll_saved_year',{p_year:data.year});if(error)throw new Error(error.message);return saved as unknown as PayrollSavedYear;
});
export const getPayrollMonth=createServerFn({method:'GET'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({period:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/)}).parse(v)).handler(async({data,context}):Promise<PayrollSavedMonth>=>{
 const {data:saved,error}=await context.supabase.rpc('payroll_saved_month',{p_period:data.period});if(error)throw new Error(error.message);return saved as unknown as PayrollSavedMonth;
});
export const preparePayrollRun=createServerFn({method:'GET'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.parse(v)).handler(async({data,context}):Promise<PreparedPayroll>=>{
 const {data:raw,error}=await context.supabase.rpc('payroll_run_bundle',{p_run_id:data.runId});if(error)throw new Error(error.message);
 const bundle=raw as unknown as PayrollBundle;
 const locked=bundle.history.filter(r=>r['run_id']===data.runId);
 if(bundle.run.status!=='draft')return {bundle,rows:locked.map(r=>r['payroll_data']),reviews:[],fingerprints:{}};
 const {data:reviews,error:reviewError}=await context.supabase.from('payroll_run_reviews').select('*').eq('run_id',data.runId);if(reviewError)throw new Error(reviewError.message);
 const rows=preparePayroll(bundle).map(r=>locked.find(h=>h['employee_id']===r.employeeId)?.['payroll_data']??r);const fingerprints=Object.fromEntries(await Promise.all(rows.map(async r=>[r.employeeId,await payrollReviewFingerprint(bundle,r)] as const)));
 return {bundle,rows,reviews:reviews as PayrollReview[],fingerprints};
});
export const savePayrollReview=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.extend({employeeId:z.string().min(1),fingerprint:z.string().regex(/^[0-9a-f]{64}$/).nullable()}).parse(v)).handler(async({data,context}):Promise<PayrollReview|null>=>{
 if(data.fingerprint!==null){
  const {data:raw,error}=await context.supabase.rpc('payroll_run_bundle',{p_run_id:data.runId});if(error)throw new Error(error.message);
  const bundle=raw as unknown as PayrollBundle;const row=preparePayroll(bundle).find(r=>r.employeeId===data.employeeId);
  if(!row||await payrollReviewFingerprint(bundle,row)!==data.fingerprint)throw new Error('This employee’s details changed. Check the updated card, then confirm again.');
  if(row.errors.length>0)throw new Error('Resolve this employee’s exceptions before confirming');
 }
 const {data:saved,error}=await context.supabase.rpc('payroll_save_review',{p_run_id:data.runId,p_employee:data.employeeId,...(data.fingerprint===null?{}:{p_fingerprint:data.fingerprint})});if(error)throw new Error(error.message);
 return saved as unknown as PayrollReview|null;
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
 const locked=bundle.history.filter(r=>r['run_id']===data.runId);
 const ids=data.employeeIds.filter(id=>!locked.some(h=>h['employee_id']===id));
 const rows=preparePayroll(bundle).filter(r=>ids.includes(r.employeeId));
 if(rows.length!==new Set(ids).size||rows.some(r=>r.errors.length>0))throw new Error('Resolve employee exceptions before confirming payroll');
 const {data:reviews,error:reviewError}=await context.supabase.from('payroll_run_reviews').select('*').eq('run_id',data.runId);if(reviewError)throw new Error(reviewError.message);
 const reviewed=await Promise.all(rows.map(async r=>({...r,reviewFingerprint:await payrollReviewFingerprint(bundle,r)})));
 if(reviewed.some(r=>reviewState(reviews as PayrollReview[],{[r.employeeId]:r.reviewFingerprint},r.employeeId)!=='confirmed'))throw new Error('Confirm each employee again before locking payroll');
 const {error:saveError}=await context.supabase.rpc('payroll_confirm_run',{p_run_id:data.runId,p_fingerprint:data.fingerprint,p_rows:reviewed as any});if(saveError)throw new Error(saveError.message);return true;
});
export const payrollRunAction=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator((v)=>runInput.extend({action:z.enum(['salary','topup','repayment','cpf_submit','cpf_paid','close']),employeeId:z.string().optional(),reference:z.string().min(1),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_run_action',{p_run_id:data.runId,p_action:data.action,p_employee:data.employeeId??'',p_reference:data.reference,p_date:data.date});if(error)throw new Error(error.message);return true;
});

export const saveCasualPay=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),start:employmentDate,values:z.object({basis:z.enum(['monthly','slot']),salary:z.number().nonnegative().nullable(),weekly_hours:z.number().positive().lt(35),full_time_weekly_hours:z.number().min(35),full_time_day_hours:z.number().positive(),comparison_leave_days:z.number().min(7),contract_leave_days:z.number().nonnegative(),basic_hourly_rate:z.number().positive(),gross_hourly_rate:z.number().positive(),comparison_reviewed:z.literal(true),opening_leave_hours:z.number().nonnegative().max(1000).nullable()})}).parse(v)).handler(async({data,context})=>{const {error}=await context.supabase.rpc('payroll_save_casual_pay',{p_employee:data.employeeId,p_start:data.start,p_values:data.values});if(error)throw new Error(error.message);return true;});
export const addCasualLeave=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),type:z.string().min(1),start:employmentDate,end:employmentDate,reason:z.string().trim().min(1),hoursPerDay:z.number().positive()}).parse(v)).handler(async({data,context})=>{const {data:result,error}=await context.supabase.rpc('payroll_add_casual_leave',{p_employee:data.employeeId,p_type:data.type,p_start:data.start,p_end:data.end,p_reason:data.reason,p_hours_per_day:data.hoursPerDay});if(error)throw new Error(error.message);return result;});
export const encashPayrollLeave=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),period:z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),quantity:z.number().positive(),rate:z.number().positive(),reason:z.string().trim().min(1),agreed:z.literal(true)}).parse(v)).handler(async({data,context})=>{const {data:result,error}=await context.supabase.rpc('payroll_encash_leave',{p_employee:data.employeeId,p_period:data.period,p_quantity:data.quantity,p_rate:data.rate,p_reason:data.reason,p_agreed:data.agreed});if(error)throw new Error(error.message);return result;});
export const cancelPayrollEncashment=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({id:z.string().uuid()}).parse(v)).handler(async({data,context})=>{const {error}=await context.supabase.rpc('payroll_cancel_encashment',{p_id:data.id});if(error)throw new Error(error.message);return true;});
export const savePayrollCpfYear=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>z.object({employeeId:z.string().min(1),year:z.number().int(),annualOW:z.number().nonnegative().max(102000),priorAW:z.number().nonnegative().max(102000)}).parse(v)).handler(async({data,context})=>{const {error}=await context.supabase.rpc('payroll_save_cpf_year',{p_employee:data.employeeId,p_year:data.year,p_annual_ow:data.annualOW,p_prior_aw:data.priorAW});if(error)throw new Error(error.message);return true;});

export const unlockPayrollRun=createServerFn({method:'POST'}).middleware([attachPayrollAuth,requireSupabaseAuth]).inputValidator(v=>runInput.extend({employees:z.array(z.object({employeeId:z.string().min(1),paymentChoice:z.enum(['sent','not_sent'])})).max(100),reason:z.string().trim().min(1).max(2000)}).parse(v)).handler(async({data,context})=>{
 const {error}=await context.supabase.rpc('payroll_unlock_run',{p_run:data.runId,p_employees:data.employees,p_reason:data.reason});if(error)throw new Error(error.message);return true;
});
