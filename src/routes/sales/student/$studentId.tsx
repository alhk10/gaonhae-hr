import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const StudentProfile = lazy(() => import("@/pages/sales/StudentProfile"));

export const Route = createFileRoute("/sales/student/$studentId")({
  component: () => (
    <SalesRoute><StudentProfile /></SalesRoute>
  ),
});
