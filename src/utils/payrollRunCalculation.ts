import type { PayrollBundle, PayrollPreview, PayrollSource, RawRow } from '@/lib/payroll.types';
import { calculateCPF } from './cpfCalculations';
import { formatPeriodForAPI } from './periodUtils';
export const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const normalizePayrollMonth = (p: string) => formatPeriodForAPI(p);
export const payrollMonthEnd = (period: string) => new Date(Date.UTC(+period.slice(0, 4), +period.slice(5, 7), 0)).toISOString().slice(0, 10);
export function workingDates(start: string, end: string, days: number[]): string[] {
  const out: string[] = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86400000) {
    const date = new Date(t); if (days.includes(date.getUTCDay())) out.push(date.toISOString().slice(0, 10));
  } return out;
}
export function momNoPay(gross: number, noPayDays: number, scheduledDays: number) {
  if (!Number.isFinite(gross) || gross < 0 || scheduledDays <= 0 || noPayDays < 0 || noPayDays > scheduledDays) throw new Error('Check gross salary and scheduled/no-pay working days');
  return money(gross * noPayDays / scheduledDays);
}
export const payrollDates = (period: string, kind = 'main') => {
  const next = new Date(Date.UTC(+period.slice(0,4), +period.slice(5,7), 1)).toISOString().slice(0,10);
  return { cutoff: period.endsWith('-12') && kind === 'main' ? `${period}-24` : payrollMonthEnd(period), paymentDate: kind === 'supplement' ? `${next.slice(0,7)}-07` : period.endsWith('-12') ? `${period}-24` : `${next.slice(0,7)}-02` };
};
const num = (r: RawRow | undefined, key: string, fallback = 0) => Number(r?.[key] ?? fallback);
const employeeRows = (rows: RawRow[], id: string) => rows.filter(r => r['employee_id'] === id);
const sumItems = (rows: RawRow[]) => money(rows.reduce((s,r) => s+num(r,'amount'),0));
const partnerClaim = (e: RawRow, c: RawRow) => /partner/i.test(e['position'] ?? '') && ['Transport','Office Stationeries','Training Equipment','Other Business Expense'].includes(c['type']);
const matchedMonth = (r: RawRow, p: string) => { try { return normalizePayrollMonth(r['month'] ?? '') === p; } catch { return false; } };
export function salaryEffectiveMonth(date: string): string {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new Error('Choose a valid salary start date');
 return date.endsWith('-01')?date.slice(0,7):new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),1)).toISOString().slice(0,7);
}
export function datedSalary(changes:RawRow[],id:string,period:string):number|undefined {
 const change=employeeRows(changes,id).filter(c=>c['effective_month']<=period).sort((a,b)=>String(b['effective_month']).localeCompare(String(a['effective_month'])))[0];
 return change?Number(change['salary']):undefined;
}
export function workingWeekFor(bundle:PayrollBundle,employeeId:string,period:string):{days:number[];sourceMonth:string|null}{
 const resolved=bundle.working_weeks?.find(w=>w.employee_id===employeeId&&w.month===period);
 if(resolved)return{days:resolved.days,sourceMonth:resolved.source==='dated'?resolved.source_month??null:null};
 const latest=employeeRows(bundle.overrides,employeeId).filter(o=>o['month']<=period&&Array.isArray(o['working_days'])&&o['working_days'].length).sort((a,b)=>String(a['month']).localeCompare(String(b['month']))).at(-1);
 const days=latest?.['working_days']??bundle.employees.find(e=>e['id']===employeeId)?.['payroll_working_days']??[];
 return{days:Array.isArray(days)?days:[],sourceMonth:latest?.['month']??null};
}
export function casualSetting(bundle:PayrollBundle,id:string,period:string):RawRow|undefined {return employeeRows(bundle.casual_settings??[],id).filter(s=>s['effective_month']<=period).sort((a,b)=>String(a['effective_month']).localeCompare(String(b['effective_month']))).at(-1);}
export function preparePayroll(bundle: PayrollBundle): PayrollPreview[] {
 const { run } = bundle;
 // Staff already paid for this month before payroll runs existed are corrected through a supplement, never paid again here.
 const settled=new Set(run.kind==='main'?bundle.history.filter(h=>!h['run_id']&&h['salary_paid']&&matchedMonth(h,run.period)).map(h=>h['employee_id']):[]);
 return bundle.employees.filter(e=>!settled.has(e['id'])).map(e => {
  const id: string = e['id']; const period = run.period; const end = payrollMonthEnd(period);
  const ownHistory = employeeRows(bundle.history,id);
  const paidHistory = ownHistory.filter(h => h['salary_paid'] && h['run_id'] !== run.id);
  const allocations = employeeRows(bundle.allocations,id).filter(a => ['reserved','paid'].includes(a['state']) && a['run_id'] !== run.id);
  const used = (type: string, source: string) => allocations.some(a => a['source_type']===type && a['source_id']===source);
  const sources: PayrollSource[]=[]; const errors:string[]=[]; const warnings:string[]=[];
  const settings = employeeRows(bundle.overrides,id).find(o => matchedMonth(o,period)) ?? {};
  const monthRecords = paidHistory.filter(h=>matchedMonth(h,period));
  const historicalMain = monthRecords.some(h=>!h['run_id']);
  const full = e['type']==='Full-Time';
  const casual=casualSetting(bundle,id,period); const monthly=full||casual?.['basis']==='monthly';
  const balance=bundle.leave_balances?.find(b=>b['employee_id']===id);
  if(balance?.['error'])warnings.push(String(balance['error']));
  const currentWeek=workingWeekFor(bundle,id,period);
  const week: number[] = currentWeek.days;
  if(run.kind==='supplement'&&ownHistory.some(h=>h['run_id']&&h['run_id']!==run.id&&!h['salary_paid']&&matchedMonth(h,period)))errors.push('Complete earlier salary payments before confirming a supplement.');
  if(monthly && !week.length) errors.push('Set and verify the working week for MOM calculations.');
  const scheduled=workingDates(`${period}-01`,end,week);
  const employed=scheduled.filter(d=>d >= (e['join_date']??`${period}-01`) && d <= (e['resign_date']??end));
  const datedBase=full?datedSalary(bundle.salary_changes??[],id,period):casual?.['salary']!=null?Number(casual['salary']):undefined;
  const base = num(settings,'base_salary',datedBase??num(e,'base_salary'));
  if(datedBase!==undefined && settings['base_salary']!=null)warnings.push('This month’s salary override takes precedence over the dated monthly salary.');
  if(monthly && base<=0) errors.push('Set a positive monthly salary.');
  if(!e['bank_account'] || !e['bank_name']) errors.push('Bank details are missing.');
  const allowanceItems:RawRow[] = bundle.allowance_months?.find(m=>m.employee_id===id&&m.month===period)?.items ?? settings['allowances'] ?? employeeRows(bundle.allowances,id);
  const deductionItems:RawRow[] = settings['deductions'] ?? employeeRows(bundle.deductions,id);
  let allowances=sumItems(allowanceItems), deductions=sumItems(deductionItems);
  const leave=employeeRows(bundle.leave,id).sort((a,b)=>String(a['start_date']).localeCompare(String(b['start_date'])));
  let annualTaken=0; let leaveRecovery=0; let currentLeaveDeduction=0;
  const annualEntitlement=Number(full?bundle.entitlements[id]??0:balance?.['entitlement']??0);
  const settlement=period.endsWith('-12') || (e['resign_date'] && String(e['resign_date']).slice(0,7)===period);
  if(e['resign_date']&&String(e['resign_date']).slice(0,7)===period)warnings.push('Resignation final-pay deadlines override the planned monthly date. Verify and record the actual final payment date.');
  if(monthly && settlement && !settings['leave_records_complete']) errors.push('Confirm the year’s leave records are complete.');
  const monthUnpaid: Record<string,number>={};
  for(const l of leave) {
   if(l['status']!=='Approved') continue;
   if(/annual/i.test(l['type'])) annualTaken+=full?num(l,'days_requested'):num(l,'leave_hours');
   if(!/unpaid|no.?pay/i.test(l['type'])) continue;
   const dates=workingDates(l['start_date'],l['end_date'],[0,1,2,3,4,5,6]).filter(d=>{const m=d.slice(0,7);const originalWeek=workingWeekFor(bundle,id,m).days;if(!originalWeek.length&&settlement)errors.push(`Verify original working week for ${m} before recovering no-pay leave.`);return originalWeek.includes(new Date(d).getUTCDay())&&!bundle.holidays.some(h=>h['date']===d);});
   if(dates.length!==num(l,'days_requested')) { errors.push(`Verify the counted working days for leave ${l['id']}.`); continue; }
   for(const d of dates) if(d <= (e['resign_date']??end) && d<=end && d.slice(0,4)===period.slice(0,4)) monthUnpaid[d.slice(0,7)]=(monthUnpaid[d.slice(0,7)]??0)+(l['leave_hours']!=null&&!full?num(l,'hours_per_day')/(num(casualSetting(bundle,id,d.slice(0,7)),'weekly_hours')/workingWeekFor(bundle,id,d.slice(0,7)).days.length):1);
  }
  if((full||balance&&!balance['error']) && annualTaken>annualEntitlement) errors.push('Annual leave exceeds entitlement. Approve and record the excess as no-pay leave before settlement.');
  for(const [originalMonth,days] of Object.entries(monthUnpaid)) {
   if(!monthly)continue;
   let originalBase=base; let originalGross=base+allowances;
   if(originalMonth!==period) {
    const ov=employeeRows(bundle.overrides,id).find(o=>matchedMonth(o,originalMonth));
    const h=paidHistory.find(h=>matchedMonth(h,originalMonth)); const hd=h?.['payroll_data']??{};
    originalBase=num(ov,'base_salary',(full?datedSalary(bundle.salary_changes??[],id,originalMonth):casualSetting(bundle,id,originalMonth)?.['salary'])??num(hd,'contractBase',num(hd,'baseSalary',NaN)));
    const originalItems=bundle.allowance_months?.find(m=>m.employee_id===id&&m.month===originalMonth)?.items;
    originalGross=originalBase+(hd['totalAllowances']!=null?num(hd,'totalAllowances'):originalItems?sumItems(originalItems):ov?.['allowances']?sumItems(ov['allowances']):0);
    if(!Number.isFinite(originalBase)) { if(settlement) errors.push(`Verify original salary for ${originalMonth} before recovering no-pay leave.`); continue; }
   }
   const originalWeek=workingWeekFor(bundle,id,originalMonth).days;if(!originalWeek.length){if(settlement)errors.push(`Verify original working week for ${originalMonth}.`);continue;}
   const totalDays=workingDates(`${originalMonth}-01`,payrollMonthEnd(originalMonth),originalWeek).length;
   const amount=momNoPay(originalGross,days,totalDays);
   if(originalMonth===period) currentLeaveDeduction=amount;
   if(!settlement) continue;
   const prior=paidHistory.filter(h=>matchedMonth(h,originalMonth)).reduce((s,h)=>s+num(h['payroll_data'],'unpaidDeduction'),0);
   const already=allocations.filter(a=>a['source_type']==='leave' && a['source_id']===`${originalMonth}`).reduce((s,a)=>s+num(a,'amount'),0);
   const outstanding=money(Math.max(0,amount-prior-already));
   if(outstanding>0) { sources.push({source_type:'leave',source_id:originalMonth,earning_month:originalMonth,amount:outstanding});leaveRecovery+=outstanding; }
  }
  if(monthly && Object.keys(monthUnpaid).length) {
   warnings.push('No-pay leave uses each original month’s gross salary and working days. Cash recovery is separate from CPF wage corrections.');
   if(settlement && !settings['recovery_reviewed']) errors.push('Confirm prior deductions, original working schedules and CPF corrections have been reviewed.');
  }
  const claims:RawRow[]=employeeRows(bundle.claims,id).map(c=>({...c,payrollEligible: !partnerClaim(e,c) && !c['paid_in_payroll_month'] && !used('claim',String(c['id']))}));
  let claimAmount=0;
  for(const c of claims) if(c['status']==='Approved' && c['payrollEligible']) {
   const lastPayment=monthRecords.filter(h=>!h['run_id']).map(h=>h['salary_paid_at']??h['updated_at']??h['created_at']??'').sort().at(-1)??'';
   if(historicalMain&&(!c['created_at']||!lastPayment||c['created_at']<=lastPayment)) {c['payrollEligible']=false;warnings.push(`Claim ${c['id']}: reconcile against historical paid payroll; excluded until resolved.`);continue;}
   claimAmount+=num(c,'amount');sources.push({source_type:'claim',source_id:String(c['id']),earning_month:period,amount:num(c,'amount')});
  }
  if(claims.some(c=>c['status']==='Pending')) warnings.push('Pending claims are excluded; later approval requires a supplement.');
  let encashment=0;
  for(const r of employeeRows(bundle.encashment,id)) if(r['status']==='Processed'&&r['payment_period']===period&&!r['payroll_month']&&!used('encashment',r['id'])&&r['agreement_confirmed']&&r['wage_type']==='AW'){encashment+=num(r,'total_encashment_amount');sources.push({source_type:'encashment',source_id:r['id'],earning_month:period,amount:num(r,'total_encashment_amount')});}
  if(employeeRows(bundle.encashment,id).some(r=>!r['payroll_month']&&!r['payment_period']&&!used('encashment',r['id'])))warnings.push('Processed encashment remains unpaid and excluded pending verified OW/AW classification and annual ceiling.');
  let paidLeaveAmount=0;
  if(!monthly)for(const l of leave)if(l['status']==='Approved'&&/annual/i.test(l['type'])&&l['pay_basis']==='slot'&&String(l['end_date']).slice(0,7)===period&&l['end_date']<=run.cutoff&&!used('paid_leave',String(l['id']))){paidLeaveAmount+=num(l,'payroll_leave_amount');sources.push({source_type:'paid_leave',source_id:String(l['id']),earning_month:period,amount:num(l,'payroll_leave_amount')});}
  const slots:RawRow[]=[];let slotPay=0;let monthSlotCount=0;
  if(!full) for(const b of employeeRows(bundle.bookings,id).sort((a,b)=>String(a['date']).localeCompare(String(b['date'])))) {
   const pricing=bundle.pricing.filter(p=>p['effective_from']<=b['date']).at(-1);
   const a=employeeRows(bundle.attendance,id).filter(a=>a['date']===b['date'] && /present|late/i.test(a['status']));
   let issue='';let pay=0;let hours=0;let expected=0;let rate=0;
   if(!pricing) issue='No effective pricing configuration';
   else if(a.length!==1) issue=a.length>1?'Multiple attendance records need matching':'No completed attendance';
   else if(!a[0]?.['check_in'] || !a[0]?.['check_out']) issue='Clock-in and clock-out are required';
   else if(a[0]!['check_out']<=a[0]!['check_in']) issue='Clock-out must be after clock-in';
   else {
    const day=new Date(b['date']).getUTCDay();const dayName=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][day];
    const mins=(t:string)=>{const [h,m]=t.split(':').map(Number);return (h??0)*60+(m??0);};
    const start=mins(pricing[`${dayName}_start_time`]);const finish=mins(pricing[`${dayName}_end_time`]);
    expected=(finish-start)/60;hours=Math.max(0,Math.min(finish,mins(a[0]!['check_out']))-Math.max(start,mins(a[0]!['check_in'])))/60;
    if(expected<=0) issue='Verify slot timing';
    const q=e['qualifications']??{};const years=e['join_date']?Math.max(0,+b['date'].slice(0,4)-+e['join_date'].slice(0,4)-(b['date'].slice(5)<e['join_date'].slice(5)?1:0)):0;
    rate=num(pricing,[0,6].includes(day)?'weekend_base_rate':'weekday_base_rate')+years*num(pricing,'years_of_service_bonus_per_year');
    rate+=q['danFourthAbove']||q['danThird']?num(pricing,'dan_third_above_bonus'):q['danSecond']?num(pricing,'dan_second_bonus'):q['danFirst']?num(pricing,'dan_first_bonus'):0;
    const bonuses=[['stfCoachInduction','stf_coach_induction_bonus'],['stfPoomsaeReferee','stf_poomsae_referee_bonus'],['stfKyorugiReferee','stf_kyorugi_referee_bonus']];
    for(const pair of bonuses) if(q[pair[0]!]) rate+=num(pricing,pair[1]!);
    for(const group of [[['stfPoomsaeCoachLevel3','stf_poomsae_coach_level3_bonus'],['stfPoomsaeCoachLevel2','stf_poomsae_coach_level2_bonus'],['stfPoomsaeCoachLevel1','stf_poomsae_coach_level1_bonus']],[['sgCoachLevel2','sg_coach_level2_bonus'],['sgCoachLevel1','sg_coach_level1_bonus']]]) {const pair=group.find(p=>q[p[0]!]);if(pair)rate+=num(pricing,pair[1]!);}
    pay=expected>0?money(rate*Math.min(1,hours/expected)):0;
   }
   const withinEmployment=b['date']>=(e['join_date']??b['date'])&&b['date']<=(e['resign_date']??b['date']);
   if(!withinEmployment)issue='Outside employment dates';
   const completed=withinEmployment&&b['date']<=run.cutoff && b['date']<=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   const allocated=used('slot',b['id']);
   if(completed && !issue && hours>0) monthSlotCount++;
   if(bundle.leave.some(l=>l['employee_id']===id&&l['status']==='Approved'&&/annual/i.test(l['type'])&&l['leave_hours']!=null&&l['start_date']<=b['date']&&l['end_date']>=b['date']))issue='Approved paid leave overlaps attendance';
   const eligible=completed && !allocated && !issue;
   if(eligible&&!monthly){slotPay+=pay;sources.push({source_type:'slot',source_id:b['id'],earning_month:period,amount:pay});}
   if(completed && issue) warnings.push(`${b['date']}: ${issue}. Excluded until corrected.`);
   slots.push({...b,pay:monthly?0:pay,attendanceOnly:monthly,rate,hours,expected,issue,allocated,carryover:!completed,eligible});
  }
  if(!monthly) {
   const cfg=bundle.pricing.at(-1); const milestone=monthSlotCount>=16?num(cfg,'milestone_16_slots_bonus'):monthSlotCount>=12?num(cfg,'milestone_10_slots_bonus'):monthSlotCount>=8?num(cfg,'milestone_5_slots_bonus'):0;
   const prior=allocations.filter(a=>a['source_type']==='milestone' && a['earning_month']===period).reduce((s,a)=>s+num(a,'amount'),0);
   const difference=money(Math.max(0,milestone-prior));if(difference){slotPay+=difference;sources.push({source_type:'milestone',source_id:`${period}:${milestone}`,earning_month:period,amount:difference});}
  }
  const salaryUsed=used('salary',period)||monthRecords.length>0;
  let salary=monthly?(scheduled.length?money(base*employed.length/scheduled.length):0):money(slotPay+paidLeaveAmount);
  if(monthly && salaryUsed) {salary=0;allowances=0;}
  if(!monthly && allocations.some(a=>a['source_type']==='allowances' && a['source_id']===period)){allowances=0;}
  if(monthly && !salaryUsed) sources.push({source_type:'salary',source_id:period,earning_month:period,amount:money(salary+allowances)});
  if(!monthly && !used('allowances',period)&&!historicalMain) sources.push({source_type:'allowances',source_id:period,earning_month:period,amount:allowances});
  if(used('deductions',period)||historicalMain)deductions=0;else sources.push({source_type:'deductions',source_id:period,earning_month:period,amount:deductions});
  if(historicalMain && sources.some(s=>['slot','milestone','encashment','paid_leave'].includes(s.source_type)))errors.push('Reconcile historical paid work and encashment before a supplemental payment.');
  const gross=money(salary+allowances+encashment);
    const aw=num(e,'additional_wages_default');
  if(aw>0) warnings.push(`Additional wages ${aw.toFixed(2)} remain unpaid and excluded pending annual-ceiling verification.`);
  const priorGross=allocations.filter(a=>a['earning_month']===period && ['salary','slot','milestone','allowances','encashment','paid_leave'].includes(a['source_type'])).reduce((s,a)=>s+num(a,'amount'),0)+monthRecords.filter(h=>!h['run_id']).reduce((s,h)=>s+num(h['payroll_data'],'grossSalary',num(h['payroll_data'],'grossPay')),0);
  let employeeCPF=0,employerCPF=0;
  try {
   const priorAW=monthRecords.reduce((s,h)=>s+num(h['payroll_data'],'additionalWages'),0);
   const review=bundle.cpf_years?.find(r=>r['employee_id']===id&&Number(r['year'])===Number(period.slice(0,4)));
   const otherAW=paidHistory.filter(h=>!matchedMonth(h,period)).reduce((s,h)=>s+num(h['payroll_data'],'additionalWages'),0);
   const ordinaryWages=Math.max(0,gross+priorGross-currentLeaveDeduction-encashment-priorAW);
   const cpf=calculateCPF(ordinaryWages,e['residency_status'],30,{contributionPeriod:period,dateOfBirth:e['date_of_birth'],prGrantedDate:e['pr_start_date'],scheme:e['cpf_contribution_type'],additionalWages:encashment+priorAW,awCeilingRemaining:['Work Permit','S Pass','Employment Pass'].includes(e['residency_status'])?0:review?Math.max(0,102000-num(review,'annual_subject_ow')-num(review,'prior_subject_aw')-otherAW):undefined});
   if(encashment+priorAW>0&&ordinaryWages+encashment+priorAW<=750&&!['Work Permit','S Pass','Employment Pass'].includes(e['residency_status']))errors.push('Low-wage additional wages require verified CPF table review.');
   const priorCPF=monthRecords.reduce((s,h)=>s+num(h['payroll_data'],'employeeCPF'),0);const priorEmployer=monthRecords.reduce((s,h)=>s+num(h['payroll_data'],'employerCPF'),0);
   employeeCPF=cpf.employeeCPF-priorCPF;employerCPF=cpf.employerCPF-priorEmployer;
   if(employeeCPF<0||employerCPF<0){errors.push('CPF refund/amendment is required; do not offset another month.');employeeCPF=0;employerCPF=0;}
  } catch(err){errors.push(err instanceof Error?err.message:'CPF data needs review');}
  const net=money(gross-leaveRecovery-employeeCPF-deductions+claimAmount);
  if(net<0)errors.push('Deductions exceed this payment; resolve recovery before confirmation.');
  return {employeeId:id,name:e['name'],displayName:e['display_name']||e['name'],type:e['type'],period,payBasis:monthly?'monthly':'slot',leaveUnit:full?'days':'hours',leaveBalance:balance??{},paidLeaveAmount:money(paidLeaveAmount),baseSalary:base,grossSalary:gross,totalAllowances:allowances,totalDeductions:deductions,allowances:allowances?allowanceItems.map(i=>({name:String(i['name']??'Allowance'),amount:num(i,'amount'),...(i['scope']?{scope:i['scope']}:{}),...(i['id']?{id:String(i['id'])}:{}),...(i['origin_month']?{origin_month:String(i['origin_month'])}:{}),...(i['baseline']?{baseline:true}:{})})):[],deductions:deductions?deductionItems.map(i=>({name:String(i['name']??'Deduction'),amount:num(i,'amount')})):[],approvedClaims:money(claimAmount),encashmentAmount:money(encashment),leaveRecovery:money(leaveRecovery),currentLeaveDeduction,employeeCPF,employerCPF,totalCPF:employeeCPF+employerCPF,netSalary:net,ordinaryWages:money(Math.max(0,gross+priorGross-currentLeaveDeduction-encashment-monthRecords.reduce((s,h)=>s+num(h['payroll_data'],'additionalWages'),0))),additionalWages:money(encashment),annualEntitlement,annualTaken,workingDays:scheduled.length,leave,claims,slots,sources,errors:[...new Set(errors)],warnings:[...new Set(warnings)],settings,employee:e};
 });
}

