import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { exchangeCrossDomainHandoff } from "@/services/sessionService";
import { buildEntryLoginUrl, getCurrentAppKey } from "@/lib/domainConfig";
import { isStaffRole } from "@/lib/roles";

function preloadTargetPortalRoutes(appKey: ReturnType<typeof getCurrentAppKey>) {
  const buildRole = import.meta.env.VITE_APP_ROLE || "all";
  if ((buildRole === "host" || buildRole === "all") && appKey === "host") {
    void import("@/layouts/OwnerShell");
    void import("@/features/auth/OwnerRoute");
    void import("@/pages/OwnerDashboardPage");
  } else if ((buildRole === "admin" || buildRole === "all") && appKey === "admin") {
    void import("@/features/auth/AdminRoute");
    void import("@/pages/AdminPage");
  } else if ((buildRole === "support" || buildRole === "all") && appKey === "support") {
    void import("@/features/auth/SupportRoute");
    void import("@/pages/SupportDashboardPage");
  }
}

export function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const handoff = params.get("handoff") ?? "";

  useEffect(() => {
    let active = true;
    if (!handoff) {
      setError("Missing or invalid sign-in handoff code.");
      return;
    }

    preloadTargetPortalRoutes(getCurrentAppKey());

    void exchangeCrossDomainHandoff(handoff)
      .then((res) => {
        if (!active) return;
        const destPath = res.redirectPath || "/";
        const isPlainGuest =
          !res.roles.some(isStaffRole) &&
          !res.roles.includes("owner") &&
          !res.roles.includes("supervisor");
        const nextPath =
          res.targetApp === "guest" &&
          isPlainGuest &&
          !res.profileComplete &&
          !destPath.startsWith("/account/profile")
            ? `/account/profile?onboarding=1&redirect=${encodeURIComponent(destPath)}`
            : destPath;
        navigate(nextPath, { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Your sign-in link has expired or was already used.",
        );
      });

    return () => {
      active = false;
    };
  }, [handoff, navigate]);

  if (error) {
    const loginHref = buildEntryLoginUrl("guest", "/");
    return (
      <section className="flex min-h-[70vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">Sign-in Verification Failed</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            {loginHref.startsWith("http") ? (
              <a
                href={loginHref}
                className="inline-flex items-center rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#243d64]"
              >
                Sign in again
              </a>
            ) : (
              <Link
                to={loginHref}
                className="inline-flex items-center rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#243d64]"
              >
                Sign in again
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#1b2e4b]" />
        <p className="text-sm font-semibold text-slate-800">Completing secure sign-in...</p>
        <p className="text-xs text-slate-500">Verifying your authorized StayCo session.</p>
      </div>
    </section>
  );
}

export default AuthCallbackPage;
