import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clock, ShieldAlert } from "lucide-react";

export function OwnerRoute({ children }: { children: ReactNode }) {
  const { roles } = useAuth();

  return (
    <ProtectedRoute>
      {roles.includes("owner") ? (
        <>{children}</>
      ) : (
        <section className="px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg shadow-slate-900/5 sm:p-12">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-4 ring-amber-50">
              <Clock className="h-7 w-7" />
            </div>

            <span className="mt-6 inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200">
              Host Onboarding Status
            </span>

            <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
              Host Access Awaiting Activation
            </h1>

            <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Your partner portal opens once your listing application is reviewed and approved by
              the StayCo operations team. You can submit or resume your property listing below.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/host/onboarding"
                className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64]"
              >
                <span>Complete Property Application</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/"
                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
              >
                Return to Storefront
              </Link>
            </div>
          </div>
        </section>
      )}
    </ProtectedRoute>
  );
}

export default OwnerRoute;
