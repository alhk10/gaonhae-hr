export function approvedLeaveQuantities(rows:readonly {status:string;days_requested:number;leave_hours?:number|null}[]){
 return rows.reduce((total,row)=>{
  if(row.status!=='Approved')return total;
  if(row.leave_hours!=null)total.hours+=row.leave_hours;else total.days+=row.days_requested;
  return total;
 },{days:0,hours:0});
}
