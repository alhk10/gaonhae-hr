# Shared helpers
- /hello Back uses `helloNavigation` with an in-memory student-menu boundary; serialize unpaid adjustment cleanup after pending requests, so Back preserves identity without replaying completed submissions.
- /hello membership selections stay unissued until `hello_submit_membership_payment` records invoice and payment atomically; never delete existing invoices or undo discounts on `pagehide` (banking-app switches). Back and stale cleanup restore existing-invoice discounts; payment compares `p_expected_total` against saved totals.
