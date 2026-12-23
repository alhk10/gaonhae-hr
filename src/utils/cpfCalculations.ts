import { calculateAgeYears } from '@/utils/birthDate';
export interface CPFContext {
 contributionPeriod: string; dateOfBirth?: string | null | undefined;
 prGrantedDate?: string | null | undefined; scheme?: string | null | undefined;
 additionalWages?: number | undefined; awCeilingRemaining?: number | undefined;
}
interface CPFRates { employeeRate: number; employerRate: number; totalRate: number; }
// Official CPF Board Table 1; percentage rates apply to the >$750 band.
// https://www.cpf.gov.sg/employer/employer-obligations/how-much-cpf-contributions-to-pay
const TABLES: Record<number,{ee:number[];er:number[];ceiling:number}>={
 2025:{ee:[.20,.17,.115,.075,.05],er:[.17,.155,.12,.09,.075],ceiling:7400},
 2026:{ee:[.20,.18,.125,.075,.05],er:[.17,.16,.125,.09,.075],ceiling:8000},
 2027:{ee:[.20,.19,.13,.075,.05],er:[.17,.165,.13,.09,.075],ceiling:8000},
};
const zero={employeeRate:0,employerRate:0,totalRate:0};
const periodNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit'}).format(new Date());
function resolve(status:string,age:number,context?:CPFContext){
 const period=context?.contributionPeriod??periodNow();
 if(!/^20\d{2}-\d{2}$/.test(period))throw new Error('CPF contribution month is invalid');
 const table=TABLES[+period.slice(0,4)];if(!table)throw new Error('CPF rates for this year require verification');
 const s=status.trim().toLowerCase();
 if(['work permit','s pass','employment pass'].includes(s))return {rates:zero,table};
 if(context && !context.dateOfBirth)throw new Error('Date of birth is required for CPF');
 // New band applies in the month AFTER the birthday month.
 if(context?.dateOfBirth){const monthStart=new Date(`${period}-01T00:00:00Z`);monthStart.setUTCDate(0);const dob=new Date(`${context.dateOfBirth}T00:00:00Z`);if(!Number.isFinite(dob.getTime()))throw new Error('Invalid date of birth');age=((+period.slice(0,4)-dob.getUTCFullYear())*12 + +period.slice(5,7)-1-dob.getUTCMonth())/12;}
 const isCitizen=['citizen','singapore citizen','citizen/singapore citizen'].includes(s);
 const isPr=s==='pr'||s.includes('permanent resident')||s.includes('pr year')||s.includes('pr yr');
 if(!isCitizen&&!isPr)throw new Error('Verify citizenship/PR status for CPF');
 if(isPr){
  if(!context?.prGrantedDate)throw new Error('Verify PR grant date and approved CPF scheme');
  const grantMonth=context.prGrantedDate.slice(0,7);const diff=(+period.slice(0,4)-+grantMonth.slice(0,4))*12+ +period.slice(5)- +grantMonth.slice(5);
  if(diff<0)throw new Error('CPF month is before the PR grant date');
  if(diff<=24 && context.scheme!=='F/F')throw new Error('First/second-year PR graduated CPF table needs verification before confirmation');
 }
 const band=age<=55?0:age<=60?1:age<=65?2:age<=70?3:4;
 const ee=table.ee[band]??0;const er=table.er[band]??0;return {rates:{employeeRate:ee,employerRate:er,totalRate:ee+er},table};
}
export const getCPFRates=(residencyStatus:string,age=30,context?:CPFContext):CPFRates=>resolve(residencyStatus,age,context).rates;
export const calculateCPF=(salary:number,residencyStatus:string,age=30,context?:CPFContext)=>{
 if(!Number.isFinite(salary)||salary<0)throw new Error('CPF wages must be nonnegative');
 const {rates,table}=resolve(residencyStatus,age,context);
 const aw=context?.additionalWages??0;if(aw<0||!Number.isFinite(aw))throw new Error('Invalid additional wages');
 if(aw>0&&context?.awCeilingRemaining==null)throw new Error('Verify the annual Additional Wage ceiling');
 const tw=salary+aw;const subject=Math.min(salary,table.ceiling)+Math.min(aw,Math.max(0,context?.awCeilingRemaining??0));
 let ee=0,total=0;
 if(tw>50){if(tw<=500)total=rates.employerRate*tw;else if(tw<=750){ee=rates.employeeRate*3*(tw-500);total=rates.employerRate*tw+ee;}else{ee=rates.employeeRate*subject;total=rates.totalRate*subject;}}
 const totalCPF=Math.floor(total+0.5+1e-8);const employeeCPF=Math.floor(ee+1e-8);
 return {employeeCPF,employerCPF:totalCPF-employeeCPF,totalCPF};
};
export const calculateAge=(dateOfBirth:string):number=>calculateAgeYears(dateOfBirth)??0;
