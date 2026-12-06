# Staff on duty in /access Summary

## What you'll see
A new "Staff on duty" card on the /access Summary, for today by default, with ‹ › arrows to move day by day.

Each row shows:
- Employee name (display name)
- Branch they are booked at
- Status badge: **Booked** (waiting for approval) or **Approved**
- Clock in and clock out times (DD/MM/YYYY HH:mm, "—" if not yet clocked in/out), with a "Clocked in" badge while they're working

Who sees what:
- Branch password: only employees booked at that branch (follows the branch switcher).
- Hp97533488 (all branches): every branch, grouped by branch, with a branch filter.

Cancelled and rejected bookings are hidden.

## Technical details
- Current state checked: bookings in `slot_bookings_new` (employee, branch, date, status: approved / rejected / cancelled; pending requests show as "Booked"); clock times in `attendance` (`check_in`, `check_out` per employee and date).
- New read-only RPC `access_staff_on_duty(p_password, p_date)` (SECURITY DEFINER, uses `_access_scope` / `_scope_has`): joins bookings to that day's attendance record, returns name, branch, status, check-in, check-out. Branch passwords get only their branches.
- New `StaffOnDutyCard` in `SummaryTab.tsx`; dates via `@/utils/dateFormat`.
- No changes to booking or clocking behaviour.
