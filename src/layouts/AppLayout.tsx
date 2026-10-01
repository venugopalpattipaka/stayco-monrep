import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { MobileNavigation } from "@/components/MobileNavigation";
import { WishlistIntentHandler } from "@/features/wishlist/WishlistIntentHandler";
import { Seo } from "@/components/Seo";
import { useLayoutEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

export function AppLayout() {
  const location = useLocation();
  const isAdminWorkspace = location.pathname.startsWith("/admin");

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Admin pages provide their own secure workspace navigation and must not inherit
  // the public site's footer, which can overlap the sticky admin sidebar.
  if (isAdminWorkspace) {
    return (
      <div className="min-h-screen bg-[#f4f1eb] text-[var(--color-charcoal)]">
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
      <main id="main-content" className="pb-28 md:pb-0">
        <Outlet />
      </main>
      <Footer />
      <MobileNavigation />
    </div>
  );
}
