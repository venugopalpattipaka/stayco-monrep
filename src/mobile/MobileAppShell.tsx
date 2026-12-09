import { NotificationCenter } from "@/components/NotificationCenter";
import { useAuth } from "@/features/auth/AuthProvider";
import { ArrowLeft, User } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MobileAccountSheet } from "./MobileAccountSheet";
import { MobileBottomNav } from "./MobileBottomNav";

type MobileAppShellProps = {
  children: ReactNode;
  title?: string;
};

function getPageTitle(pathname: string): string {
  if (pathname.startsWith("/search")) return "Explore Stays";
  if (pathname.startsWith("/properties/")) return "Stay Details";
  if (pathname.startsWith("/checkout/")) return "Confirm & Pay";
  if (pathname.startsWith("/booking/success")) return "Booking Confirmed";
  if (pathname.startsWith("/booking/failed")) return "Payment Status";
  if (pathname.startsWith("/booking/")) return "Your Trip";
  if (pathname.startsWith("/booking-invoice")) return "Tax Invoice";
  if (pathname.startsWith("/account/bookings")) return "My Bookings";
  if (pathname.startsWith("/account/wishlist")) return "Saved Stays";
  if (pathname.startsWith("/account/profile")) return "My Profile";
  if (pathname.startsWith("/account/properties")) return "My Properties";
  if (pathname.startsWith("/host/onboarding")) return "List Your Stay";
  if (pathname.startsWith("/host/pricing") || pathname === "/pricing") return "Host Pricing";
  if (pathname === "/host") return "Host with StayCo";
  if (pathname === "/login") return "Sign In";
  if (pathname === "/signup") return "Create Account";
  if (pathname === "/forgot-password") return "Reset Password";
  if (pathname === "/help") return "Help Center";
  if (pathname === "/contact") return "Contact StayCo";
  if (pathname === "/about") return "About StayCo";
  return "StayCo";
}

function shouldHideBottomBar(pathname: string): boolean {
  return (
    pathname.startsWith("/properties/") ||
    pathname.startsWith("/checkout/") ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/forgot-password" ||
    pathname === "/booking-invoice"
  );
}

export function MobileAppShell({ children, title }: MobileAppShellProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);

  const isHome = pathname === "/";
  const hideBottomBar = shouldHideBottomBar(pathname);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  return (
    <div
      className={`flex min-h-[100dvh] flex-col bg-[var(--color-page)] text-[var(--color-charcoal)] ${
        hideBottomBar ? "pb-[env(safe-area-inset-bottom,0px)]" : "pb-mobile-nav"
      }`}
    >
      {/* Compact native subpage app bar (MobileHomePage renders its own dedicated hero app bar) */}
      {!isHome ? (
        <header className="safe-area-top sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--color-navy)] active:bg-slate-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h1 className="truncate text-base font-bold text-[var(--color-navy)]">
                {title || getPageTitle(pathname)}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {user ? <NotificationCenter /> : null}
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                aria-label="Open account menu"
                className="focus-ring grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-slate-50 text-[var(--color-navy)] active:scale-95"
              >
                <User className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>
      ) : null}

      <main id="main-content" className="flex !min-h-0 flex-1 flex-col">
        {children}
      </main>

      {!hideBottomBar ? (
        <MobileBottomNav
          accountOpen={accountSheetOpen}
          onOpenAccount={() => setAccountSheetOpen(true)}
        />
      ) : null}

      <MobileAccountSheet open={accountSheetOpen} onClose={() => setAccountSheetOpen(false)} />
    </div>
  );
}

export default MobileAppShell;
