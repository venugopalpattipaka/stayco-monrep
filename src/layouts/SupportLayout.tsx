import { useAuth } from "@/features/auth/AuthProvider";
import { roleLabel } from "@/lib/roles";
import {
  formatBreadcrumbSegment,
  getPortalEnvironmentLabel,
  openStorefrontForSession,
} from "@/lib/portalLayoutHelpers";
import { NotificationCenter } from "@/components/NotificationCenter";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarCheck2,
  ChevronRight,
  ExternalLink,
  Headphones,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";

const SUPPORT_NAV = [
  { label: "Support Overview", to: "/", icon: LayoutDashboard, end: true },
  { label: "Tickets & Complaints", to: "/tickets", icon: Headphones, end: false },
  { label: "Booking Lookup", to: "/bookings", icon: CalendarCheck2, end: false },
];

export function SupportLayout({ children }: { children: ReactNode }) {
  const { user, role, authorizedApps } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const userInitial = (user?.displayName || user?.email || "S").charAt(0).toUpperCase();
  const hasAdminApp = (authorizedApps ?? []).includes("admin");
  const envLabel = getPortalEnvironmentLabel();
  const breadcrumbs = location.pathname.split("/").filter(Boolean);

  const openGuestStorefront = () => {
    setAccountMenuOpen(false);
    openStorefrontForSession(authorizedApps ?? [], (to) => navigate(to));
  };

  return (
    <div className="h-app-shell flex flex-col overflow-hidden bg-slate-50 text-slate-900 antialiased">
      <header className="safe-area-top relative min-h-16 shrink-0 z-50 flex w-full items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-6">
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open support navigation sidebar"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            to="/"
            className="flex shrink-0 items-center gap-2.5 rounded-lg p-1 transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <img
              src="/brand/StayCo-no-tagline.svg"
              alt="StayCo"
              className="block h-8 w-auto max-w-[115px] shrink-0 object-contain sm:h-9 sm:max-w-[130px]"
            />
            <div className="hidden border-l border-slate-200 pl-2.5 whitespace-nowrap lg:block">
              <span className="block text-xs font-bold tracking-tight text-[#1b2e4b]">
                StayCo Support
              </span>
              <span className="block -mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                Resolution Desk
              </span>
            </div>
          </Link>

          <span
            className={`hidden md:inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
              envLabel === "Staging"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : envLabel === "Local"
                  ? "border-blue-200 bg-blue-50 text-blue-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                envLabel === "Staging"
                  ? "bg-amber-500"
                  : envLabel === "Local"
                    ? "bg-blue-500"
                    : "bg-emerald-500"
              }`}
            />
            <span>{envLabel}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {hasAdminApp ? (
            <button
              type="button"
              onClick={() => void navigateToApplication("admin", "/admin", (to) => navigate(to))}
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1b2e4b] shadow-xs transition hover:bg-slate-50 md:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
              <span>Admin Console</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={openGuestStorefront}
            className="hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 xl:inline-flex"
          >
            <span>Storefront</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <NotificationCenter admin />

          <div ref={accountMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white p-1.5 pr-2.5 transition hover:bg-slate-50"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1b2e4b] text-xs font-bold text-white shadow-xs">
                {userInitial}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[110px] truncate text-xs font-semibold text-slate-900 lg:max-w-[140px]">
                  {user?.displayName || "Support Agent"}
                </p>
                <p className="text-[10px] font-medium capitalize text-slate-500">
                  {role ? roleLabel(role) : "Support"}
                </p>
              </div>
            </button>

            {accountMenuOpen ? (
              <div
                role="menu"
                aria-label="Support account menu"
                className="absolute right-0 top-[calc(100%+0.5rem)] z-[70] w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={openGuestStorefront}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <ExternalLink className="h-4 w-4 text-slate-400" />
                  <span>Public Storefront</span>
                </button>
                {hasAdminApp ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void navigateToApplication("admin", "/admin", (to) => navigate(to));
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    <ShieldCheck className="h-4 w-4 text-slate-400" />
                    <span>Admin Console</span>
                  </button>
                ) : null}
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
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        {open ? (
          <div
            onClick={() => setOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-[65] bg-slate-900/40 backdrop-blur-xs lg:hidden"
          />
        ) : null}

        <aside
          className={`${
            open ? "fixed inset-y-0 left-0 z-[70] w-72" : "hidden"
          } flex flex-col overflow-y-auto overscroll-contain border-r border-slate-200 bg-white shadow-xl lg:flex lg:h-full lg:w-64 lg:shrink-0 lg:shadow-none`}
        >
          <div className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
            <span className="font-display text-base font-bold text-[#1b2e4b]">Support Desk</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 px-3 py-4">
            <nav aria-label="Support navigation" className="space-y-1.5">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Support Operations
              </p>
              {SUPPORT_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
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
                          className={`h-4 w-4 shrink-0 ${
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
          </div>

          <div className="mt-auto shrink-0 border-t border-slate-100 p-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <LifeBuoy className="h-4 w-4 text-[#1b2e4b]" />
                <span>Support Workflow</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                All ticket updates, replies, and dispute notes are audit-logged.
              </p>
            </div>
          </div>
        </aside>

        <main className="h-full min-w-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 py-2.5 backdrop-blur-md lg:px-8">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500"
            >
              <Link to="/" className="font-medium transition hover:text-[#1b2e4b]">
                Support
              </Link>
              {breadcrumbs.map((crumb, index) => {
                const { label, isTechnicalId } = formatBreadcrumbSegment(crumb);
                return (
                  <div key={`${crumb}-${index}`} className="flex items-center gap-1.5">
                    <ChevronRight className="h-3 w-3 text-slate-300" />
                    <span
                      className={`font-semibold text-slate-800 ${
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

          <div className="p-4 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default SupportLayout;
