import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistIntentHandler } from "@/features/wishlist/WishlistIntentHandler";
import { Seo } from "@/components/Seo";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { isStaffRole } from "@/lib/roles";
import { initMobileLifecycle, isNativePlatform, registerNativePushNotifications } from "@/platform";
import { MobileAppShell } from "@/mobile/MobileAppShell";
import { onlineManager } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, profileComplete, roles } = useAuth();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const lastConnectedRef = useRef<boolean | null>(null);

  useEffect(() => {
    const handleConnection = (connected: boolean) => {
      onlineManager.setOnline(connected);
      if (lastConnectedRef.current === null) {
        lastConnectedRef.current = connected;
        if (!connected) {
          toast.warning("You appear to be offline.", { id: "network-status" });
        }
        return;
      }
      if (connected === lastConnectedRef.current) {
        return;
      }
      lastConnectedRef.current = connected;
      if (!connected) {
        toast.warning("Connection lost. Some actions require internet.", {
          id: "network-status",
        });
      } else {
        toast.success("Back online.", { id: "network-status" });
      }
    };

    const onBrowserOffline = () => handleConnection(false);
    const onBrowserOnline = () => handleConnection(true);
    if (typeof window !== "undefined") {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        handleConnection(false);
      }
      window.addEventListener("offline", onBrowserOffline);
      window.addEventListener("online", onBrowserOnline);
    }

    const cleanupLifecycle = initMobileLifecycle({
      navigate: (to) => {
        if (typeof to === "number") navigate(to);
        else navigate(to);
      },
      canGoBack: () => pathnameRef.current !== "/" && window.history.length > 1,
      onNetworkChange: handleConnection,
    });

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("offline", onBrowserOffline);
        window.removeEventListener("online", onBrowserOnline);
      }
      cleanupLifecycle();
    };
  }, [navigate]);

  useEffect(() => {
    if (!user?.uid) return;
    void registerNativePushNotifications(user.uid, firestore, (path) => navigate(path));
  }, [user?.uid, navigate]);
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
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname, location.search]);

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
        <Outlet />
      </div>
    );
  }

  if (isNativePlatform()) {
    return (
      <>
        <Seo />
        <WishlistIntentHandler />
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
          <Outlet />
        )}
      </main>
      <Footer />
    </div>
  );
}
