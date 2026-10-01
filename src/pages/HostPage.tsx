import { useAuth } from "@/features/auth/AuthProvider";
import { Link } from "react-router-dom";

const steps = [
  [
    "01",
    "Create your property",
    "Tell us about your stay, location, rooms, and the experience you offer.",
  ],
  [
    "02",
    "Add your details",
    "Upload photos, set pricing, add amenities, and share your house rules.",
  ],
  [
    "03",
    "Welcome your guests",
    "Once approved, guests can discover your property and request a stay.",
  ],
];

export function HostPage() {
  const { user } = useAuth();
  const startLink = user ? "/host/onboarding" : "/signup?redirect=/host/onboarding";
  const actionLabel = user ? "Add your property" : "Start hosting";
  return (
    <div className="bg-[var(--color-surface)]">
      <section className="bg-[var(--color-navy)] px-4 py-10 text-white sm:px-6 sm:py-16">
        <div className="mx-auto grid max-w-6xl overflow-hidden rounded-2xl bg-white/10 lg:grid-cols-[1fr_0.85fr]">
          <div className="p-6 sm:p-10 lg:p-14">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
              Host with StayCo
            </p>
            <h1 className="mt-4 max-w-xl font-display text-4xl leading-tight sm:text-6xl">
              Share your stay with the right guests.
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">
              List your villa, farmstay, cottage, or heritage home and reach guests looking for
              thoughtful places to stay.
            </p>
            <Link
              to={startLink}
              className="focus-ring mt-7 inline-flex rounded-md bg-[var(--color-amber)] px-6 py-3 text-sm font-semibold text-white"
            >
              {actionLabel}
            </Link>
          </div>
          <img
            src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85"
            alt="Bright private stay prepared for guests"
            className="min-h-[260px] w-full object-cover lg:min-h-full"
          />
        </div>
      </section>
      <section className="px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold text-[var(--color-navy)] sm:text-3xl">
            Host worry-free. We’ve got your back
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              [
                "Clear listing controls",
                "Manage your details, images, prices, availability, and house rules from one workspace.",
              ],
              [
                "Reach the right guests",
                "Showcase what makes your property special to guests planning meaningful stays.",
              ],
              [
                "Stay protected",
                "Keep your listing and booking settings clear while our team reviews each property.",
              ],
            ].map(([title, text]) => (
              <article
                key={title}
                className="rounded-xl border border-[var(--color-border)] bg-white p-5"
              >
                <span className="text-2xl text-[var(--color-amber)]">✦</span>
                <h3 className="mt-3 font-semibold text-[var(--color-navy)]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="bg-white px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold text-[var(--color-navy)] sm:text-3xl">
            Take control of your hosting
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
            Everything you need to present your property confidently and keep guest information up
            to date.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              "Update photos and property details",
              "Manage booking availability",
              "Edit house rules and policies",
              "Review guest and property information",
            ].map((item) => (
              <div
                key={item}
                className="rounded-xl bg-[var(--color-surface)] p-4 text-sm font-semibold text-[var(--color-navy)]"
              >
                ✓ <span className="ml-2">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-2xl font-bold text-[var(--color-navy)] sm:text-3xl">
            Simple to start and stay ahead
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {steps.map(([number, title, text]) => (
              <article key={number} className="border-t-2 border-[var(--color-amber)] pt-4">
                <p className="text-sm font-bold text-[var(--color-amber)]">{number}</p>
                <h3 className="mt-2 font-semibold text-[var(--color-navy)]">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="bg-[var(--color-navy)] px-4 py-10 text-white sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
              Built for thoughtful hosts
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-5xl">
              Your place has a story. Let guests find it.
            </h2>
            <p className="mt-4 text-sm leading-7 text-white/75">
              Start with the details you already know. You can save a draft and return whenever you
              are ready.
            </p>
            <Link
              to={startLink}
              className="focus-ring mt-6 inline-flex rounded-md bg-[var(--color-amber)] px-6 py-3 text-sm font-semibold text-white"
            >
              {actionLabel}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
