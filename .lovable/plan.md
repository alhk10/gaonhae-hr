# Show /hello notices every time

## What changes
- Active notices for the student's branch pop up every time the student opens /hello and is recognised, even if they closed them before.
- Closing a notice still moves to the next one during that visit, so the same notice doesn't come back over and over within one visit.
- The login popup order stays the same: Notices first, then Unpaid Invoice, School Fees, Grading, Profile.

## Technical details
- `src/components/hello/HelloNoticesPopup.tsx` currently remembers dismissed notice ids in localStorage (`hello_seen_notices_<student>`), so a notice shows only once per device.
- Replace that with in-memory state that resets on each visit (component mount / new student session); stop reading and writing localStorage.
- No database changes.
