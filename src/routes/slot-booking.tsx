import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const SlotBooking = lazy(() => import("@/pages/SlotBooking"));

export const Route = createFileRoute("/slot-booking")({
  component: () => (
    <ProtectedRoute permission="slotBookingEmployee"><SlotBooking /></ProtectedRoute>
  ),
});
