import { isNativePlatform } from "@/platform";
import { hasStaffPermission, roleLabel } from "@/lib/roles";
import {
  adminNavigation,
  type AdminNavigationItem,
  type AdminSection,
} from "@/lib/adminNavigation";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  formatBreadcrumbSegment,
  getPortalEnvironmentLabel,
  openStorefrontForSession,
} from "@/lib/portalLayoutHelpers";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";
import { NotificationCenter } from "@/components/NotificationCenter";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Headset,
  User,
  X,
} from "lucide-react";

const SECTIONS: AdminSection[] = [
  "Overview",
  "Inventory & Bookings",
  "Finance & Revenue",
  "People & Support",
  "System & Config",
];

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, role, roles, permissions, authorizedApps } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const envLabel = getPortalEnvironmentLabel();

  const openGuestStorefront = () => {
    setAccountMenuOpen(false);
    openStorefrontForSession(authorizedApps, (to) => navigate(to));
  };
  const [open, setOpen] = useState(false);
  const [idleWarning, setIdleWarning] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Inactivity timeout warning
  useEffect(() => {
    let timeout = window.setTimeout(() => setIdleWarning(true), 25 * 60_000);
    const reset = () => {
      setIdleWarning(false);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setIdleWarning(true), 25 * 60_000);
    };
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (!searchContainerRef.current?.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Filter navigation items by staff permission
  const visibleNavigation = useMemo(() => {
    return adminNavigation.filter(
      (item) => !item.permission || hasStaffPermission(roles, item.permission, permissions),
    );
  }, [roles, permissions]);

  // Grouped items by section
  const groupedNavigation = useMemo(() => {
    const map = new Map<AdminSection, AdminNavigationItem[]>();
    for (const section of SECTIONS) {
      map.set(section, []);
    }
    for (const item of visibleNavigation) {
      const list = map.get(item.section);
      if (list) {
        list.push(item);
      }
    }
    return map;
  }, [visibleNavigation]);

  // Search filter matches
  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return [];
    return visibleNavigation.filter(
      (item) =>
        item.label.toLowerCase().includes(query) || item.section.toLowerCase().includes(query),
    );
  }, [searchQuery, visibleNavigation]);

  const breadcrumbs = location.pathname.split("/").filter(Boolean);

  const userInitial = (user?.displayName || user?.email || "A").charAt(0).toUpperCase();

  return (
    <div className="h-app-shell flex flex-col overflow-hidden bg-slate-50 text-slate-900 antialiased">
      {/* Top Navigation Bar */}
      <header className="safe-area-top relative min-h-16 shrink-0 z-50 flex w-full items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-6">
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Mobile menu trigger */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open administration sidebar"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {isNativePlatform() && (
            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#1b2e4b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>App</span>
            </Link>
          )}

          {/* Logo */}
          <Link
            to="/admin"
            className="flex shrink-0 items-center gap-2.5 transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-lg p-1"
          >
            <img
              src="/brand/StayCo-no-tagline.svg"
              alt="StayCo"
              className="block h-8 sm:h-9 w-auto max-w-[120px] shrink-0 object-contain"
            />
            <div className="hidden xl:block whitespace-nowrap border-l border-slate-200 pl-2.5">
              <span className="block text-xs font-bold tracking-tight text-[#1b2e4b]">
                StayCo Control
              </span>
              <span className="block -mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Staff Operations
              </span>
            </div>
          </Link>
        </div>

        {/* Global Admin Search / Quick Jump */}
        <div ref={searchContainerRef} className="relative mx-3 hidden min-w-0 max-w-sm flex-1 md:block xl:max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Global admin search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Search administration sections..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-10 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition hover:bg-slate-100/70 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Search Dropdown */}
          {searchOpen && searchQuery.trim() && (
            <div className="absolute left-0 right-0 top-full z-[70] mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {searchResults.length ? (
                searchResults.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => {
                        navigate(item.to);
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50 hover:text-[#1b2e4b]"
                    >
                      <Icon className="h-4 w-4 text-slate-400" />
                      <span className="flex-1 font-semibold">{item.label}</span>
                      <span className="text-[10px] text-slate-400">{item.section}</span>
                    </button>
                  );
                })
              ) : (
                <div className="p-3 text-center text-xs text-slate-500">
                  No admin section matching &ldquo;{searchQuery}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {/* Storefront Link */}
          <button
            type="button"
            onClick={openGuestStorefront}
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] md:inline-flex"
          >
            <span>Storefront</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {/* Environment Status Badge */}
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold lg:flex ${
              envLabel === "Production"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  envLabel === "Production" ? "bg-emerald-400" : "bg-amber-400"
                }`}
              ></span>
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  envLabel === "Production" ? "bg-emerald-500" : "bg-amber-500"
                }`}
              ></span>
            </span>
            <span>{envLabel}</span>
          </div>

          {/* Notification Center */}
          <NotificationCenter admin />

          {/* User Profile Pill & Dropdown */}
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white p-1.5 pr-2.5 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-[#1b2e4b] to-blue-700 text-xs font-bold text-white shadow-xs">
                {userInitial}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-900">
                  {user?.displayName || "Staff Member"}
                </p>
                <p className="text-[10px] font-medium capitalize text-slate-500">
                  {role ? roleLabel(role) : "Staff"}
                </p>
              </div>
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Account menu"
                className="absolute right-0 top-[calc(100%+0.5rem)] z-[70] w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl transition-all"
              >
                <div className="border-b border-slate-100 px-3 py-2 sm:hidden">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user?.displayName || user?.email}
                  </p>
                  <p className="text-[10px] capitalize text-slate-500">
                    {role ? roleLabel(role) : "Staff"}
                  </p>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={openGuestStorefront}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <ExternalLink className="h-4 w-4 text-slate-400" />
                  <span>Public Storefront</span>
                </button>
                {authorizedApps.includes("support") && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void navigateToApplication("support", "/tickets", (to) => navigate(to));
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Headset className="h-4 w-4 text-slate-400" />
                    <span>Support Desk</span>
                  </button>
                )}
                {authorizedApps.includes("guest") && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void navigateToApplication("guest", "/account/profile", (to) =>
                        navigate(to),
                      );
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <User className="h-4 w-4 text-slate-400" />
                    <span>My Profile</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    navigate("/admin/roles");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <ShieldCheck className="h-4 w-4 text-slate-400" />
                  <span>Roles & Permissions</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    void signOutAcrossApplications((to) => {
                      setAccountMenuOpen(false);
                      navigate(to);
                    })
                  }
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-600 transition hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Inactive Session Warning */}
      {idleWarning && (
        <div
          role="status"
          className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs font-medium text-amber-900"
        >
          Your admin session has been inactive. Move cursor or press a key to keep it active, or
          sign out when finished.
        </div>
      )}

      {/* Main Container with Sidebar + Content */}
      <div className="flex flex-1 overflow-hidden min-h-0 w-full">
        {/* Mobile Backdrop Overlay */}
        {open && (
          <div
            onClick={() => setOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-xs transition-opacity lg:hidden"
          />
        )}

        {/* Sidebar */}
        <aside
          className={`${
            open
              ? "fixed inset-y-0 left-0 z-[70] w-72 transform transition-transform duration-200 ease-in-out"
              : "hidden"
          } flex flex-col border-r border-slate-200 bg-white shadow-xl lg:flex lg:h-full lg:w-64 lg:shrink-0 lg:shadow-none overflow-y-auto overscroll-contain`}
        >
          {/* Mobile drawer header */}
          <div className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#1b2e4b]">
              <span>StayCo Navigation</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Items List */}
          <div className="flex-1 px-3 py-4">
            <nav aria-label="Admin navigation" className="space-y-6">
              {SECTIONS.map((section) => {
                const items = groupedNavigation.get(section);
                if (!items || items.length === 0) return null;
                return (
                  <div key={section} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {section}
                    </p>
                    {items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setOpen(false)}
                          end={item.to === "/admin"}
                          className={({ isActive }) =>
                            `group flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                              isActive
                                ? "bg-[#1b2e4b] font-semibold text-white shadow-xs"
                                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <Icon
                                className={`h-4 w-4 shrink-0 transition ${
                                  isActive
                                    ? "text-white"
                                    : "text-slate-400 group-hover:text-slate-600"
                                }`}
                              />
                              <span className="truncate">{item.label}</span>
                              {item.badge && (
                                <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {item.badge}
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer Info Card */}
          <div className="mt-auto shrink-0 border-t border-slate-100 p-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-[#1b2e4b]" />
                <span>Audited Platform</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                All staff operations and state transitions are cryptographically logged.
              </p>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 h-full min-w-0 overflow-y-auto overscroll-contain">
          {/* Breadcrumbs Header */}
          <div className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 backdrop-blur-md lg:px-8">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500"
            >
              <Link
                to="/admin"
                className="font-medium hover:text-[#1b2e4b] transition focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1b2e4b] rounded"
              >
                Admin
              </Link>
              {breadcrumbs.slice(1).map((crumb, index) => {
                const { label, isTechnicalId } = formatBreadcrumbSegment(crumb);
                return (
                  <div key={`${crumb}-${index}`} className="flex items-center gap-1.5">
                    <ChevronRight className="h-3 w-3 text-slate-300" />
                    <span
                      className={`text-slate-800 font-semibold ${
                        isTechnicalId ? "font-mono text-[11px]" : "capitalize"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Children View */}
          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
