# /hello: Back to the student menu before resetting

## Requested behaviour

Back should return through the chat without losing the recognised student or their entered details. The boundary is the recognised student's action menu for payments, lessons and personal information—not the initial name and birth-date screen.

```text
Student action menu → Selected action → Further steps
                    ← Back            ← Back

Student action menu → Back → Refresh /hello → Empty identification screen
```

## What the current code does

`PublicHelloChat.tsx` records previous screens in `stageHistory`, but its on-screen Back handler and browser Back handler both immediately reload `/hello`. The recognised student menu is the `matched` screen. Completion screens also display that menu, and currently clear the previous-screen history.

The existing-invoice payment flow already attempts to undo temporary early-payment and membership changes when leaving its payment screen, with a separate cleanup path on page exit. These protections must remain intact when Back stops refreshing the page.

## Changes in implementation order

1. **Define one navigation rule for both Back controls.** Within a recognised student's flow, Back returns to the previous appropriate screen. It must stop at the student action menu, never revisit identification or student matching while preserving that session. If there is no usable previous screen, return to that menu.
2. **Make the menu the reset boundary.** Back at the student action menu refreshes `/hello`, clears entered details and the active chat context, and shows empty identification fields. Provide the same boundary on completion screens that display the action menu, without reopening a completed submission.
3. **Keep browser Back consistent.** Maintain a page-local history guard through repeated Back actions and new menu selections. Avoid duplicate navigation, stale history handlers, unexpected exits and loops. Do not put personal details in browser history.
4. **Respect explicit return actions.** “Back to menu” goes directly to the student action menu. Ordinary Back moves one step. Preserve the pre-identification help, registration and trial paths without inventing a recognised student; their explicit “check my details” action returns to identification.
5. **Preserve safe payment cleanup.** Leaving an unpaid existing-invoice payment screen must undo its temporary adjustments and refresh the displayed invoices. Clear temporary membership choices when abandoning the corresponding payment flow. Account for a pending adjustment request finishing after Back. Do not undo completed payments, resubmit transactions or delete saved student information.
6. **Verify the full journey and record the rule.** Add navigation tests, exercise the running /hello page, and update the project architecture note. No pricing or eligibility changes.

## Checks

- Both the on-screen Back button and browser Back: action → intermediate steps → student menu, with the same student and entered details retained.
- One more Back from the student menu: actual refresh, empty name and birth-date fields, no active recognised student.
- Repeat a second action after returning to the menu; Back remains correct and does not replay the first action's history.
- Explicit “Back to menu” from competition and other applicable screens returns directly to the menu.
- Leave an unpaid invoice checkout with temporary membership/early-payment changes; confirm restoration, including Back before the adjustment finishes.
- Completed payment/registration/lesson-request screens do not reopen submission steps or repeat a submission when Back is pressed.
- Unmatched visitor help, registration and trial journeys remain navigable.
- Check the newest build results and run the tests covering navigation and payment cleanup. Report any journey that cannot be exercised without submitting real data.

## Technical details

- Main change: `src/pages/public/PublicHelloChat.tsx`, with a small testable navigation helper if useful.
- Use the existing React Router and browser history; synchronise `stageHistory`, the active stage and the browser guard through a shared Back decision.
- Normalise recognised-student history at `matched`; completion screens with the action menu are also reset boundaries.
- Preserve the existing session validation and payment cleanup calls; review their asynchronous completion before allowing a stale request to repopulate the payment screen.
- Keep navigation state in memory. No schema changes, no new browser-stored personal data, and no changes to historical invoices or payments.
