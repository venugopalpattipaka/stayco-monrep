import { navItems } from "@/data/siteContent";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { NavLink } from "react-router-dom";

export function MobileNavigation() {
  const hasHostWorkspace = useHostWorkspace();
  const items = navItems.filter((item) => item.to !== "/host" || !hasHostWorkspace);
  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-4 bottom-4 z-40 rounded-full border border-[var(--color-border)] bg-white/95 p-2 shadow-[0_18px_40px_rgba(10,18,35,0.18)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4 gap-1">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                `focus-ring flex min-h-12 items-center justify-center rounded-full px-3 text-xs font-semibold uppercase tracking-[0.14em] transition ${
                  isActive
                    ? "bg-[var(--color-navy)] !text-white"
                    : "text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                }`
              }
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
