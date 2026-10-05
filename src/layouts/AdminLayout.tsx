import { hasStaffPermission, roleLabel } from "@/lib/roles";
import { adminNavigation } from "@/lib/adminNavigation";
import { useAuth } from "@/features/auth/AuthProvider";
import { signOutUser } from "@/services/authService";
import { NotificationCenter } from "@/components/NotificationCenter";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, role, roles, permissions } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [idleWarning, setIdleWarning] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const closeOnOutsidePress = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsidePress);
    return () => document.removeEventListener("mousedown", closeOnOutsidePress);
  }, []);

  const visibleNavigation = adminNavigation.filter(
    (item) => !item.permission || hasStaffPermission(roles, item.permission, permissions),
  );
  const breadcrumbs = location.pathname.split("/").filter(Boolean);
  return (
    <div className="min-h-screen bg-[#f4f1eb] text-[var(--color-charcoal)]">
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="focus-ring rounded-lg border border-slate-200 px-3 py-2 text-sm lg:hidden"
        >
          Menu
        </button>
        <div className="flex items-center gap-3">
          <Link to="/admin" className="font-display text-2xl text-[var(--color-navy)]">
            StayCo Control
          </Link>
          <Link
            to="/"
            className="focus-ring rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[var(--color-navy)] hover:bg-slate-50"
          >
            Home
          </Link>
        </div>
        <div className="ml-auto hidden min-w-0 flex-1 px-8 md:block">
          <input
            aria-label="Global admin search"
            placeholder="Search records and navigation"
            className="focus-ring w-full max-w-xl rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none"
          />
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          Production
        </span>
        <NotificationCenter admin />
        <div ref={accountMenuRef} className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((visible) => !visible)}
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            className="focus-ring rounded-lg px-2 py-1 text-right text-xs hover:bg-slate-50"
          >
            <p className="font-semibold text-[var(--color-navy)]">
              {user?.displayName || user?.email}
            </p>
            <p className="capitalize text-slate-500">{role ? roleLabel(role) : "Staff"}</p>
          </button>
          {accountMenuOpen ? (
            <div
              role="menu"
              aria-label="Account menu"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
            >
              {[
                ["Home", "/"],
                ["Profile", "/account/profile"],
                ["Bookings", "/account/bookings"],
                ["Wishlist", "/account/wishlist"],
              ].map(([label, to]) => (
                <Link
                  key={to}
                  to={to}
                  role="menuitem"
                  onClick={() => setAccountMenuOpen(false)}
                  className="focus-ring block rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-navy)] hover:bg-slate-50"
                >
                  {label}
                </Link>
              ))}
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
                className="focus-ring block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      </header>
      {idleWarning ? (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900"
        >
          Your admin session has been inactive. Continue working to keep it active, or sign out when
          finished.
        </div>
      ) : null}
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1600px]">
        <aside
          className={`${
            open ? "fixed inset-y-0 left-0 z-50 w-72" : "hidden"
          } border-r border-slate-200 bg-white p-4 shadow-xl lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain lg:shadow-none`}
        >
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <span className="font-semibold">Navigation</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="focus-ring rounded px-2 py-1"
            >
              Close
            </button>
          </div>
          <nav aria-label="Admin navigation" className="space-y-1">
            {visibleNavigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                end={item.to === "/admin"}
                className={({ isActive }) =>
                  `focus-ring block rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? "bg-[var(--color-navy)] !text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-8 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            Quick actions unlock as their secured workflows are configured.
          </div>
        </aside>
        <main className="min-w-0 flex-1">
          <div className="border-b border-slate-200 bg-white/70 px-4 py-3 text-xs text-slate-500 lg:px-8">
            {breadcrumbs.map((crumb, index) => (
              <span key={`${crumb}-${index}`}>
                {index ? " / " : ""}
                {crumb.replace(/-/g, " ")}
              </span>
            ))}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
