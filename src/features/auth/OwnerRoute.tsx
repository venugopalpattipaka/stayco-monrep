import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Loader2, LogOut, ShieldAlert } from "lucide-react";
import { getConfiguredAppOrigins, getCurrentAppKey } from "@/lib/domainConfig";
import { isNativePlatform, openExternalUrl } from "@/platform";
import {
  getSupervisorAssignedProperties,
  hasCachedSupervisorAccess,
} from "@/services/propertyStaffService";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";

export function OwnerRoute({
  children,
  allowSupervisor = false,
}: {
  children: ReactNode;
  allowSupervisor?: boolean;
}) {
  const { user, roles, isLoading } = useAuth();
  const navigate = useNavigate();
  const isOwner = roles.includes("owner");
  const isSupervisorRole = roles.includes("supervisor");
  const needsCheck = Boolean(user && !isOwner && !isSupervisorRole && allowSupervisor);
  const cachedSupervisorHit = needsCheck ? hasCachedSupervisorAccess(user?.uid) : false;

  const [checkingSupervisor, setCheckingSupervisor] = useState(needsCheck && !cachedSupervisorHit);
  const [hasSupervisorAccess, setHasSupervisorAccess] = useState(cachedSupervisorHit);

  useEffect(() => {
    let active = true;
    if (!user || isOwner || isSupervisorRole || !allowSupervisor) {
      setCheckingSupervisor(false);
      return;
    }

    if (hasCachedSupervisorAccess(user.uid)) {
      setHasSupervisorAccess(true);
      setCheckingSupervisor(false);
    } else {
      setCheckingSupervisor(true);
    }
    getSupervisorAssignedProperties()
      .then((res) => {
        if (!active) return;
        if (
          (res.properties && res.properties.length > 0) ||
          (res.assignments && res.assignments.length > 0)
        ) {
          setHasSupervisorAccess(true);
        }
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setCheckingSupervisor(false);
      });

    return () => {
      active = false;
    };
  }, [user, isOwner, isSupervisorRole, allowSupervisor]);

  const isSupervisor = isSupervisorRole || hasSupervisorAccess;
  const isAllowed = isOwner || (allowSupervisor && isSupervisor);

  if (isLoading || (allowSupervisor && checkingSupervisor)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[#1b2e4b]" />
          <p className="text-xs font-semibold text-slate-500">
            Verifying supervisor operations access...
          </p>
        </div>
      </div>
    );
  }

  return (
    <ProtectedRoute requiredApp="host">
      {isAllowed ? (
        <>{children}</>
      ) : (
        <section className="px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg shadow-slate-900/5 sm:p-12">
            {isSupervisor ? (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-4 ring-rose-50">
                  <ShieldAlert className="h-7 w-7" />
                </div>

                <span className="mt-6 inline-flex rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-rose-800 border border-rose-200">
                  Restricted Section
                </span>

                <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">
                  Host Owner Access Required
                </h1>

                <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  This section (financials, earnings, reports, coupons, subscription, or staff
                  administration) is strictly reserved for property owners.
                </p>

                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    to="/host/dashboard"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64]"
                  >
                    <span>Back to Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (isNativePlatform() && getCurrentAppKey() === "host") {
                        void openExternalUrl(getConfiguredAppOrigins().guest);
                      } else {
                        void navigateToApplication("guest", "/", (to) => navigate(to));
                      }
                    }}
                    className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                  >
                    Return to Storefront
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutAcrossApplications((to) => navigate(to))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            ) : (
              <>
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
                  Your partner portal opens once your listing application is reviewed and approved
                  by the StayCo operations team. You can submit or resume your property listing
                  below.
                </p>

                <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-left">
                  <p className="text-xs font-semibold text-blue-900">
                    Are you an invited Property Supervisor?
                  </p>
                  <p className="mt-1 text-xs text-blue-700">
                    Ensure you sign in using the exact phone number or email address your host used
                    when sending your invitation.
                  </p>
                </div>

                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setCheckingSupervisor(true);
                      getSupervisorAssignedProperties({ forceRefresh: true })
                        .then((res) => {
                          if (
                            (res.properties && res.properties.length > 0) ||
                            (res.assignments && res.assignments.length > 0)
                          ) {
                            setHasSupervisorAccess(true);
                          }
                        })
                        .finally(() => setCheckingSupervisor(false));
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-slate-900"
                  >
                    <span>Re-check Supervisor Access</span>
                  </button>
                  <Link
                    to="/host/onboarding"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64]"
                  >
                    <span>Complete Property Application</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (isNativePlatform() && getCurrentAppKey() === "host") {
                        void openExternalUrl(getConfiguredAppOrigins().guest);
                      } else {
                        void navigateToApplication("guest", "/", (to) => navigate(to));
                      }
                    }}
                    className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                  >
                    Return to Storefront
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutAcrossApplications((to) => navigate(to))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </ProtectedRoute>
  );
}

export default OwnerRoute;
