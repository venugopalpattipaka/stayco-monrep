import { business } from "@/data/business";

const principles = [
  [
    "Transparent booking",
    "Clear pricing, amenities, house rules, and cancellation policies before confirmation.",
  ],
  [
    "Quality stays",
    "Properties are reviewed according to StayCo's listing and onboarding standards.",
  ],
  [
    "Guest confidence",
    "Reliable booking information, secure payment processes, and accessible support.",
  ],
  [
    "Owner growth",
    "Technology, operational guidance, and market visibility for hospitality businesses.",
  ],
  [
    "Responsible hospitality",
    "Respect for Guests, local communities, properties, and the environment.",
  ],
];

export function AboutPage() {
  return (
    <section className="overflow-hidden bg-[var(--color-page)] px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <div className="rounded-[36px] bg-[var(--color-navy)] px-6 py-6 text-white shadow-[0_24px_60px_rgba(27,46,75,0.18)] sm:px-12 sm:py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
            About StayCo
          </p>
          <div className="mt-5 grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
            <div>
              <h1 className="max-w-3xl font-display text-5xl leading-[1.02] sm:text-6xl">
                Distinctive stays, made simpler to discover.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-8 text-white/75 sm:text-lg">
                StayCo is a curated stay-booking platform connecting travellers with unique farm
                stays, villas, resorts, cottages, and private holiday homes.
              </p>
            </div>
            <p className="rounded-3xl border border-white/15 bg-white/10 p-5 text-sm leading-7 text-white/80">
              Discover memorable stays with clear information, dependable processes, and one
              convenient place to manage your journey.
            </p>
          </div>
        </div>

        <div className="grid gap-6 py-6 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="rounded-[32px] border border-[var(--color-border)] bg-white p-5 shadow-[0_16px_40px_rgba(27,46,75,0.08)] sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
              Our purpose
            </p>
            <h2 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
              Booking stays with more clarity and confidence.
            </h2>
            <p className="mt-5 leading-8 text-[var(--color-muted-text)]">
              Our goal is simple: make discovering and booking memorable stays easier, more
              transparent, and more reliable. Guests can explore properties, compare amenities,
              understand pricing and policies, and manage bookings through one convenient platform.
            </p>
          </article>
          <article className="rounded-[32px] bg-[var(--color-surface)] p-5 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
              More than a booking platform
            </p>
            <p className="mt-4 leading-8 text-[var(--color-muted-text)]">
              StayCo{" "}
              {business.legalEntity ? (
                <>
                  is operated by{" "}
                  <strong className="font-semibold text-[var(--color-navy)]">
                    {business.legalEntity}
                  </strong>
                  , a company{" "}
                </>
              ) : (
                "is a platform "
              )}
              focused on staycation consulting, property development, operations, and hospitality
              solutions. Our practical understanding of properties and Guest expectations helps us
              build for both travellers and Property Owners.
            </p>
          </article>
        </div>

        <div className="border-y border-[var(--color-border)] py-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
            What we stand for
          </p>
          <h2 className="mt-3 max-w-2xl font-display text-4xl text-[var(--color-navy)]">
            Better stays begin with better information.
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {principles.map(([title, description], index) => (
              <article
                key={title}
                className="rounded-3xl border border-[var(--color-border)] bg-white p-4"
              >
                <span className="text-sm font-semibold text-[var(--color-amber)]">
                  0{index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[var(--color-navy)]">{title}</h3>
                <p className="mt-2 text-sm leading-7 text-[var(--color-muted-text)]">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="grid gap-6 py-6 md:grid-cols-2">
          <article className="rounded-[32px] border border-[var(--color-border)] bg-white p-5 sm:p-9">
            <h2 className="font-display text-4xl text-[var(--color-navy)]">For Guests</h2>
            <p className="mt-4 leading-8 text-[var(--color-muted-text)]">
              We help Guests find stays suited to family holidays, weekend getaways, celebrations,
              group trips, and peaceful escapes. Every listing is intended to offer clear
              information about the property, location, capacity, facilities, pricing, and
              applicable policies.
            </p>
          </article>
          <article className="rounded-[32px] border border-[var(--color-border)] bg-white p-5 sm:p-9">
            <h2 className="font-display text-4xl text-[var(--color-navy)]">For Property Owners</h2>
            <p className="mt-4 leading-8 text-[var(--color-muted-text)]">
              StayCo helps Property Owners bring their stays online and manage them professionally.
              From listing and booking management to pricing, Guest communication, and operational
              support, we aim to help Owners improve occupancy, service quality, and long-term
              business performance.
            </p>
          </article>
        </div>

        <div className="rounded-[36px] bg-[var(--color-surface)] p-5 sm:p-6">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
                Our vision
              </p>
              <p className="mt-3 text-lg leading-8 text-[var(--color-navy)]">
                To build a trusted Indian marketplace for distinctive stays where Guests can book
                confidently and Property Owners can grow sustainably.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
                Our mission
              </p>
              <p className="mt-3 text-lg leading-8 text-[var(--color-navy)]">
                To combine technology, transparent processes, and hospitality expertise to create
                memorable stay experiences for Guests and meaningful business opportunities for
                Property Owners.
              </p>
            </div>
          </div>
          <div className="mt-8 border-t border-[var(--color-border)] pt-8">
            <h2 className="font-display text-3xl text-[var(--color-navy)]">Creating memories</h2>
            <p className="mt-3 max-w-3xl leading-8 text-[var(--color-muted-text)]">
              A StayCo booking is not only about finding a place to sleep. It is about family time,
              celebrations, nature, relaxation, and experiences that people remember.
            </p>
            <p className="mt-5 font-semibold text-[var(--color-navy)]">
              StayCo: Creating Memories.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
