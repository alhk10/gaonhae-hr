import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const mocks=vi.hoisted(()=>({download:vi.fn(async(_r:any)=>true)}));
vi.mock('@/services/payrollPayslipService',()=>({loadPayrollPayslips:vi.fn(async()=>[{id:'latest',period:'2026-12',employee_id:'a',employee_name:'LATEST STAFF',employee_type:'Full-Time',hasFigures:true,salary_paid:true,payroll_data:{netSalary:2400,grossSalary:3000,totalCPF:1110,salaryPaymentDate:'2026-12-24',salaryReference:'BANK-REF'}},{id:'work',period:'2026-11',employee_id:'b',employee_name:'WORKING COPY',employee_type:'Casual',hasFigures:true,unconfirmed:true,payroll_data:{netSalary:100}}])}));
vi.mock('@/utils/payrollRunExports',()=>({downloadSavedPayslip:(r:any)=>mocks.download(r)}));
import PayrollPayslipList from './PayrollPayslipList';
afterEach(cleanup);
it('shows the latest December payslip and downloads its saved figures',async()=>{render(<QueryClientProvider client={new QueryClient()}><PayrollPayslipList manager initialYear={2026}/></QueryClientProvider>);await screen.findByText('LATEST STAFF');expect(screen.queryByText('WORKING COPY')).toBeNull();expect(screen.getByText('December 2026 · Full-Time')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Download payslip'}));await waitFor(()=>expect(mocks.download).toHaveBeenCalledWith(expect.objectContaining({id:'latest',payroll_data:expect.objectContaining({netSalary:2400})})));});
