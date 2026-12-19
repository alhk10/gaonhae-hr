import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { StudentSummary } from "@/lib/api-schemas/approvals";
import { loadStudent, requireSuperadmin } from "@/lib/approvals/approvals.server";

export const Route = createFileRoute("/api/public/students/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getStudentSummary",
        input: z.object({ id: z.uuid() }),
        output: StudentSummary,
        handler: async ({ input, supabase, request }) => {
          await requireSuperadmin(supabase, request);
          return loadStudent(supabase, input.id);
        },
      }),
    ),
  },
});
