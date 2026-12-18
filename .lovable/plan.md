# Remove non-loading animations from /hello and /access

## Scope
Apply both requests: make /hello and /access display changes immediately, while keeping loading animations. Other pages, saved data, payment rules and access permissions remain unchanged.

## Confirmed findings
- /hello uses smooth automatic chat scrolling and colour transitions on choices and product cards.
- /access uses shared controls and popups, plus shadow/image transitions and smooth scrolling in event settings.
- Shared dialogs, confirmations, dropdowns and popovers include fade, zoom and slide animations. Their content is rendered outside the page container, so changing only the page container would miss them.
- Loading indicators appear in payment scanning, student loading, invoice loading and saving actions; these must remain animated.

## Changes
1. Add a page-specific motion setting active only on /hello and /access, including the password screen and all branch scopes. Remove it when navigating away.
2. Disable non-loading transitions and animations throughout these two pages: buttons, cards, tabs, switches, expanding sections, image effects and popup opening/closing. Keep immediate selected, focus and pointer feedback; do not alter placement or visibility.
3. Cover popups rendered outside the page container and notification messages, without removing their display duration or auto-dismiss behaviour.
4. Replace smooth scrolling with immediate scrolling on these pages, preserving the same destinations and /hello Back behaviour.
5. Preserve loading spinners, scanning indicators, saving indicators and loading placeholders. Explicitly distinguish loading effects from decorative effects rather than disabling every animation indiscriminately.

## Technical details
- Use a route-scoped marker and narrowly scoped CSS overrides, covering both page content and portalled controls. Avoid globally changing the shared controls' default styling.
- Inspect nested controls for JavaScript-driven animation or explicit smooth scroll calls; CSS alone does not cancel those calls.
- Preserve static transforms used to position dialogs, images and dropdowns; remove only animated interpolation.
- Restore normal motion after leaving either page, including navigation between them and browser Back.
- No database changes or dependency additions are required.

## Verification
- Check /hello identification, student menu, notices, membership choices, payment controls and dropdowns on desktop and phone layouts.
- Check /access password screen, Summary, tab switching, invoice/collection windows and event settings on desktop and phone layouts.
- Inspect computed styles and active animations to confirm decorative effects are absent, including popup overlays and notification messages.
- Exercise loading/scanning/saving states to confirm their animations still run; use simulated responses where needed to avoid changing real records.
- Navigate to another page and confirm its animations remain unaffected. Verify focus, dismissal and scrolling still work.
- Check the project's build results after implementation.

## Expected outcome
Both pages react without visual animation delays. This removes animation overhead and waiting for effects; it does not make network requests or data loading inherently faster.
