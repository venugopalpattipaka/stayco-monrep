import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { router } from "@/router";
import { Suspense } from "react";
import { RouterProvider } from "react-router-dom";

export default function App() {
  return (
    <ErrorBoundary>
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
      </AuthProvider>
    </ErrorBoundary>
  );
}
