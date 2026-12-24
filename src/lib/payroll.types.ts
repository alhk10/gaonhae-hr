export type RawRow = Record<string, any>;
export type PayrollRunKind = 'main' | 'supplement';
export interface PayrollRun { id: string; period: string; kind: PayrollRunKind; cutoff: string; payment_date: string; status: string; editing_employee_ids?:string[]; previous_cpf?:RawRow; }
export interface PayrollBundle {
  run: PayrollRun; employees: RawRow[]; allowances: RawRow[]; deductions: RawRow[];
  payment_entries?:RawRow[];
  salary_changes?: RawRow[];
  casual_settings?: RawRow[];
  leave_balances?: RawRow[];
  cpf_years?: RawRow[];
  allowance_months?: Array<{employee_id:string;month:string;items:PayrollAllowance[]}>;
  working_weeks?: Array<{employee_id:string;month:string;days:number[];source:'dated'|'standard';source_month?:string|null}>;
  branches?: Array<{id:string;name:string;country?:string}>;
  system_allowances?: RawRow[];
  overrides: RawRow[]; leave: RawRow[]; claims: RawRow[]; bookings: RawRow[];
  attendance: RawRow[]; pricing: RawRow[]; encashment: RawRow[]; history: RawRow[];
  holidays: RawRow[]; leave_types: RawRow[]; allocations: RawRow[]; entitlements: Record<string, number>; fingerprint: string;
}
export interface PayrollAllowance {name:string;amount:number;scope?:'month'|'recurring';id?:string;origin_month?:string;baseline?:boolean;}
export interface HolidayRecountPreview {
 current_holidays:RawRow[];proposed_holidays:RawRow[];changes:Array<{action:string;date:string;name:string;proposed_name?:string}>;fingerprint:string;
 leave:Array<{id:number;employee_id:string;type:string;start_date:string;end_date:string;saved_days:number;current_days:number;proposed_days:number;current_dates:string[];proposed_dates:string[];locked:boolean;annual_before:number;annual_after:number}>;
}
export interface PayrollSource { source_type: string; source_id: string; earning_month: string; amount: number; }
export interface PayrollPreview {
  employeeId: string; name: string; displayName: string; type: string; period: string;
  payBasis?: 'monthly'|'slot'; leaveUnit?: string; leaveBalance?: RawRow; paidLeaveAmount?: number;
  baseSalary: number; grossSalary: number; totalAllowances: number; totalDeductions: number;
  allowances: PayrollAllowance[]; deductions: Array<{name:string;amount:number}>;
  approvedClaims: number; encashmentAmount: number; leaveRecovery: number; currentLeaveDeduction: number;
  employeeCPF: number; employerCPF: number; totalCPF: number; netSalary: number;
  ordinaryWages: number; additionalWages: number; annualEntitlement: number; annualTaken: number;
  workingDays: number; leave: RawRow[]; claims: RawRow[]; slots: RawRow[];
  sources: PayrollSource[]; errors: string[]; warnings: string[]; settings: RawRow; employee: RawRow;
}
export interface PayrollSavedYear { records: RawRow[]; runs: RawRow[]; unrecorded: Record<string, number>; }
export interface PayrollSavedMonth { records: RawRow[]; leave: RawRow[]; unrecorded: Array<{ id: string; name: string; type: string }>; }
export interface PayrollReview { run_id: string; employee_id: string; fingerprint: string; reviewed_by: string; reviewed_at: string; }
export interface PreparedPayroll { bundle: PayrollBundle; rows: PayrollPreview[]; reviews: PayrollReview[]; fingerprints: Record<string, string>; }
