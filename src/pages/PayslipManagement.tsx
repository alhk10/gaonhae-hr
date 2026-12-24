import ResponsiveLayout from '@/components/layout/ResponsiveLayout';
import PayrollPayslipList from '@/components/payroll/PayrollPayslipList';
export default function PayslipManagement(){return <ResponsiveLayout><div className="mx-auto max-w-5xl space-y-4 px-3 py-4"><h1 className="text-xl font-semibold">Payslip Management</h1><PayrollPayslipList manager/></div></ResponsiveLayout>;}
