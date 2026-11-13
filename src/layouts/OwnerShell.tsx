import { useAuth } from "@/features/auth/AuthProvider";
import { signOutUser } from "@/services/authService";
import { NotificationCenter } from "@/components/NotificationCenter";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck2,
  ChevronRight,
  Coins,
  ExternalLink,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Ticket,
  User,
  X,
} from "lucide-react";

export type OwnerNavItem = {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
};

export const ownerNavigation: OwnerNavItem[] = [
  { label: "Dashboard", to: "/host/dashboard", icon: LayoutDashboard },
  { label: "My Properties", to: "/host/properties", icon: Building2 },
  { label: "Bookings", to: "/host/bookings", icon: CalendarCheck2 },
  { label: "Calendar", to: "/host/calendar", icon: Calendar },
  { label: "Earnings", to: "/host/earnings", icon: Coins },
  { label: "Reports", to: "/host/reports", icon: BarChart3 },
  { label: "Coupons", to: "/host/coupons", icon: Ticket },
];

export function OwnerShell({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const { user, roles } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const isStaff = roles.some((r) =>
    ["super_admin", "operations_admin", "finance_admin", "support_admin", "listing_editor"].includes(
      r,
    ),
  );

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const userInitial = (user?.displayName || user?.email || "H").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-6">
        <div className="flex items-center gap-3">
          {/* Mobile menu trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open host navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Logo */}
          <Link
            to="/host/dashboard"
            className="flex items-center gap-2.5 transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-lg p-1"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b2e4b] font-display text-lg font-bold text-white shadow-sm shadow-[#1b2e4b]/20">
              S
            </span>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[#1b2e4b]">
                StayCo Host
              </span>
              <span className="block -mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                Partner Portal
              </span>
            </div>
          </Link>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Add property CTA */}
          <Link
            to="/host/properties/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Add property</span>
            <span className="sm:hidden">Add</span>
          </Link>

          {/* Switch to Guest Storefront */}
          <Link
            to="/"
            className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 sm:inline-flex"
          >
            <span>Storefront</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </Link>

          {/* Notifications */}
          <NotificationCenter />

          {/* User Account Menu */}
          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white p-1.5 pr-2.5 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-600 to-[#1b2e4b] text-xs font-bold text-white shadow-xs">
                {userInitial}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-900">
                  {user?.displayName || user?.email?.split("@")[0] || "Host"}
                </p>
                <p className="text-[10px] font-medium text-amber-700">Verified Host</p>
              </div>
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Host account menu"
                className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl transition-all"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {user?.displayName || user?.email}
                  </p>
                  <p className="text-[10px] font-semibold text-amber-700 uppercase tracking-wider">
                    Host Account
                  </p>
                </div>
                <Link
                  to="/"
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <Home className="h-4 w-4 text-slate-400" />
                  <span>Public Storefront</span>
                </Link>
                <Link
                  to="/account/profile"
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <User className="h-4 w-4 text-slate-400" />
                  <span>My Profile</span>
                </Link>
                {isStaff && (
                  <Link
                    to="/admin"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-blue-700 transition hover:bg-blue-50"
                  >
                    <ShieldCheck className="h-4 w-4 text-blue-600" />
                    <span>Staff Admin Console</span>
                  </Link>
                )}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    void signOutUser().then(() => {
                      setAccountMenuOpen(false);
                      navigate("/");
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
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1600px]">
        {/* Mobile Backdrop Overlay */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs transition-opacity lg:hidden"
          />
        )}

        {/* Host Sidebar */}
        <aside
          className={`${
            mobileMenuOpen
              ? "fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-200 ease-in-out"
              : "hidden"
          } flex flex-col border-r border-slate-200 bg-white shadow-xl lg:sticky lg:top-16 lg:z-10 lg:block lg:h-[calc(100vh-4rem)] lg:w-64 lg:shrink-0 lg:shadow-none`}
        >
          {/* Mobile drawer header */}
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 lg:hidden">
            <div className="flex items-center gap-2 font-display text-base font-bold text-[#1b2e4b]">
              <span>Host Navigation</span>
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

          {/* Navigation Items */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 custom-scrollbar [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300 hover:[&::-webkit-scrollbar-thumb]:bg-slate-400">
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Host Management
            </p>
            <nav aria-label="Host navigation" className="space-y-1">
              {ownerNavigation.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    end={item.to === "/host/dashboard"}
                    className={({ isActive }) =>
                      `group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition ${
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
                            isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            <div className="my-4 border-t border-slate-100" />

            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Account & Stays
            </p>
            <nav aria-label="Account navigation" className="space-y-1">
              <NavLink
                to="/account/profile"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <User className="h-4 w-4 text-slate-400" />
                <span>My Profile</span>
              </NavLink>
            </nav>
          </div>

          {/* Host Support Tip */}
          <div className="border-t border-slate-100 p-3">
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
              <p className="text-xs font-bold text-amber-900">Need Host Support?</p>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                Reach our partner success team directly at{" "}
                <span className="font-semibold text-amber-950">support@staycationinfra.com</span>
              </p>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0 flex-1">
          {/* Breadcrumb Header */}
          <div className="border-b border-slate-200/80 bg-white/70 px-4 py-2.5 backdrop-blur-xs lg:px-8">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
              <Link
                to="/host/dashboard"
                className="font-medium hover:text-[#1b2e4b] transition focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1b2e4b] rounded"
              >
                Host Portal
              </Link>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span className="capitalize text-slate-800 font-semibold">{title}</span>
            </nav>
          </div>

          {/* Content Body */}
          <div className="p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-6xl space-y-6">
              {/* Optional custom actions bar or page heading */}
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {title}
                  </h1>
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
