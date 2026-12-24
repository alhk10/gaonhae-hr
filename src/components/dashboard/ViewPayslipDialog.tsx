import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import type {EmployeeProfile} from '@/types/employee';
import PayrollPayslipList from '@/components/payroll/PayrollPayslipList';
export default function ViewPayslipDialog({open,onOpenChange,employeeId}:{open:boolean;onOpenChange:(open:boolean)=>void;employeeId:string;employee:EmployeeProfile}){return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="w-[95vw] max-w-3xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>My Payslips</DialogTitle></DialogHeader>{open&&<PayrollPayslipList employeeId={employeeId}/>}</DialogContent></Dialog>;}
