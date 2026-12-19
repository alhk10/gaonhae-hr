import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { InvoiceSummary } from "@/lib/api-schemas/approvals";
import { loadInvoice, requireSuperadmin } from "@/lib/approvals/approvals.server";

export const Route = createFileRoute("/api/public/invoices/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInvoiceSummary",
        input: z.object({ id: z.uuid() }),
        output: InvoiceSummary,
        handler: async ({ input, supabase, request }) => {
          await requireSuperadmin(supabase, request);
          return loadInvoice(supabase, input.id);
        },
      }),
    ),
  },
});
