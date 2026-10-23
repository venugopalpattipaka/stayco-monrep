import { SearchBar } from "@/components/SearchBar";
import { FeaturedProperties } from "@/features/home/components/FeaturedProperties";
import { publicPropertyRepository } from "@/services/propertyService";
import { useStayTypes } from "@/services/stayTypes";
import { defaultSearchFilters, filtersToSearchParams } from "@/utils/searchParams";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Property } from "@/types/property";
import { fallbackServiceCities, getEnabledServiceCities, type ServiceCity } from "@/services/serviceCityService";

const faqs = [
  [
    "What is StayCo?",
    "StayCo brings together private Indian stays chosen for comfort, character, and thoughtful group travel.",
  ],
  [
    "Can I make a reservation today?",
    "Choose your stay, add your dates, and review pricing before continuing to booking.",
  ],
  [
    "How are stays selected?",
    "The collection focuses on privacy, practical comfort, and the details that make group travel easier.",
  ],
  [
    "How do I search for a stay?",
    "Use the search bar to choose a destination, dates, and guest count, then compare the stays that fit your plans.",
  ],
  [
    "Can I book more than one unit?",
    "Yes. When a property has multiple available units, you can select the combination that best fits your group.",
  ],
  [
    "What is included in the displayed price?",
    "The stay price reflects the selected dates and available pricing details. Review the final total and applicable fees before payment.",
  ],
  [
    "Can I change or cancel a booking?",
    "Cancellation and change options depend on the property's policy. Review the policy shown with the stay before confirming.",
  ],
  [
    "How do I list my property?",
    "Select List your stay to submit your property details. The StayCo team will review the listing before it becomes visible to guests.",
  ],
];
const destinationPresentation: Record<string, [string, string]> = {
  rajasthan: ["Courtyards, forts and long golden evenings", "photo-1477587458883-47145ed94245"],
  telangana: ["Green escapes close to the city", "photo-1500534623283-312aade485b7"],
  goa: ["Slow mornings and open-air living", "photo-1512343879784-a960bf40e7f2"],
  kerala: ["Backwaters, palms and unhurried days", "photo-1602216056096-3b40cc0c9944"],
};

