import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistIntentHandler } from "@/features/wishlist/WishlistIntentHandler";
import { Seo } from "@/components/Seo";
import { useAuth } from "@/features/auth/AuthProvider";
import { isStaffRole } from "@/lib/roles";
import { useLayoutEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

export function AppLayout() {
  const location = useLocation();
  const { user, isLoading, profileComplete, roles } = useAuth();
  const isAdminWorkspace = location.pathname.startsWith("/admin");
  const isHostWorkspace =
    location.pathname.startsWith("/host/") &&
    location.pathname !== "/host/onboarding" &&
    location.pathname !== "/host/pricing";
  const isAccountWorkspace = location.pathname.startsWith("/account");
  const isSupervisorWorkspace = location.pathname.startsWith("/supervisor");
  const isDedicatedWorkspace =
    isAdminWorkspace || isHostWorkspace || isAccountWorkspace || isSupervisorWorkspace;
  const needsProfileCompletion =
    Boolean(user) &&
    !isLoading &&
    !profileComplete &&
    !roles.some(isStaffRole) &&
    location.pathname !== "/account/profile";
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Dedicated workspaces (Admin & Host Partner Portal) provide their own self-contained
  // top navigation, sidebar, and breadcrumbs. They must not inherit the public site's
  // Header or Footer, preventing duplicated navigation bars.
  if (isDedicatedWorkspace) {
    return (
      <div data-app-shell="true" className="h-screen overflow-hidden bg-slate-50 text-[var(--color-charcoal)]">
        <Seo />
        <Outlet />
      </div>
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
          <Outlet />
        )}
      </main>
      <Footer />
    </div>
  );
}
