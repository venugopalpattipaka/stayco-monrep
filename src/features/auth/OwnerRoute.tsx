import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function OwnerRoute({ children }: { children: ReactNode }) {
  const { roles } = useAuth();
  return (
    <ProtectedRoute>
      {roles.includes("owner") ? (
        <>{children}</>
      ) : (
        <section className="px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-3xl rounded-[28px] border border-[var(--color-border)] bg-white p-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
              Owner access
            </p>
            <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
              Host access has not been activated yet
            </h1>
            <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
              Booking management opens after a platform administrator approves your host access. You
              can start or continue your property application now.
            </p>
            <Link
              to="/host/onboarding"
              className="focus-ring mt-6 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
            >
              Start property application
            </Link>
          </div>
        </section>
      )}
    </ProtectedRoute>
  );
}
