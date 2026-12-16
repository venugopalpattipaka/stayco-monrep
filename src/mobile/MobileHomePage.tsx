import { NotificationCenter } from "@/components/NotificationCenter";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { useFeaturedProperties } from "@/hooks/useProperties";
import { isStaffRole } from "@/lib/roles";
import {
  fallbackServiceCities,
  getEnabledServiceCities,
  type ServiceCity,
} from "@/services/serviceCityService";
import { useStayTypes } from "@/services/stayTypes";
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  Home,
  Landmark,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trees,
  User,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MobilePropertyCard } from "./MobilePropertyCard";
import { MobileSearchSheet } from "./MobileSearchSheet";

const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  Villa: Building2,
  Farmstay: Trees,
  Cottage: Home,
  "Heritage home": Landmark,
};

export function MobileHomePage() {
  const navigate = useNavigate();
  const { user, roles } = useAuth();
  const hasHostWorkspace = useHostWorkspace();
  const isHost = roles.includes("owner") && !roles.some(isStaffRole);

  const { items: stayTypes } = useStayTypes();
  const { data: featured = [], isLoading } = useFeaturedProperties(24);
  const [cities, setCities] = useState<ServiceCity[]>(fallbackServiceCities);

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [activeCity, setActiveCity] = useState<string>("");
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [searchSheetOpen, setSearchSheetOpen] = useState(false);

  useEffect(() => {
    void getEnabledServiceCities()
      .then((loaded) => {
        if (loaded.length > 0) setCities(loaded.filter((c) => c.enabled));
      })
      .catch(() => undefined);
  }, []);

  const filteredStays = useMemo(() => {
    return featured.filter((item) => {
      if (activeCategory === "instant" && !item.instantBook) return false;
      if (
        activeCategory !== "all" &&
        activeCategory !== "instant" &&
        item.type.toLowerCase() !== activeCategory.toLowerCase()
      ) {
        return false;
      }
      if (activeCity) {
        const hay = `${item.location} ${item.region}`.toLowerCase();
        if (!hay.includes(activeCity.toLowerCase())) return false;
      }
      return true;
    });
  }, [featured, activeCategory, activeCity]);

  const firstName = user?.displayName?.trim()?.split(" ")[0];

  return (
    <div className="min-h-full bg-[#f8f9fb]">
      {/* Sleek Sticky Real-App Header: Brand + Compact Location Switcher + Floating Search Pill + Icon Tabs */}
      <header className="safe-area-top sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        {/* Top Row: StayCo Logo / Compact Location Picker + Account/Alerts */}
        <div className="flex items-center justify-between gap-2 px-4 pt-2.5 pb-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/brand/StayCo-no-tagline.svg"
              alt="StayCo"
              className="h-8 w-auto max-w-[116px] shrink-0 object-contain"
            />
            <button
              type="button"
              onClick={() => setCityMenuOpen((prev) => !prev)}
              aria-expanded={cityMenuOpen}
              className="inline-flex min-w-0 items-center gap-1 rounded-full bg-slate-100/90 px-2.5 py-1 text-xs font-semibold text-slate-700 active:bg-slate-200"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--color-amber)]" />
              <span className="truncate">{activeCity || "All India"}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {user ? <NotificationCenter /> : null}
            <Link
              to={user ? "/account/profile" : "/login"}
              aria-label={user ? "Account profile" : "Sign in"}
              className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-slate-50 text-[var(--color-navy)] active:scale-95"
            >
              {user && firstName ? (
                <span className="text-xs font-extrabold">{firstName.charAt(0).toUpperCase()}</span>
              ) : (
                <User className="h-4 w-4 text-[var(--color-navy)]" />
              )}
            </Link>
          </div>
        </div>

        {/* Inline Expandable Location Quick-Picker (shown only when tapped) */}
        {cityMenuOpen ? (
          <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setCityMenuOpen(false);
                navigate("/search?destination=Near%20me");
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-[var(--color-amber)]"
            >
              <Navigation className="h-3 w-3" />
              <span>Near Me</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCity("");
                setCityMenuOpen(false);
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                activeCity === ""
                  ? "bg-[var(--color-navy)] text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              All India
            </button>
            {cities.map((city) => (
              <button
                key={city.key}
                type="button"
                onClick={() => {
                  setActiveCity(city.name);
                  setCityMenuOpen(false);
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  activeCity === city.name
                    ? "bg-[var(--color-navy)] text-white"
                    : "border border-slate-200 bg-white text-slate-700"
                }`}
              >
                {city.name}
              </button>
            ))}
          </div>
        ) : null}

        {/* Unified Floating Airbnb-style Pill Search Bar */}
        <div className="px-4 pt-1 pb-2.5">
          <div className="flex items-center rounded-full border border-slate-200/90 bg-white p-1.5 pl-3.5 shadow-[0_3px_14px_rgba(15,23,42,0.07)]">
            <button
              type="button"
              onClick={() => setSearchSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Search className="h-4 w-4 shrink-0 text-[var(--color-navy)]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-slate-900">
                  {activeCity ? `Stays in ${activeCity}` : "Search stays, villas, farmhouses"}
                </p>
                <p className="truncate text-[11px] text-slate-500">Any dates · Add guests</p>
              </div>
            </button>

            <Link
              to="/search"
              aria-label="Open filters"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 active:scale-95"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Minimalist Category Tabs (Icon on top + Label + Bottom Active Underline Bar) */}
        <div
          role="tablist"
          aria-label="Stay categories"
          className="no-scrollbar flex items-end gap-5 overflow-x-auto px-4 pt-1"
        >
          <UnderlineCategoryTab
            icon={Compass}
            label="All Stays"
            active={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
          />
          {stayTypes
            .filter((item) => item.enabled)
            .map((category) => {
              const Icon = categoryIcons[category.type] ?? Home;
              return (
                <UnderlineCategoryTab
                  key={category.id}
                  icon={Icon}
                  label={category.name}
                  active={activeCategory.toLowerCase() === category.type.toLowerCase()}
                  onClick={() => setActiveCategory(category.type)}
                />
              );
            })}
          <UnderlineCategoryTab
            icon={Zap}
            label="Instant Book"
            active={activeCategory === "instant"}
            onClick={() => setActiveCategory("instant")}
          />
          <UnderlineCategoryTab
            icon={Navigation}
            label="Near Me"
            active={false}
            onClick={() => navigate("/search?destination=Near%20me")}
          />
        </div>
      </header>

      {/* Main Feed */}
      <section aria-label="Curated stays" className="px-4 pt-4 pb-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[var(--color-navy)]">
            {activeCategory === "all"
              ? activeCity
                ? `Stays in ${activeCity}`
                : "Handpicked stays"
              : activeCategory === "instant"
                ? "Instant book stays"
                : `${activeCategory} stays`}
          </h2>
          <Link
            to={
              activeCategory !== "all" && activeCategory !== "instant"
                ? `/search?type=${encodeURIComponent(activeCategory)}`
                : "/search"
            }
            className="text-xs font-bold text-[var(--color-amber)]"
          >
            See all →
          </Link>
        </div>

        <div className="grid gap-4">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, idx) => <PropertyCardSkeleton key={`sk-${idx}`} />)
          ) : filteredStays.length > 0 ? (
            filteredStays.map((property) => (
              <MobilePropertyCard key={property.id} property={property} />
            ))
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
              <p className="text-sm font-bold text-[var(--color-navy)]">
                No stays matched this filter yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Reset filters or explore all properties across India.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory("all");
                    setActiveCity("");
                  }}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[var(--color-navy)]"
                >
                  Show All
                </button>
                <Link
                  to="/search"
                  className="rounded-xl bg-[var(--color-navy)] px-4 py-2 text-xs font-bold text-white"
                >
                  Open Search
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Role-Aware Partner / Quick Action Banner */}
      <section className="px-4 pb-6">
        {isHost || hasHostWorkspace ? (
          <Link
            to="/host/dashboard"
            className="flex items-center justify-between rounded-2xl bg-[var(--color-navy)] p-4 text-white shadow-sm active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 text-[#ffd18a]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Open Host &amp; Operations Hub</p>
                <p className="text-xs text-white/75">
                  Manage calendar blocks, bookings &amp; check-ins
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-white/80" />
          </Link>
        ) : (
          <Link
            to="/host/onboarding"
            className="flex items-center justify-between rounded-2xl border border-amber-200/90 bg-gradient-to-r from-[#fff7ea] to-white p-4 shadow-xs active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--color-navy)] text-[#ffd18a]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--color-navy)]">
                  List your Farmhouse or Villa
                </p>
                <p className="text-xs text-slate-600">60-Day Free Trial · Direct guest bookings</p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
        )}
      </section>

      <MobileSearchSheet
        open={searchSheetOpen}
        initialDestination={activeCity}
        onClose={() => setSearchSheetOpen(false)}
        onSubmit={(queryString) => {
          setSearchSheetOpen(false);
          navigate(`/search?${queryString}`);
        }}
      />
    </div>
  );
}

function UnderlineCategoryTab({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`group flex shrink-0 flex-col items-center gap-1 border-b-2 pb-2 pt-1 text-[11px] transition ${
        active
          ? "border-[var(--color-navy)] font-bold text-[var(--color-navy)]"
          : "border-transparent font-medium text-slate-500 hover:text-slate-800"
      }`}
    >
      <Icon
        className={`h-[18px] w-[18px] transition ${
          active ? "text-[var(--color-navy)]" : "text-slate-400 group-hover:text-slate-700"
        }`}
      />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

export default MobileHomePage;
