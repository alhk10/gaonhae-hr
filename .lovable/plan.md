# Fix "permission denied" when saving attendance on Payroll

## What is wrong

Your entry for CHLOE ZI LIN YEOH is valid (20/12/2026, Balmoral, 07:40 to 17:48). The save is refused because one permission was never given to signed-in users. It is not a problem with your account or her record.

- **Every attendance save is affected.** No attendance save or removal from the Payroll page appears in the activity log.
- **Nothing was saved.** Her 20/12/2026 record still ends at 14:48, which pays S$65.01.
- **Why it was missed.** The earlier checks ran with full database rights, not as a signed-in administrator.

## The same fault in other places

I compared the permissions on all 16 payroll and leave actions built this way. Twelve are correct and four are missing the permission:

| Action | Result today |
|---|---|
| Save attendance | Refused (your screenshot) |
| Remove attendance | Will be refused |
| Preview the 2026 public holiday correction | Will be refused |
| Apply the 2026 public holiday correction | Will be refused |

**Leave also needs checking.** A safeguard that runs when a leave record is approved, edited or deleted uses a step that signed-in users cannot run. This probably blocks those actions too. I have not confirmed it, so testing it comes first.

## Steps

1. **Reproduce the errors** as a signed-in payroll administrator on temporary records that are undone afterwards. This covers the four actions above, plus approving, editing and deleting leave.
2. **Add the four missing permissions.** Only payroll administrators and superadmins can use these actions. That check stays in place, and confirmed payroll stays locked.
3. **Correct the leave safeguard** if step 1 confirms the fault, keeping its protection of confirmed leave pay.
4. **Strengthen the checks** so payroll actions are tested with a signed-in administrator's rights. They will also confirm that ordinary signed-in users and visitors are refused.
5. **Run the existing payroll checks again**, including locked payroll, duplicate bookings and reversed times.

## What you will see

- The fix works on the live site as soon as the database change is approved. You do not need to publish.
- Enter Chloe's 17:48 clock-out again and save it. Her 20/12/2026 pay changes from S$65.01 to S$92.00, and her December total from S$157.01 to S$184.00.
- I will not change her attendance, any holidays or any leave records myself. The holiday correction still needs your approval on the Payroll page.

I cannot sign in as you, so your save will be the final live check.

## Technical details

- Cause: `public.payroll_save_casual_work` runs as the caller and calls `payroll_internal.payroll_save_casual_work`. Migration `20261224002842` revoked the internal function from `PUBLIC, anon` and granted only the public wrapper to `authenticated`.
- Migration: `GRANT EXECUTE ... TO authenticated` on these `payroll_internal` functions:
  - `payroll_save_casual_work(text,date,text,time,time,text)`
  - `payroll_remove_casual_work(text,text)`
  - `payroll_holiday_recount_apply(text)`
  - `holiday_recount_2026()`
- All four enforce `_payroll_guard()`, directly or through `casual_period_guard`. This matches the 12 working actions. No `anon` grants and no RLS changes.
- Leave: the `payroll_internal.protect_hourly_leave` trigger runs as the caller and references `payroll_internal.month_key`, which `authenticated` cannot execute. If confirmed, make the trigger function `SECURITY DEFINER` with its fixed `search_path`, and leave `month_key` revoked.
- Tests: extend `supabase/tests/payroll_continuity.sql` with `SET LOCAL ROLE authenticated` and administrator claims, a non-administrator refusal, and a catalogue check that every caller-rights payroll wrapper can execute the internal function it calls. Add leave update and delete under the same role to `supabase/tests/leave_bulk.sql`.
- No screen changes are needed.
