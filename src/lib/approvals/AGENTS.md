# Phone approvals
- The superadmin approvals phone app reads/decides only through typed operations in `src/routes/api/public/` (card mapping in `src/lib/approvals/cards.ts`, superadmin check in `approvals.server.ts`); it offers a decision only where the website's decision is one database routine or status update, so the app never re-implements multi-step approval logic.
