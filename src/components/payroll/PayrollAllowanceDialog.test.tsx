import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import type {PayrollPreview} from '@/lib/payroll.types';
import PayrollAllowanceDialog from './PayrollAllowanceDialog';
afterEach(cleanup);
const setup=()=>{const row={employeeId:'test-full',displayName:'TEST FULL',period:'2026-12',totalAllowances:50,allowances:[{name:'Transport',amount:50,scope:'recurring',origin_month:'2026-11'}]} as PayrollPreview;const save=vi.fn();const close=vi.fn();render(<PayrollAllowanceDialog row={row} choices={[]} saving={false} error={null} close={close} save={save}/>);return{save,close};};
const openAdd=()=>fireEvent.click(screen.getByRole('button',{name:'Add allowance'}));
const fill=(name:string,amount:string)=>{fireEvent.change(screen.getByLabelText('Allowance name'),{target:{value:name}});fireEvent.change(screen.getByLabelText('Amount (S$)'),{target:{value:amount}});};
describe('Allowance carry-forward editing',()=>{
 it('adds an item with persistent carry-forward and keeps existing items in the total',()=>{const{save}=setup();openAdd();fill('Meal','25');expect(screen.getByText('Allowance total: S$50.00 → S$75.00')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Save allowance'}));expect(save).toHaveBeenCalledWith({employeeId:'test-full',period:'2026-12',name:'Meal',amount:25,scope:'recurring',action:'add'});});
 it('edits an existing amount without duplicating it',()=>{const{save}=setup();fireEvent.click(screen.getByRole('button',{name:'Edit Transport'}));fill('Transport','60');expect(screen.getByText('Allowance total: S$50.00 → S$60.00')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Update allowance'}));expect(save.mock.calls[0]?.[0]).toMatchObject({name:'Transport',amount:60,action:'update'});});
 it('refuses duplicate names ignoring case and spaces',()=>{setup();openAdd();fill(' transport ','25');expect(screen.getByRole('button',{name:'Save allowance'})).toBeDisabled();});
 it('removes an allowance only after confirmation',()=>{const{save}=setup();fireEvent.click(screen.getByRole('button',{name:'Remove Transport'}));fireEvent.click(screen.getByRole('button',{name:'Confirm remove allowance'}));expect(save).toHaveBeenCalledWith({employeeId:'test-full',period:'2026-12',name:'Transport',amount:0,scope:'recurring',action:'stop'});});
 it('shows the previous-month origin and closes without saving',()=>{const{save,close}=setup();expect(screen.getByText('Carried from 2026-11')).toBeTruthy();fireEvent.click(screen.getAllByRole('button',{name:'Close'})[0]!);expect(close).toHaveBeenCalled();expect(save).not.toHaveBeenCalled();});
});
