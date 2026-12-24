
export interface AdminAccessPermissions {
  employees: boolean;
  payroll: boolean;
  leaveManagement: boolean;
  claims: boolean;
  attendance: boolean;
  slotBooking: boolean;
  reports: boolean;
}

export interface EmployeePageAccessPermissions {
  profile: boolean;
  applyLeave: boolean;
  submitClaim: boolean;
  payslips: boolean;
  myAttendance: boolean;
  slotBookingEmployee: boolean;
  cctvMonitoring: boolean;
  socialMedia: boolean;
}

export interface ExtendedAdminAccessPermissions extends AdminAccessPermissions {
  profile: boolean;
  applyLeave: boolean;
  submitClaim: boolean;
  payslips: boolean;
  myAttendance: boolean;
  slotBookingEmployee: boolean;
  cctvMonitoring: boolean;
  socialMedia: boolean;
}

export interface EmployeeAllowance {
  id: string;
  name: string;
  amount: number;
  type: 'Fixed' | 'Percentage' | 'Manual' | 'Adhoc';
}

export interface EmployeeDeduction {
  id: string;
  name: string;
  amount: number;
  type: 'Fixed' | 'Percentage' | 'Manual' | 'Adhoc';
}

export interface AllowanceDeduction {
  id: string;
  name: string;
  amount: number;
  type: 'Fixed' | 'Percentage' | 'Manual' | 'Adhoc';
}

export interface EmployeeCertificate {
  id: string;
  name: string;
  fileName: string;
  uploadDate: string;
  fileSize: number;
  fileType: string;
}

export interface CertificateUpload {
  id: string;
  file: File;
  name: string;
  fileName: string;
  uploadDate: string;
  fileSize: number;
  fileType: string;
}

export interface PayrollEmployee {
  id: string;
  name: string;
  type: 'Full-Time' | 'Casual';
  baseSalary?: number | undefined;
  hourlyRate?: number | undefined;
  paymentType: 'Monthly' | 'Hourly' | 'Daily';
  allowances: EmployeeAllowance[];
  deductions: EmployeeDeduction[];
  hoursWorked?: number | undefined;
  daysWorked?: number | undefined;
  grossPay: number;
  cpfEmployee: number;
  cpfEmployer: number;
  netPay: number;
  // Legacy properties for backward compatibility
  cpf: number;
  total: number;
}

export interface CasualEmployeePayroll extends PayrollEmployee {
  hoursWorked: number;
  daysWorked: number;
  totalPay: number;
  employeeCPF: number;
  employerCPF: number;
  slotBookingPay?: number | undefined;
  slotBookingMetadata?: {
    totalSlots: number;
    hasBookings: boolean;
  } | undefined;
}

export interface EmployeeQualifications {
  danFirst?: boolean | undefined;
  danSecond?: boolean | undefined;
  danThird?: boolean | undefined;
  danFourthAbove?: boolean | undefined;
  stfPoomsaeCoachLevel1?: boolean | undefined;
  stfPoomsaeCoachLevel2?: boolean | undefined;
  stfPoomsaeCoachLevel3?: boolean | undefined;
  sgCoachLevel1?: boolean | undefined;
  sgCoachLevel2?: boolean | undefined;
  sgCoachLevel3?: boolean | undefined;
  stfCoachInduction?: boolean | undefined;
  stfPoomsaeReferee?: boolean | undefined;
  stfKyorugiReferee?: boolean | undefined;
  kukkiwonMastersClass3?: boolean | undefined;
  kukkiwonMastersClass2?: boolean | undefined;
  kukkiwonMastersClass1?: boolean | undefined;
  kukkiwonPoomDanExaminerClass3?: boolean | undefined;
  kukkiwonPoomDanExaminerClass2?: boolean | undefined;
  kukkiwonPoomDanExaminerClass1?: boolean | undefined;
  wtKyorugiCoachLevel1?: boolean | undefined;
  wtKyorugiCoachLevel2?: boolean | undefined;
  wtPoomsaeCoach?: boolean | undefined;
}

export interface EmployeeProfile {
  id: string;
  name: string;
  first_name?: string | undefined;
  last_name?: string | undefined;
  display_name?: string | undefined;
  nric: string;
  dateOfBirth: string;
  residencyStatus: string;
  type: 'Full-Time' | 'Casual';
  baseSalary?: number | undefined;
  hourlyRate?: number | undefined;
  paymentType: 'Monthly' | 'Hourly' | 'Daily';
  bankName: string;
  bankAccount: string;
  branch: string;
  department?: string | undefined;
  position: string;
  phone: string;
  address: string;
  email?: string | null | undefined; // Updated to match database schema - can be null/undefined
  joinDate?: string | undefined;
  resignDate?: string | undefined;
  profilePhoto?: string | undefined;
  allowances: EmployeeAllowance[];
  deductions: EmployeeDeduction[];
  certificates: EmployeeCertificate[];
  adminAccess: AdminAccessPermissions;
  pageAccess: EmployeePageAccessPermissions;
  qualifications?: EmployeeQualifications | undefined;
  // CPF ezpay fields
  prStartDate?: string | null | undefined;
  cpfContributionType?: 'F/G' | 'G/G' | 'F/F' | null | undefined;
  additionalWagesDefault?: number | undefined;
  selfHelpGroup?: 'CDAC' | 'MBMF' | 'SINDA' | 'ECF' | null | undefined;
  agencyFundAmount?: number | null | undefined;
  sdlPayable?: boolean | undefined;
}

export interface InvoiceAccessPermission {
  branch_id: string;
  branch_name?: string | undefined;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}
