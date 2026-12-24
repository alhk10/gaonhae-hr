import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {payrollFixture} from '@/test/payrollFixture';
import PayrollHolidayRecountDialog from './PayrollHolidayRecountDialog';
import type {HolidayRecountPreview} from '@/lib/payroll.types';
afterEach(cleanup);
const preview=(locked=false):HolidayRecountPreview=>({fingerprint:'0123456789abcdef0123456789abcdef',current_holidays:[],proposed_holidays:[{name:'Good Friday',date:'2026-04-03'}],changes:[{action:'add',date:'2026-04-03',name:'Good Friday'}],leave:[{id:49,employee_id:'test-full',type:'Annual Leave',start_date:'2026-05-02',end_date:'2026-05-14',saved_days:13,current_days:9,proposed_days:11,current_dates:[],proposed_dates:['2026-05-04'],locked,annual_before:19,annual_after:17}]});
const setup=(locked=false)=>{const apply=vi.fn();render(<PayrollHolidayRecountDialog open preview={preview(locked)} bundle={payrollFixture()} saving={false} error={null} close={vi.fn()} apply={apply}/>);return{apply};};
describe('Owner-approved holiday recount',()=>{
 it('shows before and after and approves only the reviewed fingerprint',()=>{const{apply}=setup();expect(screen.getByText(/Saved: 13 days/)).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Approve holiday corrections & recount'}));expect(apply).toHaveBeenCalledWith('0123456789abcdef0123456789abcdef');});
 it('blocks approval when confirmed payroll is affected',()=>{setup(true);expect(screen.getByRole('button',{name:'Approve holiday corrections & recount'})).toBeDisabled();});
});
