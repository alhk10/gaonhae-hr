# Routes
- `__root.tsx` loads the whole app in the browser only (`ClientApp`), so sign-in and page code never run on the server.
- Access guards come from `src/components/auth/lazyRouteWrappers`; every protected route file keeps its guard, so no page becomes public.
- `src/styles.css` keeps Tailwind v3 look-alike defaults (HSL tokens, v3 palette, fixed line heights, sibling-margin spacing, staff list rules in the utilities layer), so existing screens render as before; change them only deliberately.
- `loose()` from `src/lib/legacyTypes.ts` is a type-only bridge for pre-strict call sites; never use it in new code.
