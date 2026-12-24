# Inline attendance editing and Save and update all

## Scope
Update the **Attendance for [employee]** dialog on `/payroll`, as shown in your screenshot. “All” means all pending attendance changes for the employee currently open, not every employee or payroll confirmation.

## Verified current flow
- Each booking currently has an Edit button that opens a separate form below the list.
- Saving or removing one entry closes the attendance dialog and refreshes payroll.
- Existing attendance saves validate employment dates, clock order, branch, duplicate bookings and effective pricing. Existing booking dates cannot be changed directly: they require removal and a new booking.
- Save and removal operations retain audit records.

## Proposed experience
1. Replace each Edit button with inline **Branch**, **Clock-in** and **Clock-out** fields. Show the work date, calculated pay and any warning alongside them. Keep dates fixed on existing bookings.
2. Leave missing times blank rather than silently assigning default attendance. Untouched incomplete bookings remain visible and unpaid; they do not prevent saving valid changes elsewhere.
3. Keep **Add work date & time**, inserting an editable row in the same list with a date picker. Retain the option to create a booking for attendance without one.
4. **Remove** marks a saved row for removal, with **Undo** available before saving. Removing a new unsaved row simply discards it.
5. Show a sticky footer with the number of changed, added and removed entries, **Cancel**, and **Save and update all**. Disable saving when nothing changed or a changed row is invalid.
6. Before applying removals, ask for confirmation showing their dates. Closing with unsaved changes asks whether to discard them.
7. After a successful save, reload saved attendance and payroll figures together, clear pending edits and keep the dialog open. Show a saved message. If saving fails, keep every draft edit and identify the affected date.

## Safe saving and payroll continuity
- Submit only changed rows and pending removals in one transaction: either everything saves or nothing changes.
- Reuse the existing guarded attendance save/removal logic rather than introducing different pay rules.
- Check saved source values before applying changes; if another administrator changed the attendance, refuse overwriting it and offer a reload without silently dropping drafts.
- Preserve confirmed/paid payroll protections, payroll administrator permissions and existing audit history.
- Preserve December's cutoff and supplement handling. Monthly-paid casual employees remain attendance-only with no extra slot pay.
- Refresh the affected employee's pay, CPF and saved confirmation state. Changed figures require that employee to be reviewed again, without clearing other employees' confirmations.

## Technical details
- Refactor `PayrollCasualAttendanceDialog.tsx` to maintain keyed row drafts, original values, additions and pending removals.
- Use the shared attendance quotation helper for inline previews and keep final amounts calculated by existing payroll logic.
- Add an authenticated batch server function in `payroll.functions.ts` and a guarded Supabase batch operation through a migration. Validate employee ownership, dates, unique actions, concurrency and request size, then call the existing attendance operations within the transaction.
- Apply removals before additions so removing a booking and adding its replacement date is supported safely. Failure rolls back both.
- Update the workspace mutation to refresh once after the batch completes instead of closing after each row.
- No new business settings or pay rates; no unrelated payroll or attendance screen changes.

## Verification
- Edit multiple dates and save once; reload and verify the saved times and recalculated pay.
- Save valid edits while leaving an untouched missing-attendance row incomplete.
- Block reversed or missing times on changed rows, duplicate dates and stale concurrent edits without partial saves.
- Add work, undo removal, and remove-and-replace a booking in one save.
- Confirm errors retain drafts and closing warns about unsaved changes.
- Verify confirmed payroll and non-administrator access remain blocked.
- Verify monthly-pay attendance does not add slot pay, December cutoff handling stays intact and only the changed employee requires re-review.
- Run focused dialog/payroll tests and rollback database checks; inspect desktop and phone layouts. Verify the real signed-in page if a session is available; otherwise report that limitation separately.
