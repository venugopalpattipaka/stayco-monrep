import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { queryClient } from "@/lib/query-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";
import { prefetchCrossDomainHandoffFromLocation } from "@/services/sessionService";

type AppRouter = Parameters<typeof RouterProvider>[0]["router"];

prefetchCrossDomainHandoffFromLocation();

if (typeof window !== "undefined" && window.location.pathname === "/auth/callback") {
  const buildRole = import.meta.env.VITE_APP_ROLE || "all";
  if (buildRole === "host") {
    void import("@/layouts/OwnerShell");
    void import("@/features/auth/OwnerRoute");
    void import("@/pages/OwnerDashboardPage");
  } else if (buildRole === "admin") {
    void import("@/features/auth/AdminRoute");
    void import("@/pages/AdminPage");
  } else if (buildRole === "support") {
    void import("@/features/auth/SupportRoute");
    void import("@/pages/SupportDashboardPage");
  }
}

export function StayCoAppRoot({
  router,
  loadingLabel = "Loading StayCo...",
}: {
  router: AppRouter;
  loadingLabel?: string;
}) {
  useEffect(() => {
    prefetchCrossDomainHandoffFromLocation();
  }, []);
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Suspense
            fallback={
              <div className="grid min-h-screen place-items-center bg-[var(--color-surface)] text-sm text-[var(--color-muted-text)]">
                {loadingLabel}
              </div>
            }
          >
            <RouterProvider router={router} />
          </Suspense>
          <Toaster
            position="top-right"
            richColors
            closeButton
            mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
          />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default StayCoAppRoot;
