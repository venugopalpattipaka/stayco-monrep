import { NotificationCenter } from "@/components/NotificationCenter";
import { navItems } from "@/data/siteContent";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { isStaffRole } from "@/lib/roles";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  BookmarkCheck,
  Building2,
  Calendar,
  CalendarCheck2,
  FileCheck2,
  Headset,
  Heart,
  Home,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react";

const SUPERVISOR_MENU_ITEMS = [
  {
    label: "Dashboard",
    to: "/host/dashboard",
    app: "host" as const,
    icon: LayoutDashboard,
  },
  {
    label: "My Properties",
    to: "/host/properties",
    app: "host" as const,
    icon: Building2,
  },
  {
    label: "Bookings",
    to: "/host/bookings",
    app: "host" as const,
    icon: CalendarCheck2,
  },
  {
    label: "Calendar",
    to: "/host/calendar",
    app: "host" as const,
    icon: Calendar,
  },
  {
    label: "Approval Requests",
    to: "/host/approvals",
    app: "host" as const,
    icon: FileCheck2,
  },
  {
    label: "My Profile",
    to: "/account/profile",
    app: "guest" as const,
    icon: User,
  },
  {
    label: "Wishlist",
    to: "/account/wishlist",
    app: "guest" as const,
    icon: Heart,
  },
  {
    label: "Personal Bookings",
    to: "/account/bookings",
    app: "guest" as const,
    icon: BookmarkCheck,
  },
];

