import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const AdminSlotBooking = lazy(() => import("@/pages/AdminSlotBooking"));

export const Route = createFileRoute("/admin-slot-booking")({
  component: () => (
    <ProtectedRoute permission="slotBooking"><AdminSlotBooking /></ProtectedRoute>
  ),
});
