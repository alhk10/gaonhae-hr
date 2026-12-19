# Make “Amount to pay” larger and red on `/hello`

## Change
- Update both `/hello` payment summaries in `src/pages/public/PublicHelloChat.tsx`: the new-payment checkout and the existing-invoice payment screen shown in the screenshot.
- Increase the **Amount to pay** label from small to normal text size, and the amount from normal to large text size.
- Display both the label and amount in the existing red `text-destructive` colour, retaining their bold styling and alignment.
- Leave totals, calculations, payment controls, competition forms and all other pages unchanged.

## Verification
- Check both payment screens at desktop and phone widths with simulated invoice data.
- Confirm the complete label and amount remain visible without wrapping or overlapping, and that only their size and colour changed.