export function HomePage() {
  const navigate = useNavigate();
  const [featured, setFeatured] = useState<Property[]>([]);
  const { items: categories } = useStayTypes();
  const [categoryStart, setCategoryStart] = useState(0);
  const [destinationStart, setDestinationStart] = useState(0);
  const [destinations, setDestinations] = useState<ServiceCity[]>(fallbackServiceCities);
  const visibleCategories = [
    ...categories.slice(categoryStart),
    ...categories.slice(0, categoryStart),
  ];
  const visibleDestinations = [
    ...destinations.slice(destinationStart),
    ...destinations.slice(0, destinationStart),
  ];
  useEffect(() => {
    publicPropertyRepository.featured(4).then(setFeatured);
    getEnabledServiceCities().then(setDestinations).catch(() => undefined);
  }, []);
  function search(next: {
    destination: string;
    checkIn: string;
    checkOut: string;
    guests: number | null;
    adults: number | null;
    children: number | null;
    infants: number | null;
  }) {
    const params = filtersToSearchParams({ ...defaultSearchFilters, ...next });
    setGuestBreakdown(params, next);
    navigate(`/search?${params.toString()}`);
  }
  return (
    <main className="homepage-tight overflow-hidden bg-[var(--color-page)]">
      <section className="relative isolate z-20 min-h-[560px] px-4 pb-4 pt-16 text-white sm:px-6 lg:min-h-[600px] lg:pt-24">
        <img
          src="https://images.unsplash.com/photo-1596178067639-5c6e68aea6dc?auto=format&fit=crop&w=2200&q=90"
          alt="A warm private villa at dusk"
          fetchPriority="high"
          className="absolute inset-0 -z-30 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-20 bg-[linear-gradient(90deg,rgba(10,26,49,0.94)_0%,rgba(18,40,66,0.76)_43%,rgba(18,40,66,0.22)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-t from-[var(--color-page)] to-transparent" />
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-16">
          <div className="max-w-3xl">
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.28em] text-[#ffd18a]">
              <span className="h-px w-10 bg-[#ffd18a]" /> Stay somewhere worth remembering
            </div>
            <h1 className="mt-6 max-w-3xl font-display text-5xl leading-[0.98] sm:text-7xl lg:text-[6.5rem]">
              Find room to <em className="text-[#ffd18a]">breathe.</em>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/80 sm:text-lg">
              Private villas, farmstays and characterful homes for weekends that feel longer than
              they are.
            </p>
          </div>
          <div className="relative z-10 w-full">
            <div className="mb-3 flex gap-2 text-sm font-semibold">
              {[
                ["/search", "Stays"],
                ["/search?type=Farmstay", "Farmstays"],
                ["/search?type=Villa", "Villas"],
              ].map(([to, label], index) => (
                <Link
                  key={to}
                  to={to}
                  className={`focus-ring rounded-full px-4 py-2 ${index === 0 ? "bg-white !text-[var(--color-navy)]" : "!text-white/90 hover:bg-white/10 hover:!text-white"}`}
                >
                  {label}
                </Link>
              ))}
            </div>
            <div className="rounded-[26px] border border-white/45 bg-white p-2 text-left shadow-[0_24px_80px_rgba(4,14,29,0.32)] sm:p-3">
              <SearchBar compact onSearch={search} />
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--color-amber)]">
                Start with a feeling
              </p>
              <h2 className="mt-3 max-w-none font-display text-3xl leading-tight text-[var(--color-navy)] sm:text-4xl lg:whitespace-nowrap lg:text-5xl">
                What kind of escape are you looking for?
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/search"
                className="focus-ring w-fit rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
              >
                See every stay
              </Link>
              <button
                type="button"
                aria-label="Previous stay types"
                onClick={() =>
                  setCategoryStart((index) => (index - 1 + categories.length) % categories.length)
                }
                className="focus-ring grid size-9 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-navy)]"
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Next stay types"
                onClick={() => setCategoryStart((index) => (index + 1) % categories.length)}
                className="focus-ring grid size-9 place-items-center rounded-full bg-[var(--color-navy)] text-white"
              >
                →
              </button>
            </div>
          </div>
          <div className="relative" role="region" aria-label="Stay types carousel">
            <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3">
              {visibleCategories.map((category, index) => (
                <Link
                  key={category.type}
                  to={`/search?type=${encodeURIComponent(category.type)}`}
                  className="focus-ring group relative min-h-72 min-w-[78%] snap-start overflow-hidden rounded-[26px] sm:min-w-[calc((100%_-_2.5rem)/3)] lg:min-w-[calc((100%_-_4rem)/4)]"
                >
                  <div className="absolute inset-0 bg-[var(--color-surface)]">
                    <img
                      src={
                        category.image.startsWith("http")
                          ? category.image
                          : `https://images.unsplash.com/${category.image}?auto=format&fit=crop&w=800&q=85`
                      }
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-[rgba(8,25,47,0.9)] via-transparent to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#ffd18a]">
                      Explore
                    </span>
                    <h3 className="mt-1 font-display text-3xl">{category.name}</h3>
                  </div>
                  {index === 0 ? (
                    <span className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[var(--color-navy)]">
                      Popular
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#eef2f4] px-4 py-20 sm:px-6 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--color-amber)]">
                Go somewhere new
              </p>
              <h2 className="mt-3 max-w-none font-display text-3xl leading-tight text-[var(--color-navy)] sm:text-4xl lg:whitespace-nowrap lg:text-5xl">
                A change of scene does wonders.
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-label="Previous destinations"
                onClick={() =>
                  setDestinationStart(
                    (index) => (index - 1 + destinations.length) % destinations.length,
                  )
                }
                className="focus-ring grid size-9 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-navy)]"
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Next destinations"
                onClick={() => setDestinationStart((index) => (index + 1) % destinations.length)}
                className="focus-ring grid size-9 place-items-center rounded-full bg-[var(--color-navy)] text-white"
              >
                →
              </button>
            </div>
          </div>
          <div className="relative" role="region" aria-label="Destinations carousel">
            <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3">
            {visibleDestinations.map((destination) => {
              const [copy, image] = destinationPresentation[destination.key] ?? [
                `Explore stays in ${destination.name}`,
                "photo-1500534623283-312aade485b7",
              ];
              return (
              <Link
                key={destination.key}
                to={`/search?destination=${encodeURIComponent(destination.name)}`}
                className="focus-ring group relative min-h-72 min-w-[78%] snap-start overflow-hidden rounded-[26px] text-white sm:min-w-[calc((100%_-_1.25rem)/2)] lg:min-w-[calc((100%_-_4rem)/4)]"
              >
                <img
                  src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=900&q=85`}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[rgba(8,25,47,0.9)] to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <h3 className="font-display text-3xl text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">
                    {destination.name}
                  </h3>
                  <p className="mt-1 max-w-xs text-sm text-white/80">{copy}</p>
                </div>
              </Link>
              );
            })}
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <FeaturedProperties properties={featured} />
        </div>
      </section>

      <section className="px-4 pb-20 sm:px-6 lg:pb-28">
        <div className="mx-auto grid max-w-7xl overflow-hidden rounded-[34px] bg-[var(--color-navy)] text-white lg:grid-cols-[1.05fr_0.95fr]">
          <div className="p-7 sm:p-12 lg:p-16">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#ffd18a]">
              The StayCo standard
            </p>
            <h2 className="mt-5 max-w-xl font-display text-4xl leading-tight sm:text-6xl">
              The little details make the whole stay.
            </h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/70">
              Compare the things that matter: how many people fit, what is included, when you can
              arrive, and what the total really looks like.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/search"
                className="focus-ring rounded-full bg-[#ffd18a] px-5 py-3 text-sm font-bold text-[var(--color-navy)]"
              >
                Explore stays
              </Link>
              <Link
                to="/about"
                className="focus-ring rounded-full border border-white/25 px-5 py-3 text-sm font-semibold text-white"
              >
                Why StayCo?
              </Link>
            </div>
          </div>
          <div className="relative min-h-72">
            <img
              src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85"
              alt="Sunlit interior of a private stay"
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-navy)] via-transparent to-transparent lg:w-1/2" />
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--color-border)] bg-[#fff7ea] px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--color-amber)]">
              For thoughtful hosts
            </p>
            <h2 className="mt-3 font-display text-4xl text-[var(--color-navy)] sm:text-5xl">
              Your home has a story. Let’s help guests find it.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--color-muted-text)]">
              Share your villa, farmstay, cottage, or heritage home with people looking for a more
              considered way to travel.
            </p>
          </div>
          <Link
            to="/host"
            className="focus-ring rounded-full bg-[var(--color-navy)] px-6 py-3 text-center text-sm font-semibold !text-white hover:bg-[var(--color-navy-light)]"
          >
            List your stay
          </Link>
        </div>
      </section>

      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-[var(--color-amber)]">
              Questions, answered
            </p>
            <h2 className="mt-3 font-display text-4xl text-[var(--color-navy)] sm:text-5xl">
              Before you go
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--color-muted-text)]">
              Helpful answers for planning a stay, choosing the right units, and hosting with
              StayCo.
            </p>
          </div>
          <div className="mt-8 grid items-start gap-3 lg:grid-cols-2">
            {faqs.map(([question, answer]) => (
              <details
                key={question}
                className="group rounded-2xl border border-[var(--color-border)] bg-white p-5"
              >
                <summary className="cursor-pointer list-none pr-8 font-semibold leading-6 text-[var(--color-navy)]">
                  {question}
                  <span className="float-right -mr-6 text-[var(--color-amber)] group-open:hidden">
                    +
                  </span>
                  <span className="float-right -mr-6 hidden text-[var(--color-amber)] group-open:inline">
                    −
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-7 text-[var(--color-muted-text)]">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function setGuestBreakdown(
  params: URLSearchParams,
  values: { adults: number | null; children: number | null; infants: number | null },
) {
  if (values.adults) params.set("adults", String(values.adults));
  if (values.children) params.set("children", String(values.children));
  if (values.infants) params.set("infants", String(values.infants));
}
