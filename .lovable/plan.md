# Notices before outstanding payment pop-up on /hello

## Goal
When a student is recognised on /hello, all active notices show first (in the order set in /access). Only after the last notice is closed does the Outstanding invoices pop-up appear, followed by the existing order (grading, progress card, membership, limited edition).

New order: Notices > Outstanding invoices > Grading ready > Progress card > Membership > Limited edition.

## Changes
- Notices pop-up no longer waits for the outstanding, grading, card or membership pop-ups; it opens first.
- Notices pop-up reports when it is showing and when all notices are done (or there are none / still loading finished with none).
- Outstanding invoices pop-up waits until notices are done; the rest of the chain already waits on outstanding, so it follows automatically.
- Ordering a product from a notice still jumps to that category; outstanding pop-up then appears once the visitor is back on the main screen (unchanged behaviour of dismissal).

## Technical details
- `src/components/hello/HelloNoticesPopup.tsx`: add `onDone` / `onVisible` callbacks fired when the queue is empty after load.
- `src/pages/public/PublicHelloChat.tsx`: `noticesDone` state (reset per matched student); `showOutstandingPopup` adds `&& noticesDone`; HelloNoticesPopup `enabled={stage==='matched'}`.
- Update memory Login Popup Sequence to Notices > Outstanding > ... (already lists Notices first).
- Verify in browser with a test student having a notice and an unpaid invoice.
