# Fix invoice preview: blank invoice and "Couldn't load payments"

## What I found
- **Payments (cause confirmed):** The password-based payment lookup fails for every invoice. It treats the branch code (for example "balmoral") as a different kind of ID and errors out before returning anything. When the device isn't also signed in as a staff account, the backup lookup returns nothing too, so the box says "Couldn't load payments". Gaspard's INV-202611-0460 does have 1 payment saved. The data is fine and only the display is broken.
- **Blank invoice (grey bar):** The invoice is created, but the page viewer shows nothing and gives no error. This most likely happens when the PDF reader fails to start in the background on some devices. If it hangs, it never reports a problem.

## Steps
1. Fix the payment lookup so it reads the branch code correctly. The branch check still runs, so staff only see payments for their own branches, and all-branch access still sees everything.
2. Check every other password-gated lookup for the same branch-code mistake and fix any I find.
3. Make the invoice viewer reliable:
   - Show "Loading invoice…" while pages draw.
   - If the reader doesn't finish within a few seconds, or fails, show an error with an "Open / Print" fallback instead of an empty grey bar.
   - If the background reader can't start, draw the pages without it.
4. Open INV-202611-0460 in /access with a Balmoral password, on both desktop and phone sizes. Confirm the invoice pages and the payment both appear, and that the Paid amount shows S$114.45.

## Technical details
- `access_invoice_payments` declares `v_branch uuid`, but `invoices.branch_id` and `branches.id` are `text`. Change the variable to `text` in a migration.
- Search the other `access_*` functions for `uuid` variables that hold branch ids.
- `PdfPagesPreview.tsx`: add a loading state, a timeout around `getDocument`, a fallback to `disableWorker`, and an error state with an open-in-new-tab link.
- `InvoicePaymentsList.tsx`: keep the current order (password lookup first, then the signed-in lookup).