export function quoteCasualWork(bundle:PayrollBundle,employeeId:string,input:{date:string;branchId:string;checkIn:string;checkOut:string;bookingId?:string}):{amount:number;issue:string;eligible:boolean}{
 const employee=bundle.employees.find(e=>e['id']===employeeId);if(!employee)return{amount:0,issue:'Employee not found',eligible:false};
 const duplicate=bundle.bookings.some(b=>b['employee_id']===employeeId&&b['date']===input.date&&b['id']!==input.bookingId&&String(b['status']??'approved').toLowerCase()==='approved');
 if(duplicate)return{amount:0,issue:'An approved booking already exists on this date',eligible:false};
 if(input.checkOut<=input.checkIn)return{amount:0,issue:'Clock-out must be after clock-in',eligible:false};
 const bookingId=input.bookingId??'__payroll_quote__';const branch=bundle.branches?.find(b=>b.id===input.branchId);
 const bookings=bundle.bookings.filter(b=>!(b['employee_id']===employeeId&&b['id']===bookingId));
 const attendance=bundle.attendance.filter(a=>!(a['employee_id']===employeeId&&a['date']===input.date));
 const draft:PayrollBundle={...bundle,employees:[employee],bookings:[...bookings,{id:bookingId,employee_id:employeeId,date:input.date,branch_id:input.branchId,branch_name:branch?.name??'',status:'approved'}],attendance:[...attendance,{employee_id:employeeId,date:input.date,check_in:input.checkIn,check_out:input.checkOut,status:'Present'}]};
 const slot=preparePayroll(draft)[0]?.slots.find(s=>s['id']===bookingId);
 return{amount:Number(slot?.['pay']??0),issue:String(slot?.['issue']??(!slot?'Unable to calculate this work date':'')),eligible:Boolean(slot?.['eligible'])};
}
