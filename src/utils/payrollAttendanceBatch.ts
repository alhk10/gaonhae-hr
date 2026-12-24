import type {PayrollBundle} from '@/lib/payroll.types';
export interface AttendanceSnapshot {
 bookings:Array<{id:string;branch:string|null;status:string|null}>;
 attendance:Array<{id:string;checkIn:string|null;checkOut:string|null;location:string|null;status:string|null}>;
}
export interface AttendanceChange {action:'save'|'remove';date:string;expected:AttendanceSnapshot;bookingId?:string;branchId?:string;checkIn?:string;checkOut?:string}
export interface AttendanceBatch {employeeId:string;changes:AttendanceChange[]}
const text=(v:unknown)=>v==null?null:String(v);
const clock=(v:unknown)=>v==null?null:String(v).length===5?`${String(v)}:00`:String(v);
export function attendanceSnapshot(bundle:PayrollBundle,employeeId:string,date:string):AttendanceSnapshot {
 return {bookings:bundle.bookings.filter(b=>b['employee_id']===employeeId&&b['date']===date&&b['status']==='approved').map(b=>({id:String(b['id']),branch:text(b['branch_id']),status:text(b['status'])})).sort((a,b)=>a.id.localeCompare(b.id)),attendance:bundle.attendance.filter(a=>a['employee_id']===employeeId&&a['date']===date).map(a=>({id:String(a['id']),checkIn:clock(a['check_in']),checkOut:clock(a['check_out']),location:text(a['location']),status:text(a['status'])})).sort((a,b)=>a.id.localeCompare(b.id))};
}
