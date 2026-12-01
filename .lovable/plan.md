# Add a description to each lesson plan activity

## What changes
- Each activity in the Lesson Plan editor gets a **Description** box (multi-line, optional) under the Activity title, above the Link / Image row.
- The description is saved with the activity, shown when viewing a plan in the Lesson Plan tab (under the activity title, line breaks kept), and copied along when using "copy from previous week".
- Existing activities simply have an empty description.

## Technical details
- Migration: `ALTER TABLE public.lesson_plan_activities ADD COLUMN description text;`
- Update the password-gated `access_lesson_plan*` save/read/copy functions to write and return `description` (trimmed, empty → null).
- `src/services/lessonPlanService.ts`: add `description` to the activity type and save payload.
- `src/components/lessonPlan/LessonPlanDialog.tsx`: add a Textarea per activity row.
- `src/components/lessonPlan/LessonPlanTab.tsx`: render the description in the plan view.
