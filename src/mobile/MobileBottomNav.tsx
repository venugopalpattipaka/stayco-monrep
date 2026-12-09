import { CalendarCheck2, Heart, Home, Menu, Search } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

type MobileBottomNavProps = {
  onOpenAccount: () => void;
  accountOpen: boolean;
};

export function MobileBottomNav({ onOpenAccount, accountOpen }: MobileBottomNavProps) {
  const { pathname } = useLocation();

  const items = [
    { label: "Home", to: "/", icon: Home, match: (p: string) => p === "/" },
    { label: "Explore", to: "/search", icon: Search, match: (p: string) => p.startsWith("/search") },
    {
      label: "Saved",
      to: "/account/wishlist",
      icon: Heart,
      match: (p: string) => p.startsWith("/account/wishlist"),
    },
    {
      label: "Trips",
      to: "/account/bookings",
      icon: CalendarCheck2,
      match: (p: string) => p.startsWith("/account/bookings") || p.startsWith("/booking/"),
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = !accountOpen && item.match(pathname);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className="focus-ring flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-semibold transition active:scale-95"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                  active
                    ? "bg-[var(--color-navy)] text-white shadow-xs"
                    : "text-slate-500"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className={active ? "text-[var(--color-navy)]" : "text-slate-500"}>
                {item.label}
              </span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={onOpenAccount}
          aria-expanded={accountOpen}
          className="focus-ring flex flex-col items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-semibold transition active:scale-95"
        >
          <span
            className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
              accountOpen || pathname === "/account/profile"
                ? "bg-[var(--color-navy)] text-white shadow-xs"
                : "text-slate-500"
            }`}
          >
            <Menu className="h-[18px] w-[18px]" />
          </span>
          <span
            className={
              accountOpen || pathname === "/account/profile"
                ? "text-[var(--color-navy)]"
                : "text-slate-500"
            }
          >
            Menu
          </span>
        </button>
      </div>
    </nav>
  );
}

export default MobileBottomNav;
