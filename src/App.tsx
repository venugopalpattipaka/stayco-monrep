import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { queryClient } from "@/lib/query-client";
import { router } from "@/router";
import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense } from "react";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Suspense
            fallback={
              <div className="grid min-h-screen place-items-center bg-[var(--color-surface)] text-sm text-[var(--color-muted-text)]">
                Loading StayCo...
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
