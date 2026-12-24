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
// CPF Board Tables 2–5 (first/second-year SPR). Graduated rates are unchanged since 1 January 2016 and identical in the
// 2025, 2026 and 2027 publications; "Above 65" covers both older bands. G/G uses both rows; F/G pairs the graduated
// employee rate with the Table 1 employer rate of the contribution year; F/F uses Table 1 in full.
// 2025: https://www.cpf.gov.sg/content/dam/web/employer/employer-obligations/documents/CPF_contribution_rates_from_1_Jan_2025.pdf
// 2026: https://www.cpf.gov.sg/content/dam/web/employer/employer-obligations/documents/CPFcontributionratesfrom1Jan2026.pdf
// 2027: https://www.cpf.gov.sg/content/dam/web/employer/employer-obligations/documents/jan2027cpfcontributionrates.pdf
const GRADUATED:Record<1|2,{ee:number[];er:number[]}>={
 1:{ee:[.05,.05,.05,.05,.05],er:[.04,.04,.035,.035,.035]},
 2:{ee:[.15,.125,.075,.05,.05],er:[.09,.06,.035,.035,.035]},
};
export const isPermanentResident=(status?:string|null)=>{const s=(status??'').trim().toLowerCase();return s==='pr'||s.includes('permanent resident')||s.includes('pr year')||s.includes('pr yr');};
// CPF Board: year 1 starts on the day of SPR conversion; year 2 on the first day of the month after the first
// anniversary; year 3 on the first day of the month after the second anniversary.
export const prYearFor=(prGrantedDate:string,period:string):1|2|3=>{
 if(!/^\d{4}-\d{2}/.test(prGrantedDate))throw new Error('PR Start Date on the employee record is invalid');
 const diff=(+period.slice(0,4)-+prGrantedDate.slice(0,4))*12+ +period.slice(5,7)- +prGrantedDate.slice(5,7);
 if(diff<0)throw new Error('CPF month is before the PR Start Date');
 return diff<=12?1:diff<=24?2:3;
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
 const isPr=isPermanentResident(status);
 if(!isCitizen&&!isPr)throw new Error('Verify citizenship/PR status for CPF');
 let prYear:1|2|3=3;let scheme='F/F';
 if(isPr){
  if(!context?.prGrantedDate)throw new Error('Enter the PR Start Date on the employee record before calculating CPF');
  prYear=prYearFor(context.prGrantedDate,period);
  if(prYear<3){
   scheme=(context.scheme??'').trim().toUpperCase();
   if(!['G/G','F/G','F/F'].includes(scheme))throw new Error('Choose the CPF Contribution Type (G/G, F/G or F/F) on the employee record for this first/second-year PR');
  }
 }
 const band=age<=55?0:age<=60?1:age<=65?2:age<=70?3:4;
 const graduated=prYear<3&&scheme!=='F/F'?GRADUATED[prYear as 1|2]:null;
 const ee=(graduated?graduated.ee:table.ee)[band]??0;
 const er=(graduated&&scheme==='G/G'?graduated.er:table.er)[band]??0;return {rates:{employeeRate:ee,employerRate:er,totalRate:ee+er},table};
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
