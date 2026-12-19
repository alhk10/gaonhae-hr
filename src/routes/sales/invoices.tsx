import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const InvoiceManagement = lazy(() => import("@/pages/sales/InvoiceManagement"));

export const Route = createFileRoute("/sales/invoices")({
  component: () => (
    <SalesRoute><InvoiceManagement /></SalesRoute>
  ),
});
