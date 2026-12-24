import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {payrollFixture} from '@/test/payrollFixture';
import {preparePayroll} from '@/utils/payrollRunCalculation';
import PayrollCasualAttendanceDialog from './PayrollCasualAttendanceDialog';
afterEach(cleanup);
const setup=()=>{const bundle=payrollFixture();bundle.employees[0]!['type']='Casual';bundle.branches=[{id:'branch',name:'TEST BRANCH'}];bundle.pricing=[{effective_from:'2020-01-01',weekday_base_rate:90,weekend_base_rate:90,wednesday_start_time:'09:00',wednesday_end_time:'15:00'}];bundle.bookings=[{id:'booking-1',employee_id:'test-full',date:'2026-12-02',branch_id:'branch',branch_name:'TEST BRANCH',status:'approved'}];bundle.attendance=[{employee_id:'test-full',date:'2026-12-02',check_in:'09:00',check_out:'15:00',status:'Present'}];const row=preparePayroll(bundle)[0]!;const save=vi.fn();const remove=vi.fn();render(<PayrollCasualAttendanceDialog row={row} bundle={bundle} saving={false} removing={false} error={null} close={vi.fn()} save={save} remove={remove}/>);return{save,remove};};
describe('Casual attendance editing',()=>{
 it('edits clock times and previews the exact pay before saving',()=>{const{save}=setup();fireEvent.click(screen.getByRole('button',{name:'Edit'}));expect(screen.getByText('Pay for this attendance:')).toBeTruthy();fireEvent.change(screen.getByLabelText('Clock-out'),{target:{value:'14:00'}});expect(screen.getByText('S$75.00')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Save attendance'}));expect(save).toHaveBeenCalledWith({employeeId:'test-full',date:'2026-12-02',branchId:'branch',checkIn:'09:00',checkOut:'14:00',bookingId:'booking-1'});});
 it('blocks reversed clock times',()=>{setup();fireEvent.click(screen.getByRole('button',{name:'Edit'}));fireEvent.change(screen.getByLabelText('Clock-in'),{target:{value:'14:18'}});fireEvent.change(screen.getByLabelText('Clock-out'),{target:{value:'14:16'}});expect(screen.getByRole('button',{name:'Save attendance'})).toBeDisabled();});
 it('requires confirmation before removing booking and attendance',()=>{const{remove}=setup();fireEvent.click(screen.getByRole('button',{name:'Remove'}));fireEvent.click(screen.getByRole('button',{name:'Confirm remove work'}));expect(remove).toHaveBeenCalledWith('booking-1');});
});
