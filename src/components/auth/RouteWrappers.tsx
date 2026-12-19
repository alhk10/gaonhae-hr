import { lazy, type ReactNode } from 'react';
import type { AdminAccessPermissions, EmployeePageAccessPermissions } from '@/types/employee';
import { PayrollProvider } from '@/contexts/PayrollContext';
import AuthGuard from './AuthGuard';
import PageAccessGuard from './PageAccessGuard';

const SalesAccessGuard = lazy(() => import('@/components/sales/SalesAccessGuard'));

type Permission = keyof AdminAccessPermissions | keyof EmployeePageAccessPermissions;

// Reusable route wrapper to reduce AuthGuard + PageAccessGuard boilerplate
export const ProtectedRoute = ({ permission, children }: { permission?: Permission | undefined; children: ReactNode }) => (
  <AuthGuard>
    {permission ? <PageAccessGuard requiredPermission={permission}>{children}</PageAccessGuard> : children}
  </AuthGuard>
);

export const SalesRoute = ({ children }: { children: ReactNode }) => (
  <AuthGuard>
    <SalesAccessGuard>{children}</SalesAccessGuard>
  </AuthGuard>
);

// Wrap payroll routes with PayrollProvider so it only loads on payroll pages
export const PayrollRoute = ({ permission, children }: { permission?: Permission | undefined; children: ReactNode }) => (
  <ProtectedRoute permission={permission}>
    <PayrollProvider>{children}</PayrollProvider>
  </ProtectedRoute>
);
