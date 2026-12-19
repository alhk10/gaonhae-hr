import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ApprovalOptions } from "@/lib/api-schemas/approvals";
import { loadOptions, requireSuperadmin } from "@/lib/approvals/approvals.server";

export const Route = createFileRoute("/api/public/approvals/options")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getApprovalOptions",
        input: z.object({ kind: z.string().max(60), id: z.uuid() }),
        output: ApprovalOptions,
        handler: async ({ input, supabase, request }) => {
          await requireSuperadmin(supabase, request);
          return loadOptions(supabase, input.kind, input.id);
        },
      }),
    ),
  },
});
