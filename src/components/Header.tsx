import { NotificationCenter } from "@/components/NotificationCenter";
import { navItems } from "@/data/siteContent";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { isStaffRole } from "@/lib/roles";
import { signOutUser } from "@/services/authService";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

export function Header() {
  const { user, roles, permissions, isLoading } = useAuth();
  const hasHostWorkspace = useHostWorkspace();
  const isHost = roles.includes("owner") && !roles.some(isStaffRole);
  const hasAdminAccess = roles.some(isStaffRole) && permissions.length > 0;
  const showHostWorkspace = hasHostWorkspace && !hasAdminAccess;
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const closeMenu = (event: MouseEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);
  return (
    <header ref={headerRef} className="safe-area-top sticky top-0 z-40 border-b border-black/5 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <NavLink
          to="/"
          className="focus-ring flex items-center gap-3 rounded-full text-[var(--color-navy)]"
        >
          <img
            src="/brand/StayCo-transparent.png"
            alt="StayCo"
            className="block h-11 w-auto max-w-[190px] shrink-0 object-contain"
          />
        </NavLink>

        <nav aria-label="Primary" className="hidden items-center gap-2 lg:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `focus-ring rounded-full px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-[var(--color-navy)] !text-white"
                    : "text-[var(--color-muted-text)] hover:text-[var(--color-navy)]"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          {hasAdminAccess ? (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `focus-ring rounded-full px-4 py-2 text-sm font-semibold transition ${
                  isActive
                    ? "bg-[var(--color-navy)] !text-white"
                    : "border border-[var(--color-border-strong)] text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                }`
              }
            >
              Admin
            </NavLink>
          ) : null}
          {user ? <NotificationCenter /> : null}
          {!isLoading && user ? (
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((visible) => !visible)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="focus-ring inline-flex max-w-44 items-center gap-2 rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-white"
              >
                <span className="truncate">
                  {user.displayName?.trim() || user.email?.split("@")[0] || "Account"}
                </span>
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 fill-none stroke-current stroke-2"
                >
                  <path d="m5 7 5 5 5-5" />
                </svg>
              </button>
              {accountMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-52 rounded-2xl border border-[var(--color-border)] bg-white p-2 shadow-xl"
                >
                  {(isHost
                    ? [
                        ["Home", "/"],
                        ["Dashboard", "/host/dashboard"],
                        ["My Properties", "/host/properties"],
                        ["Bookings", "/host/bookings"],
                        ["Staff & Access", "/host/staff"],
                        ["Staff Approvals", "/host/approvals"],
                        ["Supervisor Operations", "/host/dashboard"],
                        ["Calendar", "/host/calendar"],
                        ["Earnings", "/host/earnings"],
                        ["Reports", "/host/reports"],
                        ["Coupons", "/host/coupons"],
                        ["Subscription", "/host/subscription"],
                        ["Profile", "/account/profile"],
                        ["Wishlist", "/account/wishlist"],
                      ]
                    : hasHostWorkspace
                      ? [
                          ["Home", "/"],
                          ["Supervisor Operations", "/host/dashboard"],
                          ["My Properties", "/account/properties"],
                          ["Profile", "/account/profile"],
                          ["Wishlist", "/account/wishlist"],
                          ["Bookings", "/account/bookings"],
                        ]
                      : [
                          ["Home", "/"],
                          ["Supervisor Operations", "/host/dashboard"],
                          ["Profile", "/account/profile"],
                          ["Wishlist", "/account/wishlist"],
                          ["Bookings", "/account/bookings"],
                        ]
                  ).map(([label, to]) => (
                    <Link
                      key={to}
                      to={to}
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="focus-ring block rounded-xl px-3 py-2 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                    >
                      {label}
                    </Link>
                  ))}
                  <div className="my-1 border-t border-[var(--color-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      void signOutUser().then(() => {
                        setAccountMenuOpen(false);
                        navigate("/");
                      })
                    }
                    className="focus-ring block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : !isLoading ? (
            <NavLink
              to="/login"
              className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-white"
            >
              Sign in
            </NavLink>
          ) : null}
        </nav>

        <div className="flex items-center gap-2 lg:hidden">
          {user ? <NotificationCenter /> : null}
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="focus-ring grid size-11 place-items-center rounded-full border border-[var(--color-border-strong)] text-[var(--color-navy)]"
          >
            <span className="sr-only">Menu</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-current stroke-2">
              {mobileMenuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div id="mobile-menu" className="absolute top-[calc(100%+0.5rem)] right-4 left-auto w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-xl lg:hidden">
          <nav aria-label="Mobile primary" className="grid gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `focus-ring rounded-xl px-4 py-3 text-sm font-semibold ${isActive ? "bg-[var(--color-navy)] !text-white" : "text-[var(--color-navy)] hover:bg-[var(--color-surface)]"}`
                }
              >
                {item.label}
              </NavLink>
            ))}
            {hasAdminAccess ? (
              <NavLink to="/admin" onClick={() => setMobileMenuOpen(false)} className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]">
                Admin
              </NavLink>
            ) : null}
            {!isLoading && user ? (
              <>
                <div className="my-1 border-t border-[var(--color-border)]" />
                {showHostWorkspace ? (
                  [
                    ["Dashboard", "/host/dashboard"],
                    ["My Properties", "/host/properties"],
                    ["Bookings", "/host/bookings"],
                    ["Staff & Access", "/host/staff"],
                    ["Staff Approvals", "/host/approvals"],
                    ["Supervisor Operations", "/host/dashboard"],
                    ["Calendar", "/host/calendar"],
                    ["Earnings", "/host/earnings"],
                    ["Reports", "/host/reports"],
                    ["Coupons", "/host/coupons"],
                    ["Subscription", "/host/subscription"],
                    ["Profile", "/account/profile"],
                    ["Wishlist", "/account/wishlist"],
                  ].map(([label, to]) => (
                    <NavLink
                      key={to}
                      to={to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `focus-ring rounded-xl px-4 py-3 text-sm font-semibold ${isActive ? "bg-[var(--color-navy)] !text-white" : "text-[var(--color-navy)] hover:bg-[var(--color-surface)]"}`
                      }
                    >
                      {label}
                    </NavLink>
                  ))
                ) : (
                  <>
                    <NavLink to={isHost ? "/host/dashboard" : "/account/profile"} onClick={() => setMobileMenuOpen(false)} className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]">
                      {user.displayName?.trim() || (typeof window !== "undefined" && sessionStorage.getItem("stayco_staff_name")) || (isHost ? "Host Partner" : "My Account")}
                    </NavLink>
                    <NavLink to="/host/dashboard" onClick={() => setMobileMenuOpen(false)} className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
                      Supervisor Operations
                    </NavLink>
                  </>
                )}
                <NavLink to="/" onClick={() => setMobileMenuOpen(false)} className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]">
                  Home
                </NavLink>
                <button
                  type="button"
                  onClick={() => void signOutUser().then(() => { setMobileMenuOpen(false); navigate("/"); })}
                  className="focus-ring rounded-xl px-4 py-3 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                  Sign out
                </button>
              </>
            ) : !isLoading ? (
              <NavLink to="/login" onClick={() => setMobileMenuOpen(false)} className="focus-ring mt-1 rounded-xl border border-[var(--color-border-strong)] px-4 py-3 text-sm font-semibold text-[var(--color-navy)]">
                Sign in
              </NavLink>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
