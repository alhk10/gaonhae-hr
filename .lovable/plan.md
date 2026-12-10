# Fix "Cannot access 'rt' before initialization" when opening Edit invoice

## What is happening
The invoice window crashes as soon as it opens. Yesterday's change for the manual Term 4 early discount added a new saved value (the standalone Term 4 discount amount). The invoice totals are worked out near the top of the window's code and already read that value, but the value is only set up much further down. The browser refuses to read a value before it is set up, so the whole page shows "Something went wrong". ("rt" is that value's shortened name in the published app.)

This affects every place that opens the invoice window (Edit on the invoice preview in /access and the dashboards, and Create invoice), not only INV-202612-0320.

## Fix
1. Move the setup of the standalone Term 4 discount amount (and the small reset that goes with it) up beside the other invoice state, before the totals are worked out.
2. Check the rest of the invoice window for any other value read before it is set up (Term 4 lookup, discount product ids), and move those too if needed.
3. Check the other windows changed yesterday the same way.

## Checks
- Build log is clean.
- Open the app, open an invoice preview, click Edit: the edit window appears with items and totals.
- Open Create invoice: the Term 4 manual discount box still works and the total drops by the typed amount.

## Technical details
- `src/components/sales/InvoiceDialog.tsx`: `const { subtotal, ... } = calculateTotals();` (line ~1384) runs during render and reads `standaloneEarly`, which is declared with `useState` at line ~1709 → temporal dead zone ReferenceError. Move `useState(standaloneEarly)` + its reset `useEffect` above `calculateTotals` (near `branchTerms`, line ~432). `term4` and `discountProductIds` are only read inside handlers/JSX after their declarations, but will be verified.
- No database change.
