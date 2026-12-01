# Lesson Plan tab in /access

## What staff get
- A new **Lesson Plan** tab in /access, placed after Attendance, for every branch password (view-only attendance passwords can view but not edit).
- At the top: branch (current active branch), term picker and week arrows. Weeks follow the branch's term calendar (Week 1 = term start, Monday-start weeks, term breaks skipped), showing "Week 3 · 13/01/2027 – 19/01/2027".
- Each week can hold **several plans** (e.g. "Beginners", "Poom/Dan class"). Each plan card shows its title, total duration and its activity list.
- Buttons: Add plan, Edit plan (rename/notes), Delete plan (with confirmation).
- Inside a plan, an ordered list of rows, each with:
  - **Duration** (minutes)
  - **Activity**: title, optional image (upload, tap to zoom), optional link (opens in a new tab)
- Add row, edit row, remove row, move up/down. Total minutes shown at the bottom.
- Plans are saved per branch, term and week; a "Copy from previous week" button duplicates a plan into the current week.

## Technical details
- New tables (migration with GRANTs + RLS, no direct client access; all writes via password-gated SECURITY DEFINER RPCs using `_access_scope`/`_scope_has`, like other /access features):
  - `lesson_plans`: id, branch_id, term_id (term_calendars), week_number, title, notes, sort_order, created_by_label, timestamps.
  - `lesson_plan_activities`: id, plan_id (FK cascade), sort_order, duration_minutes, title, image_path, link_url, timestamps.
- RPCs: `access_lesson_plans_list(p_password, branch, term, week)`, `access_lesson_plan_upsert`, `access_lesson_plan_delete`, `access_lesson_plan_activity_upsert`, `access_lesson_plan_activity_delete`, `access_lesson_plan_copy`.
- Private storage bucket `lesson-plan-images` (image/*, 10MB); upload and signed preview through a small edge function gated by the staff password, same pattern as the student-certificate function.
- Link field validated as http(s) URL.
- Frontend: `src/components/lessonPlan/LessonPlanTab.tsx` (+ plan dialog, activity row editor), week math reused from `src/utils/attendanceWeek.ts`, wired into `PublicGradingList.tsx` tabs; auto-refresh after saves already handled by `accessAutoRefresh`.
- Dates shown DD/MM/YYYY via `@/utils/dateFormat`.

## Optional ideas
- Share plans across branches (all-branch password templates).
- Print a week's plans as PDF.
