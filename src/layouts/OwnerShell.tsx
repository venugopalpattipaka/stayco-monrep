import { useAuth } from "@/features/auth/AuthProvider";
import { getConfiguredAppOrigins, getCurrentAppKey, isMultiDomainRoutingEnabled, isPinnedAppBuild, type AppKey } from "@/lib/domainConfig";
import { isStaffRole } from "@/lib/roles";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";
import { NotificationCenter } from "@/components/NotificationCenter";
import { getSupervisorAssignedProperties } from "@/services/propertyStaffService";
import { isNativePlatform, openExternalUrl } from "@/platform";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  BarChart3,
  BookmarkCheck,
  Building2,
  Calendar,
  CalendarCheck2,
  ChevronRight,
  Coins,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Ticket,
  User,
  Users,
  X,
  Sparkles,
} from "lucide-react";

export type OwnerNavItem = {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  section: string;
  badge?: string;
};

export const hostNavigation: OwnerNavItem[] = [
  { label: "Dashboard", to: "/host/dashboard", icon: LayoutDashboard, section: "Host Management" },
  { label: "My Properties", to: "/host/properties", icon: Building2, section: "Host Management" },
  { label: "Bookings", to: "/host/bookings", icon: CalendarCheck2, section: "Host Management" },
  { label: "Calendar", to: "/host/calendar", icon: Calendar, section: "Host Management" },
  { label: "Earnings", to: "/host/earnings", icon: Coins, section: "Host Management" },
  { label: "Reports", to: "/host/reports", icon: BarChart3, section: "Host Management" },
  { label: "Coupons", to: "/host/coupons", icon: Ticket, section: "Host Management" },
  {
    label: "Subscription",
    to: "/host/subscription",
    icon: CreditCard,
    section: "Host Management",
  },
  { label: "Staff & Access", to: "/host/staff", icon: Users, section: "Host Management" },
  {
    label: "Approval Requests",
    to: "/host/approvals",
    icon: FileCheck2,
    section: "Host Management",
  },
  { label: "My Profile", to: "/account/profile", icon: User, section: "Account & Guest" },
  { label: "Wishlist", to: "/account/wishlist", icon: Heart, section: "Account & Guest" },
  {
    label: "Personal Bookings",
    to: "/account/bookings",
    icon: BookmarkCheck,
    section: "Account & Guest",
  },
];

export const supervisorNavigation: OwnerNavItem[] = [
  {
    label: "Dashboard",
    to: "/host/dashboard",
    icon: LayoutDashboard,
    section: "Supervisor Operations",
  },
  {
    label: "My Properties",
    to: "/host/properties",
    icon: Building2,
    section: "Supervisor Operations",
  },
  {
    label: "Bookings",
    to: "/host/bookings",
    icon: CalendarCheck2,
    section: "Supervisor Operations",
  },
  { label: "Calendar", to: "/host/calendar", icon: Calendar, section: "Supervisor Operations" },
  {
    label: "Approval Requests",
    to: "/host/approvals",
    icon: FileCheck2,
    section: "Supervisor Operations",
  },
  { label: "My Profile", to: "/account/profile", icon: User, section: "Account & Guest" },
  { label: "Wishlist", to: "/account/wishlist", icon: Heart, section: "Account & Guest" },
  {
    label: "Personal Bookings",
    to: "/account/bookings",
    icon: BookmarkCheck,
    section: "Account & Guest",
  },
];

export const guestNavigation: OwnerNavItem[] = [
  { label: "My Profile", to: "/account/profile", icon: User, section: "My Account" },
  { label: "Wishlist", to: "/account/wishlist", icon: Heart, section: "My Account" },
  {
    label: "Personal Bookings",
    to: "/account/bookings",
    icon: BookmarkCheck,
    section: "My Account",
  },
  {
    label: "Become a Host",
    to: "/host/onboarding",
    icon: Building2,
    section: "Host on StayCo",
    badge: "60-Day Trial",
  },
  {
    label: "Pricing & Plans",
    to: "/pricing",
    icon: CreditCard,
    section: "Host on StayCo",
  },
  { label: "Host Program Info", to: "/host", icon: Sparkles, section: "Host on StayCo" },
];

export const ownerNavigation = hostNavigation;

