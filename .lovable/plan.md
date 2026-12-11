# Poom/Dan grading stage tracking

## Goal
Staff can set which stage a Poom or Dan student has completed, and grading picks the right next test. For example, Elijah Tan (1st Poom, Stage 2 done) gets Stage 3 next, then 1st Poom >> 2nd Poom.

## What changes for staff
- In /access Students → Edit Student, a "Completed stage" picker appears for Poom and Dan belts:
  - 1st Poom / 1st Dan: None, Stage 1–3
  - 2nd Poom / 2nd Dan: None, Stage 4–10
  - 3rd Poom / 3rd Dan: None, Stage 11–26
- The stage shows beside the belt in the student list and in the student profile.
- Changing the belt resets the stage to None.
- Each stage change is recorded in the student change log.

## What changes in grading
- The next grading follows the saved stage: Stage 2 done → Stage 3; the band's last stage done → the belt test (for example 1st Poom >> 2nd Poom).
- When no stage is saved, today's invoice-based detection is used.
- Passing a Stage grading moves the saved stage forward automatically.

## Data fix
- Set Kai Yuan Elijah Tan (Kembangan, 1st Poom) to Stage 2 completed.
- Elijah Song Ming Tan (Balmoral, 1st Poom) has the same paid Stage history; he is left unchanged unless you say he should also be Stage 2.

## Technical details
- Migration: `students.poom_dan_stage int null` with a validation trigger that keeps it inside the band for `current_belt` and clears it when the belt changes.
- Extend the student update RPC behind `adminUpdateStudentBasic` with `p_poom_dan_stage`, using the existing password/scope guard, and log to `student_change_logs`.
- `get_student_completed_grading_stages`: when `poom_dan_stage` is set, return band.from..poom_dan_stage; otherwise keep the current logic.
- Passed-result path: if the graded product is "Stage N", set `poom_dan_stage = N`.
- Frontend: picker in `StudentEditDialog.tsx`, badge in directory/profile; `computeNextGradingDefault` already turns completed stage numbers into the next product.
- Unit test: Stage 2 → Stage 3, Stage 3 → 1st Poom >> 2nd Poom.
