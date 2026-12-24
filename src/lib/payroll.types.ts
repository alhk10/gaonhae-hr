export type RawRow = Record<string, any>;
export type PayrollRunKind = 'main' | 'supplement';
export interface PayrollRun { id: string; period: string; kind: PayrollRunKind; cutoff: string; payment_date: string; status: string; }
export interface PayrollBundle {
  run: PayrollRun; employees: RawRow[]; allowances: RawRow[]; deductions: RawRow[];
  salary_changes?: RawRow[];
  allowance_months?: Array<{employee_id:string;month:string;items:PayrollAllowance[]}>;
  system_allowances?: RawRow[];
  overrides: RawRow[]; leave: RawRow[]; claims: RawRow[]; bookings: RawRow[];
  attendance: RawRow[]; pricing: RawRow[]; encashment: RawRow[]; history: RawRow[];
  holidays: RawRow[]; leave_types: RawRow[]; allocations: RawRow[]; entitlements: Record<string, number>; fingerprint: string;
}
export interface PayrollAllowance {name:string;amount:number;scope?:'month'|'recurring';id?:string;}
export interface PayrollSource { source_type: string; source_id: string; earning_month: string; amount: number; }
export interface PayrollPreview {
  employeeId: string; name: string; displayName: string; type: string; period: string;
  baseSalary: number; grossSalary: number; totalAllowances: number; totalDeductions: number;
  allowances: PayrollAllowance[]; deductions: Array<{name:string;amount:number}>;
  approvedClaims: number; encashmentAmount: number; leaveRecovery: number; currentLeaveDeduction: number;
  employeeCPF: number; employerCPF: number; totalCPF: number; netSalary: number;
  ordinaryWages: number; additionalWages: number; annualEntitlement: number; annualTaken: number;
  workingDays: number; leave: RawRow[]; claims: RawRow[]; slots: RawRow[];
  sources: PayrollSource[]; errors: string[]; warnings: string[]; settings: RawRow; employee: RawRow;
}
export interface PreparedPayroll { bundle: PayrollBundle; rows: PayrollPreview[]; }