export function Header() {
  const { user, roles, permissions, authorizedApps, isLoading } = useAuth();
  const hasHostWorkspace = useHostWorkspace();
  const isHost = roles.includes("owner") && !roles.some(isStaffRole);
  const isSupervisor = roles.includes("supervisor") && !isHost && !roles.some(isStaffRole);
  const hasAdminAccess = roles.some(isStaffRole) && permissions.length > 0;
  const hasSupportAccess = (authorizedApps ?? []).includes("support");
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
    <header
      ref={headerRef}
      className="safe-area-top sticky top-0 z-50 border-b border-black/5 bg-white/95 backdrop-blur"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <NavLink
          to="/"
          className="focus-ring flex items-center gap-3 rounded-full text-[var(--color-navy)]"
        >
          <img
            src="/brand/StayCo-no-tagline.svg"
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
            <button
              type="button"
              onClick={() =>
                void navigateToApplication(
                  (authorizedApps ?? []).includes("admin") ? "admin" : "support",
                  (authorizedApps ?? []).includes("admin") ? "/admin" : "/admin/support",
                  (to) => navigate(to),
                )
              }
              className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-[var(--color-surface)]"
            >
              {(authorizedApps ?? []).includes("admin") ? "Admin" : "Support"}
            </button>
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
                        { label: "Home", to: "/", app: "guest" as const, icon: Home },
                        { label: "Host Dashboard", to: "/host/dashboard", app: "host" as const, icon: LayoutDashboard },
                        { label: "My Properties", to: "/host/properties", app: "host" as const, icon: Building2 },
                        { label: "Bookings", to: "/host/bookings", app: "host" as const, icon: CalendarCheck2 },
                        { label: "Staff & Access", to: "/host/staff", app: "host" as const, icon: User },
                        { label: "Staff Approvals", to: "/host/approvals", app: "host" as const, icon: FileCheck2 },
                        { label: "Calendar", to: "/host/calendar", app: "host" as const, icon: Calendar },
                        { label: "Earnings", to: "/host/earnings", app: "host" as const },
                        { label: "Reports", to: "/host/reports", app: "host" as const },
                        { label: "Coupons", to: "/host/coupons", app: "host" as const },
                        { label: "Subscription", to: "/host/subscription", app: "host" as const },
                        { label: "Profile", to: "/account/profile", app: "guest" as const, icon: User },
                        { label: "Wishlist", to: "/account/wishlist", app: "guest" as const, icon: Heart },
                      ]
                    : isSupervisor
                      ? SUPERVISOR_MENU_ITEMS
                      : hasHostWorkspace
                        ? [
                            { label: "Home", to: "/", app: "guest" as const, icon: Home },
                            {
                              label: "My Properties",
                              to: "/account/properties",
                              app: "guest" as const,
                              icon: Building2,
                            },
                            { label: "Profile", to: "/account/profile", app: "guest" as const, icon: User },
                            { label: "Wishlist", to: "/account/wishlist", app: "guest" as const, icon: Heart },
                            { label: "Bookings", to: "/account/bookings", app: "guest" as const, icon: BookmarkCheck },
                          ]
                        : [
                            { label: "Home", to: "/", app: "guest" as const, icon: Home },
                            { label: "Profile", to: "/account/profile", app: "guest" as const, icon: User },
                            { label: "Wishlist", to: "/account/wishlist", app: "guest" as const, icon: Heart },
                            { label: "Bookings", to: "/account/bookings", app: "guest" as const, icon: BookmarkCheck },
                          ]
                  ).map((item) => {
                    const Icon = "icon" in item ? item.icon : undefined;
                    return (
                      <button
                        key={`${item.app}:${item.to}:${item.label}`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void navigateToApplication(item.app, item.to, (to) => navigate(to));
                        }}
                        className="focus-ring flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                      >
                        {Icon ? (
                          <Icon
                            aria-hidden="true"
                            className={`h-4 w-4 shrink-0 ${
                              item.to === "/account/wishlist" ? "text-rose-500" : "text-slate-400"
                            }`}
                          />
                        ) : null}
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  {(hasAdminAccess && (authorizedApps ?? []).includes("admin")) || hasSupportAccess ? (
                    <>
                      <div className="my-1 border-t border-[var(--color-border)]" />
                      <p className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Workspaces
                      </p>
                      {hasAdminAccess && (authorizedApps ?? []).includes("admin") ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void navigateToApplication("admin", "/admin", (to) => navigate(to));
                          }}
                          className="focus-ring flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" />
                          <span>Staff Admin Console</span>
                        </button>
                      ) : null}
                      {hasSupportAccess ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void navigateToApplication("support", "/admin/support", (to) =>
                              navigate(to),
                            );
                          }}
                          className="focus-ring flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                        >
                          <Headset aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                          <span>Support Desk</span>
                        </button>
                      ) : null}
                    </>
                  ) : null}
                  <div className="my-1 border-t border-[var(--color-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      void signOutAcrossApplications((to) => {
                        setAccountMenuOpen(false);
                        navigate(to);
                      })
                    }
                    className="focus-ring flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>Sign out</span>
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
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-6 w-6 fill-none stroke-current stroke-2"
            >
              {mobileMenuOpen ? (
                <path d="m6 6 12 12M18 6 6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div
          id="mobile-menu"
          className="absolute top-[calc(100%+0.5rem)] right-4 left-auto w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-xl lg:hidden"
        >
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
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void navigateToApplication(
                    (authorizedApps ?? []).includes("admin") ? "admin" : "support",
                    (authorizedApps ?? []).includes("admin") ? "/admin" : "/admin/support",
                    (to) => navigate(to),
                  );
                }}
                className="focus-ring rounded-xl px-4 py-3 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
              >
                {(authorizedApps ?? []).includes("admin") ? "Admin" : "Support"}
              </button>
            ) : null}
            {!isLoading && user ? (
              <>
                <div className="my-1 border-t border-[var(--color-border)]" />
                {isSupervisor ? (
                  SUPERVISOR_MENU_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={`${item.app}:${item.to}:${item.label}`}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void navigateToApplication(item.app, item.to, (dest) => navigate(dest));
                        }}
                        className="focus-ring flex w-full items-center gap-2.5 rounded-xl px-4 py-3 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                      >
                        <Icon
                          aria-hidden="true"
                          className={`h-4 w-4 shrink-0 ${
                            item.to === "/account/wishlist" ? "text-rose-500" : "text-slate-400"
                          }`}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })
                ) : showHostWorkspace ? (
                  [
                    ["Dashboard", "/host/dashboard"],
                    ["My Properties", "/host/properties"],
                    ["Bookings", "/host/bookings"],
                    ["Staff & Access", "/host/staff"],
                    ["Staff Approvals", "/host/approvals"],
                    ["Calendar", "/host/calendar"],
                    ["Earnings", "/host/earnings"],
                    ["Reports", "/host/reports"],
                    ["Coupons", "/host/coupons"],
                    ["Subscription", "/host/subscription"],
                    ["Profile", "/account/profile"],
                    ["Wishlist", "/account/wishlist"],
                  ].map(([label, to]) => (
                    <button
                      key={to}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void navigateToApplication(
                          to.startsWith("/host/") ? "host" : "guest",
                          to,
                          (dest) => navigate(dest),
                        );
                      }}
                      className="focus-ring rounded-xl px-4 py-3 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                    >
                      {label}
                    </button>
                  ))
                ) : (
                  <>
                    <NavLink
                      to="/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                    >
                      Home
                    </NavLink>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void navigateToApplication("host", "/host/dashboard", (to) =>
                            navigate(to),
                          );
                        }}
                        className="focus-ring rounded-xl px-4 py-3 text-left text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                      >
                        Host Dashboard
                      </button>
                    ) : null}
                    {[
                      ["Profile", "/account/profile"],
                      ["Wishlist", "/account/wishlist"],
                      ["Bookings", "/account/bookings"],
                    ].map(([label, to]) => (
                      <NavLink
                        key={to}
                        to={to}
                        onClick={() => setMobileMenuOpen(false)}
                        className="focus-ring rounded-xl px-4 py-3 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                      >
                        {label}
                      </NavLink>
                    ))}
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void signOutAcrossApplications((to) => {
                      setMobileMenuOpen(false);
                      navigate(to);
                    })
                  }
                  className="focus-ring rounded-xl px-4 py-3 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                  Sign out
                </button>
              </>
            ) : !isLoading ? (
              <NavLink
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="focus-ring mt-1 rounded-xl border border-[var(--color-border-strong)] px-4 py-3 text-sm font-semibold text-[var(--color-navy)]"
              >
                Sign in
              </NavLink>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
