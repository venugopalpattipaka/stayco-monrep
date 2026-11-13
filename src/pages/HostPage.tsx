import { useAuth } from "@/features/auth/AuthProvider";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  CheckCircle2,
  Coins,
  HeartHandshake,
  Home,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

const steps = [
  {
    number: "01",
    title: "Create your listing draft",
    text: "Tell us about your property, rooms, amenities, location, and the unique experience you offer.",
  },
  {
    number: "02",
    title: "Set your pricing & rules",
    text: "Upload high-res photos, set seasonal rates, specify house rules, and configure unit inventory.",
  },
  {
    number: "03",
    title: "Welcome discerning guests",
    text: "Once verified by our curation team, your stay goes live and begins receiving quality booking requests.",
  },
];

export function HostPage() {
  const { user } = useAuth();
  const startLink = user ? "/host/onboarding" : "/signup?redirect=/host/onboarding";
  const actionLabel = user ? "Add your property" : "Start hosting with StayCo";

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Hero Section */}
      <section className="bg-[#1b2e4b] px-4 py-12 text-white sm:px-6 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="grid overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xs lg:grid-cols-[1.1fr_0.9fr]">
            <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-16">
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/10 px-3.5 py-1 text-xs font-semibold text-amber-300 border border-amber-400/20 w-fit">
                <Sparkles className="h-3.5 w-3.5" />
                <span>StayCo Partner Network</span>
              </div>

              <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl lg:text-5xl text-white leading-tight">
                Share your unique stay with the right guests.
              </h1>

              <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
                List your boutique villa, farmstay, cottage, or heritage retreat. Connect with
                families and travelers looking for thoughtfully managed escapes across India.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to={startLink}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
                >
                  <span>{actionLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {user && (
                  <Link
                    to="/host/dashboard"
                    className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
                  >
                    Partner Dashboard
                  </Link>
                )}
              </div>
            </div>

            <div className="relative min-h-[300px] lg:min-h-full">
              <img
                src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=85"
                alt="Bright private stay prepared for guests"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1b2e4b]/80 via-transparent to-transparent lg:hidden" />
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Host worry-free. We’ve got your back.
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              Built specifically for boutique home & property owners with zero hassle.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Home,
                title: "Granular inventory controls",
                desc: "Manage entire properties or individual rooms, set seasonal prices, and block dates seamlessly from one workspace.",
              },
              {
                icon: HeartHandshake,
                title: "Curated guest community",
                desc: "Every guest profile is verified with identity checks and telephone confirmations to ensure respectful stays.",
              },
              {
                icon: ShieldCheck,
                title: "Direct & timely payouts",
                desc: "Earnings are deposited directly to your bank account after guest check-in, with transparent 8% fees and no hidden cuts.",
              },
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:shadow-md"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{pillar.title}</h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-500">
                    {pillar.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Feature Checklist */}
      <section className="border-y border-slate-200 bg-white px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                Partner Tooling
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Take full control of your hospitality business
              </h2>
              <p className="mt-3 text-xs sm:text-sm text-slate-500 leading-relaxed">
                Everything you need to market your property with confidence, handle guest arrivals,
                and track finances in real-time.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  "Multi-unit room inventory & rates",
                  "6-digit check-in verification codes",
                  "Monthly availability calendars",
                  "House rules & custom policies",
                  "Automated guest invoice generation",
                  "Downloadable tax & payout reports",
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-semibold text-slate-800"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-lg">
              <img
                src="https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80"
                alt="Luxury resort bedroom"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3 Simple Steps */}
      <section className="px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Simple to start, easy to manage
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              Join hundreds of curated hosts across Goa, Maharashtra, Himachal, and Kerala.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <article
                key={step.number}
                className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <span className="font-mono text-xs font-bold text-amber-600">{step.number}</span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-500">{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="bg-[#1b2e4b] px-4 py-16 text-white sm:px-6 sm:py-20">
        <div className="mx-auto max-w-4xl text-center">
          <span className="inline-flex rounded-full bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300 border border-amber-400/20">
            Start Your Journey
          </span>
          <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
            Your place has a story. Let guests discover it.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-xs sm:text-sm text-slate-300 leading-relaxed">
            Begin drafting your property details today. You can save your progress and return anytime
            before submitting for verification.
          </p>
          <div className="mt-8 flex justify-center">
            <Link
              to={startLink}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-7 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default HostPage;
