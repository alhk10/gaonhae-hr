# Why the 6 school-fee payments did not verify automatically

## Cause
All six payments (Jade Sauer, Ava Tan, Theodore Tan, Dia Cleme, Sophia Ng, Lucas Angelakis, sent today 14:36–14:52 SGT) were sent to the proof reader. The AI service refused every read with "payment required" (out of AI credit). So each was saved as "unreadable", and only proofs that are read and match exactly verify automatically. Payments before 14:00 today verified normally.

## Fix
1. Top up AI credit for the workspace (Settings → Plans & credits). This is needed before any proof can be read.
2. When the AI service is out of credit or busy, leave the payment as "not yet read" instead of "unreadable", so it can be tried again.
3. Try unread payment proofs again automatically every 15 minutes (last 7 days, pending only), so nothing waits for staff once credit is back.
4. After credit is restored, read these six proofs again; exact matches then verify and invoices update by themselves.
5. Superadmin and /access Summary show a short notice "Proof reader unavailable — out of AI credit" while this happens.

## Technical details
- `scan-payment-proof`: on gateway 402/429/5xx, skip the update (keep `proof_scan_status` null) and record the error in the response; add `retry_pending` mode scanning pending non-cash payments with null status from the last 7 days (max 50), plus guards purchases.
- pg_cron job `scan-payment-proof-retry` every 15 min via `net.http_post` with the publishable key (run_sql).
- One-off: reset `proof_scan_status` to null for payments whose `proof_scan_details->>'http_status'` is 402/429 and still pending, then call retry.
- Notice: read latest failure from `system_settings` key written by the function.
