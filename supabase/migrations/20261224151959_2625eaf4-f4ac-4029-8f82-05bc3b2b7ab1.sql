-- Public caller-rights wrappers call these guarded functions; each enforces _payroll_guard() itself.
GRANT EXECUTE ON FUNCTION
  payroll_internal.payroll_save_casual_work(text,date,text,time,time,text),
  payroll_internal.payroll_remove_casual_work(text,text),
  payroll_internal.payroll_holiday_recount_apply(text),
  payroll_internal.holiday_recount_2026()
TO authenticated;

-- The trigger reads payroll allocations/records and month_key, which the editing user cannot always reach.
ALTER FUNCTION payroll_internal.protect_hourly_leave() SECURITY DEFINER;
ALTER FUNCTION payroll_internal.protect_hourly_leave() SET search_path = public;