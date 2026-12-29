import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistIntentHandler } from "@/features/wishlist/WishlistIntentHandler";
import { Seo } from "@/components/Seo";
import { useAuth } from "@/features/auth/AuthProvider";
import { isStaffRole } from "@/lib/roles";
import { isNativePlatform } from "@/platform";
import { useMobileAppIntegration } from "@/platform/useMobileAppIntegration";
import { prefetchRoute } from "@/router";
import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

const MobileAppShell = lazy(() =>
  import("@/mobile/MobileAppShell").then((m) => ({ default: m.MobileAppShell })),
);

export function AppLayout() {
  const location = useLocation();
  const { user, isLoading, profileComplete, roles } = useAuth();
  useMobileAppIntegration();
  const isAdminWorkspace = location.pathname.startsWith("/admin");
  const isHostWorkspace =
    location.pathname.startsWith("/host/") &&
    location.pathname !== "/host/onboarding" &&
    location.pathname !== "/host/pricing";
  const isAccountWorkspace = location.pathname.startsWith("/account");
  const isSupervisorWorkspace = location.pathname.startsWith("/supervisor");
  const isDedicatedWorkspace =
    isAdminWorkspace || isHostWorkspace || isAccountWorkspace || isSupervisorWorkspace;
  const requiresCompletedProfile =
    /^\/(checkout|booking|booking-result|booking-invoice|tickets)(\/|$)/.test(location.pathname);
  const needsProfileCompletion =
    Boolean(user) &&
    !isLoading &&
    !profileComplete &&
    !roles.some(isStaffRole) &&
    requiresCompletedProfile &&
    location.pathname !== "/account/profile";
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    const handleIntent = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const pathname = href.split(/[?#]/, 1)[0];
      if (pathname) prefetchRoute(pathname);
    };
    document.addEventListener("pointerover", handleIntent, { passive: true });
    document.addEventListener("focusin", handleIntent, { passive: true });
    return () => {
      document.removeEventListener("pointerover", handleIntent);
      document.removeEventListener("focusin", handleIntent);
    };
  }, []);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);

  // Dedicated workspaces (Admin & Host Partner Portal) provide their own self-contained
  // top navigation, sidebar, and breadcrumbs. They must not inherit the public site's
  // Header or Footer, preventing duplicated navigation bars.
  if (isDedicatedWorkspace) {
    const mobileAccountPage = isNativePlatform() && isAccountWorkspace;
    return (
      <div
        data-app-shell={mobileAccountPage ? undefined : "true"}
        className={
          mobileAccountPage
            ? "min-h-[100dvh] bg-[var(--color-page)] text-[var(--color-charcoal)]"
            : "h-app-shell overflow-hidden bg-slate-50 text-[var(--color-charcoal)]"
        }
      >
        <Seo />
        <Suspense fallback={<div className="min-h-[40vh]" />}>
          <Outlet />
        </Suspense>
      </div>
    );
  }

  if (isNativePlatform()) {
    return (
      <>
        <Seo />
        <WishlistIntentHandler />
        <Suspense fallback={<div className="min-h-screen bg-[var(--color-page)]" />}>
          <MobileAppShell>
            {needsProfileCompletion ? (
              <Navigate
                to={`/account/profile?onboarding=1&redirect=${encodeURIComponent(returnTo)}`}
                replace
              />
            ) : (
              <Outlet />
            )}
          </MobileAppShell>
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-page)] text-[var(--color-charcoal)]">
      <Header />
      <Seo />
      <WishlistIntentHandler />
      <main id="main-content">
        {needsProfileCompletion ? (
          <Navigate
            to={`/account/profile?onboarding=1&redirect=${encodeURIComponent(returnTo)}`}
            replace
          />
        ) : (
          <Suspense fallback={<div className="min-h-[40vh]" />}>
            <Outlet />
          </Suspense>
        )}
      </main>
      <Footer />
    </div>
  );
}
