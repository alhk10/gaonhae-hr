import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ApprovalList, DecideInput, DecideOutput } from "@/lib/api-schemas/approvals";
import { decide, loadApprovals, requireSuperadmin } from "@/lib/approvals/approvals.server";

export const Route = createFileRoute("/api/public/approvals")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listApprovals",
        input: z.object({ group: z.string().max(40).optional() }),
        output: ApprovalList,
        handler: async ({ input, supabase, request }) => {
          await requireSuperadmin(supabase, request);
          const result = await loadApprovals(supabase);
          const siteUrl = process.env["LOVABLE_SITE_URL"] || null;
          const cards = input.group ? result.cards.filter((c) => c.group === input.group) : result.cards;
          return { cards, failed: result.failed, siteUrl };
        },
      }),
      apiPost({
        name: "decideApproval",
        input: DecideInput,
        output: DecideOutput,
        handler: async ({ input, supabase, request }) => {
          const email = await requireSuperadmin(supabase, request);
          return decide(supabase, email, input);
        },
      }),
    ),
  },
});
