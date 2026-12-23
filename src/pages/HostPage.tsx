import { useAuth } from "@/features/auth/AuthProvider";
import { navigateToApplication } from "@/services/sessionService";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  Home,
  ShieldCheck,
  Sparkles,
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
    text: "Upload photos, set seasonal rates, specify house rules, and configure unit inventory.",
  },
  {
    number: "03",
    title: "Welcome discerning guests",
    text: "Once verified by our curation team, your stay goes live and begins receiving quality booking requests.",
  },
];

export function HostPage() {
  const { user, roles } = useAuth();
  const navigate = useNavigate();
  const canAccessHostPortal = roles.includes("owner") || roles.includes("supervisor");
  const startLink = "/pricing";
  const actionLabel = "Start hosting with StayCo";

  return (
    <div className="bg-slate-50 min-h-screen text-slate-900">
      {/* 1. Hero Section - Compact & Modern */}
      <section className="bg-[#1b2e4b] px-3.5 py-6 sm:px-6 sm:py-10 text-white">
        <div className="mx-auto max-w-5xl">
          <div className="grid overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xs lg:grid-cols-[1.2fr_0.8fr] shadow-lg">
            <div className="flex flex-col justify-center p-5 sm:p-8 lg:p-10">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-0.5 text-[11px] font-semibold text-amber-300 border border-amber-400/20 w-fit">
                <Sparkles className="h-3 w-3" />
                <span>StayCo Partner Network · 0% Booking Commission</span>
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-4xl text-white leading-tight font-display">
                Share your unique stay with the right guests.
              </h1>

              <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-300 max-w-lg">
                List your boutique villa, farmstay, cottage, or heritage retreat. Connect with
                families and travelers looking for thoughtfully managed escapes across India.
              </p>

              <div className="mt-5 flex flex-wrap gap-2.5 sm:items-center">
                <Link
                  to={startLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 active:scale-95"
                >
                  <span>{actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {user && canAccessHostPortal && (
                  <button
                    type="button"
                    onClick={() =>
                      void navigateToApplication("host", "/host/dashboard", (to) => navigate(to))
                    }
                    className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-white/20 active:scale-95 cursor-pointer"
                  >
                    Partner Dashboard
                  </button>
                )}
              </div>
            </div>

            {/* Compact Hero Image */}
            <div className="relative h-48 sm:h-56 lg:h-auto min-h-[200px] max-h-[320px] overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=800&q=80"
                alt="Bright private stay prepared for guests"
                className="h-full w-full object-cover"
                loading="eager"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1b2e4b]/80 via-transparent to-transparent lg:hidden" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Value Pillars - Tight Spacing & Compact Cards */}
      <section className="px-3.5 py-8 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-5xl">
          <div className="text-center max-w-xl mx-auto">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#9a5b16]">
              Why Host on StayCo
            </span>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900">
              Host worry-free. We’ve got your back.
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Built specifically for boutique home & property owners with zero hassle.
            </p>
          </div>

          <div className="mt-6 grid gap-3.5 sm:grid-cols-3">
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
                title: "Zero StayCo commission",
                desc: "Keep 100% of your booking revenue. Simple, predictable subscriptions with transparent settlements and no hidden cuts.",
              },
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.title}
                  className="rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs transition hover:shadow-xs"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900">{pillar.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{pillar.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Feature Checklist & Compact Image Showcase */}
      <section className="border-y border-slate-200/80 bg-white px-3.5 py-8 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-6 lg:grid-cols-2 lg:items-center">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-700">
                Partner Tooling
              </span>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
                Take full control of your hospitality business
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed">
                Everything you need to market your property with confidence, handle guest arrivals,
                and track finances in real-time.
              </p>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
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
                    className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/80 p-2 text-xs font-semibold text-slate-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Compact Showcase Image */}
            <div className="h-44 sm:h-56 lg:h-64 w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 shadow-xs relative">
              <img
                src="https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=700&q=80"
                alt="Luxury resort bedroom"
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. 3 Simple Steps */}
      <section className="px-3.5 py-8 sm:px-6 sm:py-10">
        <div className="mx-auto max-w-5xl">
          <div className="text-center max-w-lg mx-auto">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#9a5b16]">
              Simple Onboarding
            </span>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-slate-900">
              Simple to start, easy to manage
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Join hundreds of curated hosts across Goa, Maharashtra, Himachal, and Kerala.
            </p>
          </div>

          <div className="mt-6 grid gap-3.5 sm:grid-cols-3">
            {steps.map((step) => (
              <article
                key={step.number}
                className="relative rounded-xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs"
              >
                <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-700">
                  {step.number}
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{step.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Bottom CTA Banner - Compact */}
      <section className="bg-[#1b2e4b] px-3.5 py-8 sm:px-6 sm:py-10 text-white">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/20">
            Start Your Journey
          </span>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold">
            Your place has a story. Let guests discover it.
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs text-slate-300 leading-relaxed">
            Begin drafting your property details today. You can save your progress and return
            anytime before submitting for verification.
          </p>
          <div className="mt-5 flex justify-center">
            <Link
              to={startLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-6 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 active:scale-95"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default HostPage;
