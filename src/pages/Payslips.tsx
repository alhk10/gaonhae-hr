import {useAuth} from '@/contexts/AuthContext';
import {getRouteApi} from '@tanstack/react-router';
import ResponsiveLayout from '@/components/layout/ResponsiveLayout';
import PayrollPayslipList from '@/components/payroll/PayrollPayslipList';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
const api=getRouteApi('/payslips');
export default function Payslips(){
 const {user,userrole,adminAccess}=useAuth();const search=api.useSearch();const navigate=api.useNavigate();const manager=userrole==='superadmin'||!!adminAccess?.payroll;
 const mine=user?.employeeId;
 return <ResponsiveLayout><div className="mx-auto max-w-5xl space-y-4 px-3 py-4"><h1 className="text-xl font-semibold">Payslips</h1><Tabs value={manager&&(search.tab==='manage'||!mine)?'manage':'mine'} onValueChange={tab=>navigate({search:p=>({...p,tab})})}><TabsList>{mine&&<TabsTrigger value="mine">My Payslips</TabsTrigger>}{manager&&<TabsTrigger value="manage">Manage Payslips</TabsTrigger>}</TabsList>{mine&&<TabsContent value="mine"><PayrollPayslipList employeeId={mine} initialYear={search.year??new Date().getFullYear()} initialMonth={search.month??'all'}/></TabsContent>}{manager&&<TabsContent value="manage"><PayrollPayslipList manager initialYear={search.year??new Date().getFullYear()} initialMonth={search.month??'all'}/></TabsContent>}</Tabs></div></ResponsiveLayout>;
}
