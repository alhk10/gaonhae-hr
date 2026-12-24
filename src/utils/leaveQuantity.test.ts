import {describe,it,expect} from 'vitest';
import {approvedLeaveQuantities} from './leaveQuantity';
describe('separate day and hour leave totals',()=>{
 it('never adds casual leave hours to full-time leave days',()=>expect(approvedLeaveQuantities([{status:'Approved',days_requested:2},{status:'Approved',days_requested:1,leave_hours:4}])).toEqual({days:2,hours:4}));
 it('excludes unapproved quantities',()=>expect(approvedLeaveQuantities([{status:'Pending',days_requested:1,leave_hours:4},{status:'Rejected',days_requested:2}])).toEqual({days:0,hours:0}));
});
