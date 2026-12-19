import { EmployeeProfile, EmployeeAllowance, EmployeeDeduction } from './employee';

export interface FullTimeEmployee {
  id: string;
  name: string;
  employeeId: string;
  baseSalary: number;
  allowances: number;
  cpfContribution: number;
  netPay: number;
  grossPay: number;
  cpfEmployee: number;
  cpfEmployer: number;
  paymentType?: 'Monthly' | 'Hourly' | 'Daily' | undefined;
  claims?: number | undefined;
  allowancesArray?: EmployeeAllowance[] | undefined;
  deductions?: EmployeeDeduction[] | undefined;
}

export interface CasualEmployee {
  id: string;
  name: string;
  employeeId: string;
  hourlyRate: number;
  hoursWorked: number;
  totalPay: number;
  employeeCPF: number;
  claims?: number | undefined;
  employerCPF: number;
  grossPay: number;
  daysWorked?: number | undefined;
  paymentType?: string | undefined;
  baseSalary?: number | undefined;
  allowances?: any[] | undefined;
  deductions?: any[] | undefined;
  cpfEmployee?: number | undefined;
  cpfEmployer?: number | undefined;
  netPay?: number | undefined;
  cpf?: number | undefined;
  total?: number | undefined;
  slotBookingPay?: number | undefined;
  slotBookingMetadata?: {
    totalSlots: number;
    hasBookings: boolean;
    breakdown?: Array<{
      date: string;
      branchName: string;
      pay: number;
    }> | undefined;
    calculationMethod?: 'dynamic_pricing' | 'legacy_rates' | undefined;
  } | undefined;
  warnings?: string[] | undefined;
}

export interface PayrollState {
  fullTimeEmployees: FullTimeEmployee[];
  casualEmployees: CasualEmployee[];
  currentPeriod: string;
  status: 'draft' | 'processing' | 'approved' | 'paid' | 'completed';
  lastUpdated: Date;
  isLoading: boolean;
  availableEmployees: EmployeeProfile[];
  totalAmount: number;
  encashmentData: any[];
}
