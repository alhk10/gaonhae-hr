# Payroll
- `/payroll` uses `preparePayroll` and guarded RPCs: original-month MOM/CPF, once-only sources and frozen snapshots align every step. Employee-specific reopening keeps unselected records frozen, retains actual payments and replaces the latest payslip; legacy corrections use supplements. `payroll_run_reviews` hashes each card, so only changed staff re-review.