export function OwnerShell({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const { user, roles } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const isStaff = roles.some(isStaffRole);
  const currentApp = getCurrentAppKey();
  const pinnedNativeApp = isPinnedAppBuild();
  const isSupervisorWorkspace = location.pathname.startsWith("/supervisor");

  const targetAppForPath = (targetPath: string): AppKey => {
    if (targetPath.startsWith("/admin")) return "admin";
    if (
      (targetPath.startsWith("/host/") &&
        !targetPath.startsWith("/host/onboarding") &&
        !targetPath.startsWith("/host/pricing")) ||
      targetPath.startsWith("/supervisor/")
    ) {
      return "host";
    }
    return "guest";
  };

  const openGuestOrAdminPath = (targetApp: AppKey, targetPath: string) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    setSearchOpen(false);
    if (isNativePlatform() && pinnedNativeApp && targetApp !== currentApp) {
      void openExternalUrl(`${getConfiguredAppOrigins()[targetApp]}${targetPath}`);
      return;
    }
    void navigateToApplication(targetApp, targetPath, (to) => navigate(to));
  };

  const openPortalPath = (targetPath: string) => {
    const targetApp = targetAppForPath(targetPath);
    if (
      targetApp !== currentApp &&
      (isNativePlatform() ? Boolean(pinnedNativeApp) : isMultiDomainRoutingEnabled())
    ) {
      openGuestOrAdminPath(targetApp, targetPath);
      return;
    }
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    setSearchOpen(false);
    navigate(targetPath);
  };
  const [hasSupervisorAssignment, setHasSupervisorAssignment] = useState(false);
  const [supervisorName, setSupervisorName] = useState("");

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!user || roles.includes("owner")) {
      setHasSupervisorAssignment(false);
      setSupervisorName("");
      return;
    }
    const uid = user.uid;
    const cachedSup =
      typeof window !== "undefined" &&
      sessionStorage.getItem(`stayco_has_supervisor_${uid}`) === "true";
    const cachedName =
      (typeof window !== "undefined" && sessionStorage.getItem(`stayco_staff_name_${uid}`)) || "";
    setHasSupervisorAssignment(Boolean(cachedSup));
    setSupervisorName(cachedName);

    let active = true;
    getSupervisorAssignedProperties()
      .then((res) => {
        if (!active) return;
        if (res.properties && res.properties.length > 0) {
          setHasSupervisorAssignment(true);
          sessionStorage.setItem(`stayco_has_supervisor_${uid}`, "true");
        }
        if (res.assignments && res.assignments.length > 0) {
          const found = res.assignments.find((a: any) => a.staffName)?.staffName;
          if (found) {
            setSupervisorName(found);
            sessionStorage.setItem(`stayco_staff_name_${uid}`, found);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, roles]);

  const isSupervisor =
    roles.includes("supervisor") || hasSupervisorAssignment || isSupervisorWorkspace;
  const isHost = roles.includes("owner");

  const currentSections = useMemo(() => {
    if (isHost) {
      return ["Host Management", "Account & Guest"];
    }
    if (isSupervisor) {
      return ["Supervisor Operations", "Account & Guest"];
    }
    return ["My Account", "Host on StayCo"];
  }, [isHost, isSupervisor]);

  const allNavigation = useMemo(() => {
    let list: OwnerNavItem[];
    if (isHost) {
      list = [...hostNavigation];
    } else if (isSupervisor) {
      list = [...supervisorNavigation];
    } else {
      list = [...guestNavigation];
    }
    if (isStaff) {
      list.push({
        label: "Staff Admin Console",
        to: "/admin",
        icon: ShieldCheck,
        section: isHost || isSupervisor ? "Account & Guest" : "Host on StayCo",
      });
    }
    return list;
  }, [isHost, isSupervisor, isStaff]);

  const groupedNavigation = useMemo(() => {
    const map = new Map<string, OwnerNavItem[]>();
    for (const s of currentSections) {
      map.set(s, []);
    }
    for (const item of allNavigation) {
      const list = map.get(item.section);
      if (list) {
        list.push(item);
      }
    }
    return map;
  }, [currentSections, allNavigation]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return [];
    return allNavigation.filter(
      (item) =>
        item.label.toLowerCase().includes(query) || item.section.toLowerCase().includes(query),
    );
  }, [searchQuery, allNavigation]);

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

  const userDisplayName =
    (!isHost && isSupervisor && supervisorName) ||
    user?.displayName?.trim() ||
    (!isHost && supervisorName) ||
    (isHost ? "Host Partner" : isSupervisor ? "Property Supervisor" : "Guest Profile");
  const userInitial = userDisplayName.charAt(0).toUpperCase();

  return (
    <div className="h-app-shell flex flex-col overflow-hidden bg-slate-50 text-slate-900 antialiased">
      {/* Top Navigation Bar */}
      <header className="safe-area-top relative min-h-16 shrink-0 z-50 flex w-full items-center justify-between gap-1.5 border-b border-slate-200 bg-white/95 px-2.5 backdrop-blur-md sm:gap-2 sm:px-4 lg:px-6">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {isNativePlatform() && (!pinnedNativeApp || currentApp !== "host") ? (
            <Link
              to="/"
              aria-label="Back to StayCo Home"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 sm:h-10 sm:w-10 lg:hidden"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
          ) : null}
          {/* Mobile menu trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open host navigation menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] sm:h-10 sm:w-10 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Logo */}
          <button
            type="button"
            onClick={() => openPortalPath(isHost || isSupervisor ? "/host/dashboard" : "/account/profile")}
            className="flex shrink-0 items-center gap-2 text-left transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-lg p-0.5 sm:gap-2.5 sm:p-1 cursor-pointer"
          >
            <img
              src="/brand/StayCo-no-tagline.svg"
              alt="StayCo"
              className="block h-7 w-auto max-w-[92px] shrink-0 object-contain sm:h-9 sm:max-w-[130px]"
            />
            <div className="hidden whitespace-nowrap border-l border-slate-200 pl-2.5 lg:block">
              <span className="block text-xs font-bold tracking-tight text-[#1b2e4b]">
                {isHost ? "StayCo Host" : isSupervisor ? "StayCo Operations" : "StayCo Account"}
              </span>
              <span className="block -mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                {isHost ? "Partner Portal" : isSupervisor ? "Operations Portal" : "Guest Portal"}
              </span>
            </div>
          </button>
        </div>

        {/* Global Host Search / Quick Jump */}
        <div ref={searchContainerRef} className="relative mx-2 hidden min-w-[160px] max-w-sm flex-1 md:block lg:mx-4 lg:max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search portal sections"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder={
                isHost
                  ? "Search host portal sections..."
                  : isSupervisor
                    ? "Search supervisor operations..."
                    : "Search account sections..."
              }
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
                        openPortalPath(item.to);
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
                  No section matching &ldquo;{searchQuery}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Add property / Become a Host CTA */}
          {isHost ? (
            <button
              type="button"
              onClick={() => openPortalPath("/host/properties/new")}
              className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] sm:px-3.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Add property</span>
              <span className="sm:hidden">Add</span>
            </button>
          ) : !isSupervisor ? (
            <button
              type="button"
              onClick={() => openPortalPath("/host/onboarding")}
              className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] sm:px-3.5 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Become a Host</span>
              <span className="sm:hidden">Host</span>
            </button>
          ) : null}

          {/* Storefront Link */}
          <button
            type="button"
            onClick={() => openGuestOrAdminPath("guest", "/")}
            className="hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] xl:inline-flex"
            title="View public guest storefront"
          >
            <span>Storefront</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {/* Environment / Verified Host / Supervisor Badge */}
          <div
            className={`hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold xl:flex ${
              isHost
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : isSupervisor
                  ? "border-blue-200 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  isHost ? "bg-emerald-400" : isSupervisor ? "bg-blue-400" : "bg-slate-400"
                }`}
              ></span>
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isHost ? "bg-emerald-500" : isSupervisor ? "bg-blue-500" : "bg-slate-500"
                }`}
              ></span>
            </span>
            <span>
              {isHost ? "Verified Host" : isSupervisor ? "Property Supervisor" : "Guest Account"}
            </span>
          </div>

          {/* Notification Center */}
          <NotificationCenter />

          {/* User Account Menu */}
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white p-1 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] lg:p-1.5 lg:pr-2.5"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-600 to-[#1b2e4b] text-xs font-bold text-white shadow-xs">
                {userInitial}
              </div>
              <div className="hidden text-left lg:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-900">
                  {userDisplayName}
                </p>
                <p
                  className={`text-[10px] font-medium ${
                    isHost ? "text-amber-700" : isSupervisor ? "text-blue-700" : "text-slate-500"
                  }`}
                >
                  {isHost
                    ? "Verified Host"
                    : isSupervisor
                      ? "Property Supervisor"
                      : "Guest Profile"}
                </p>
              </div>
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Host account menu"
                className="absolute right-0 top-[calc(100%+0.5rem)] z-[70] w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl transition-all"
              >
                <div className="border-b border-slate-100 px-3 py-2 sm:hidden">
                  <p className="truncate text-xs font-semibold text-slate-900">{userDisplayName}</p>
                  <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wider">
                    Verified Host
                  </p>
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openGuestOrAdminPath("guest", "/")}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ExternalLink className="h-4 w-4 text-slate-400" />
                    <span>Public Storefront</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openGuestOrAdminPath("guest", "/account/profile")}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <User className="h-4 w-4 text-slate-400" />
                    <span>My Profile</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openGuestOrAdminPath("guest", "/account/wishlist")}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Heart className="h-4 w-4 text-rose-500" />
                    <span>Wishlist</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openGuestOrAdminPath("guest", "/account/bookings")}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <BookmarkCheck className="h-4 w-4 text-slate-400" />
                    <span>Personal Bookings</span>
                  </button>
                  {isSupervisor && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openPortalPath("/host/dashboard")}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-blue-700 transition hover:bg-blue-50 cursor-pointer"
                    >
                      <LayoutDashboard className="h-4 w-4 text-blue-600" />
                      <span>Supervisor Dashboard</span>
                    </button>
                  )}
                  {isStaff && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openGuestOrAdminPath("admin", "/admin")}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-blue-700 transition hover:bg-blue-50"
                    >
                      <ShieldCheck className="h-4 w-4 text-blue-600" />
                      <span>Staff Admin Console</span>
                    </button>
                  )}
                </div>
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

      {/* Main Container with Sidebar + Content */}
      <div className="flex flex-1 overflow-hidden min-h-0 w-full">
        {/* Mobile Backdrop Overlay */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-xs transition-opacity lg:hidden"
          />
        )}

        {/* Host Sidebar */}
        <aside
          className={`${
            mobileMenuOpen
              ? "fixed inset-y-0 left-0 z-[70] w-72 transform transition-transform duration-200 ease-in-out"
              : "hidden"
          } flex flex-col border-r border-slate-200 bg-white shadow-xl lg:flex lg:h-full lg:w-64 lg:shrink-0 lg:shadow-none overflow-y-auto overscroll-contain`}
        >
          {/* Mobile drawer header */}
          <div className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#1b2e4b]">
              <span>
                {isHost
                  ? "Host Navigation"
                  : isSupervisor
                    ? "Supervisor Operations"
                    : "Account Navigation"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Items List */}
          <div className="flex-1 px-3 py-4">
            <nav
              aria-label={
                isHost
                  ? "Host navigation"
                  : isSupervisor
                    ? "Supervisor operations"
                    : "Account navigation"
              }
              className="space-y-6"
            >
              {currentSections.map((section) => {
                const items = groupedNavigation.get(section);
                if (!items || items.length === 0) return null;
                return (
                  <div key={section} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {section}
                    </p>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const currentFull = `${location.pathname}${location.search}`;
                      const isActive = item.to.includes("?")
                        ? currentFull === item.to
                        : location.pathname === item.to;

                      const targetApp = targetAppForPath(item.to);
                      const isCrossAppItem =
                        targetApp !== currentApp &&
                        (isNativePlatform()
                          ? Boolean(pinnedNativeApp)
                          : isMultiDomainRoutingEnabled());
                      if (isCrossAppItem) {
                        return (
                          <button
                            key={item.to}
                            type="button"
                            onClick={() => openGuestOrAdminPath(targetApp, item.to)}
                            className="group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-slate-600" />
                            <span className="truncate">{item.label}</span>
                            <ExternalLink className="ml-auto h-3 w-3 text-slate-400" />
                          </button>
                        );
                      }

                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                            isActive
                              ? "bg-[#1b2e4b] font-semibold text-white shadow-xs"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 transition ${
                              isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600"
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span
                              className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {item.badge}
                            </span>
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
          <div className="mt-auto shrink-0 border-t border-slate-100 p-3 space-y-2">
            {isHost ? (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-[#1b2e4b]" />
                  <span>Partner Success</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                  Need help? Reach our team directly at{" "}
                  <span className="font-semibold text-amber-950">support@staycationinfra.com</span>
                </p>
              </div>
            ) : isSupervisor ? (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                  <Building2 className="h-4 w-4 text-[#1b2e4b]" />
                  <span>Supervisor Operations</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-blue-800">
                  Manage on-ground check-ins &amp; submit booking requests for host approval.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                  <Building2 className="h-4 w-4 text-[#1b2e4b]" />
                  <span>Host on StayCo</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                  60-day free trial for listing and managing your properties.
                </p>
                <Link
                  to="/host/onboarding"
                  onClick={() => setMobileMenuOpen(false)}
                  className="mt-2 flex items-center justify-center gap-1 rounded-lg bg-[#1b2e4b] py-1.5 text-xs font-bold text-white shadow-xs hover:bg-[#14233a] transition"
                >
                  <span>Upgrade to Host &rarr;</span>
                </Link>
              </div>
            )}
            <button
              type="button"
              onClick={() => void signOutAcrossApplications((to) => navigate(to))}
              className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 shadow-xs transition hover:bg-red-50 hover:border-red-200"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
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
              <button
                type="button"
                onClick={() =>
                  openPortalPath(isHost || isSupervisor ? "/host/dashboard" : "/account/profile")
                }
                className="font-medium hover:text-[#1b2e4b] transition focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1b2e4b] rounded cursor-pointer"
              >
                {isHost ? "Host Portal" : isSupervisor ? "Operations Portal" : "Account Portal"}
              </button>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span className="capitalize text-slate-800 font-semibold">{title}</span>
            </nav>
          </div>

          {/* Children View */}
          <div className="p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-6xl space-y-6">
              {/* Optional Custom Action Bar / Title Header */}
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {title}
                  </h1>
                  {subtitle && <p className="mt-1 text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
                </div>
                {action && <div className="flex items-center gap-2">{action}</div>}
              </div>

              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export default OwnerShell;
