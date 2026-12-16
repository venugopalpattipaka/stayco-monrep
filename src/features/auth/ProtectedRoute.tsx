import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  buildEntryLoginUrl,
  getCurrentAppKey,
  isMultiDomainRoutingEnabled,
  type AppKey,
} from "@/lib/domainConfig";
import { isStaffRole } from "@/lib/roles";
import { isSigningOut } from "@/lib/signOutState";
import { isNativePlatform } from "@/platform";
import { useEffect, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

function CrossDomainLoginRedirect({ targetUrl }: { targetUrl: string }) {
  useEffect(() => {
    window.location.replace(targetUrl);
  }, [targetUrl]);
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <LoadingSkeleton className="h-64" />
    </section>
  );
}

export function ProtectedRoute({
  children,
  requiredApp,
}: {
  children: ReactNode;
  requiredApp?: AppKey;
}) {
  const { user, isLoading, isConfigured, profileComplete, roles } = useAuth();
  const location = useLocation();
  if (isLoading)
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <LoadingSkeleton className="h-64" />
      </section>
    );
  if (!isConfigured)
    return (
      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-[28px] border border-[var(--color-border)] bg-white p-8 text-center">
          <h1 className="font-display text-4xl text-[var(--color-navy)]">
            Accounts are not configured
          </h1>
          <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
            This environment does not have Firebase configuration, so StayCo cannot safely create a
            session.
          </p>
        </div>
      </section>
    );
  if (!user) {
    if (isSigningOut()) {
      return (
        <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <LoadingSkeleton className="h-64" />
        </section>
      );
    }
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    const targetApp = requiredApp ?? getCurrentAppKey();
    if (!isNativePlatform() && isMultiDomainRoutingEnabled() && targetApp !== "guest") {
      return <CrossDomainLoginRedirect targetUrl={buildEntryLoginUrl(targetApp, returnTo)} />;
    }
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnTo)}`} replace />;
  }
  if (!profileComplete && !roles.some(isStaffRole) && location.pathname !== "/account/profile")
    return (
      <Navigate
        to={`/account/profile?onboarding=1&redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`}
        replace
      />
    );
  return <>{children}</>;
}
