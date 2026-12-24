import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PayrollRoute } from "@/components/auth/lazyRouteWrappers";

const PayslipManagement = lazy(() => import("@/pages/PayslipManagement"));

export const Route = createFileRoute("/payslip-management")({
  head:()=>({meta:[{title:'Payslip Management | Gaonhae'},{name:'description',content:'Manage saved payroll payslips.'},{property:'og:title',content:'Gaonhae payslip management'},{property:'og:description',content:'Protected employee payroll records.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),
  component: () => (
    <PayrollRoute><PayslipManagement /></PayrollRoute>
  ),
});
