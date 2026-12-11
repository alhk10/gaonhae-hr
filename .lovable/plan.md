# Poom/Dan grading stage tracking

## Goal
Staff can set which stage a Poom/Dan student has completed, and grading picks the right next test. Example: Elijah Tan (1st Poom, Stage 2 done) gets Stage 3 next, then 1st Poom >> 2nd Poom.

## What changes for staff
- In /access Students → Edit Student, a "Completed stage" picker appears for Poom and Dan belts:
  - 1st Poom / 1st Dan: None, Stage 1–3
  - 2nd Poom / 2nd Dan: None, Stage 4–10
  - 3rd Poom / 3rd Dan: None, Stage 11–26
- The stage shows beside the belt in the student list and profile.
- Changing the belt resets the stage to None.
- Each change is saved in the student change log.

## What changes in grading
- The next grading uses the saved stage. Stage 2 done → Stage 3. Last stage of the band done → the belt test (e.g. 1st Poom >> 2nd Poom).
- When no stage is saved, the current invoice-based detection is used.
- A passed Stage grading moves the saved stage forward automatically.

## Data fix
- Set Kai Yuan Elijah Tan (Kembangan) to Stage 2 completed. Please confirm whether Elijah Song Ming Tan (Balmoral) should also be set to Stage 2.

## Technical details
- Migration: `students.poom_dan_stage int null`, validation trigger that keeps it in the band for the current belt and clears it on belt change.
- Extend the student update RPC used by `adminUpdateStudentBasic` with `p_poom_dan_stage`, behind the existing password/scope guard, and log to `student_change_logs`.
- `get_student_completed_grading_stages`: when `poom_dan_stage` is set, return stages band.from..poom_dan_stage; otherwise use current logic.
- Passed-result handler: if the graded product is "Stage N", set `poom_dan_stage = N`.
- Frontend: `StudentEditDialog.tsx` picker, directory/profile badge; `computeNextGradingDefault` unchanged (it already uses completed stage numbers).
- Test: unit test for the stage → next product rule (Stage 2 → Stage 3, Stage 3 → 1st Poom >> 2nd Poom).
