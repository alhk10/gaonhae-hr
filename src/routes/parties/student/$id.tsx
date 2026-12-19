import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const StudentDetails = lazy(() => import("@/pages/parties/StudentDetails"));

export const Route = createFileRoute("/parties/student/$id")({
  component: () => (
    <SalesRoute><StudentDetails /></SalesRoute>
  ),
});
