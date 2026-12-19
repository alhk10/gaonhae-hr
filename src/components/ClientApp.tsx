import '@/utils/accessAutoRefresh';
import { Suspense, useLayoutEffect, type ReactNode } from 'react';
import { useLocation } from '@/lib/router-compat';
import { AuthProvider } from '@/contexts/AuthContext';
import { ScreenLockProvider } from '@/contexts/ScreenLockContext';
import { Toaster } from '@/components/ui/sonner';
import AuthQueryCacheBridge from '@/components/auth/AuthQueryCacheBridge';
import ErrorBoundary from '@/components/ErrorBoundary';
import { LoadingFallback } from '@/components/LoadingFallback';
import { installPasteToFileInput } from '@/utils/pasteToFileInput';

// ported from main.tsx: runs once, in the browser, before the app renders.
installPasteToFileInput();

// Apply before paint, including lazy loading and controls portalled to document.body.
const AccessMotionScope = () => {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const isAccess = pathname.replace(/\/+$/, '') === '/access'
      || (pathname === '/' && window.location.hostname.startsWith('gradinglist.'));
    if (isAccess) root.dataset['accessMotion'] = 'instant';
    else delete root.dataset['accessMotion'];
    return () => { delete root.dataset['accessMotion']; };
  }, [pathname]);
  return null;
};

// The whole signed-in app runs in the browser only, exactly as before the upgrade.
export default function ClientApp({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <AccessMotionScope />
      <AuthProvider>
        <AuthQueryCacheBridge />
        <ScreenLockProvider>
          <div className="min-h-screen bg-background">
            <Suspense fallback={<LoadingFallback />}>{children}</Suspense>
            <Toaster />
          </div>
        </ScreenLockProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
