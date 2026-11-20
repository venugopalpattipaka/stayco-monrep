import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  SUBSCRIPTION_PLANS,
  PLAN_FEATURE_LABELS,
  calculateSubscriptionPricing,
} from "@/services/subscriptionPlans";
import { SubscriptionPlanId, BillingCycle } from "@/types/subscription";
import {
  Check,
  X,
  Sparkles,
  ShieldCheck,
  Zap,
  ArrowRight,
  HelpCircle,
  Building2,
  Calendar,
  Percent,
} from "lucide-react";

export function PricingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");

  const plans = [
    SUBSCRIPTION_PLANS.starter,
    SUBSCRIPTION_PLANS.growth,
    SUBSCRIPTION_PLANS.premium,
  ];

  const handleSelectPlan = (planId: SubscriptionPlanId) => {
    if (user) {
      navigate(`/host/subscription?plan=${planId}&cycle=${billingCycle}`);
    } else {
      navigate(`/signup?role=owner&plan=${planId}&cycle=${billingCycle}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-[#1b2e4b] px-4 py-20 text-white sm:px-6 lg:px-8">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />
        <div className="relative mx-auto max-w-5xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-emerald-300 backdrop-blur-xs">
            <Sparkles className="h-4 w-4" />
            <span>0% STAYCO BOOKING COMMISSION FOR ALL HOSTS</span>
          </div>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Keep 100% of Your Revenue.
            <br />
            <span className="text-amber-400">Fixed, Transparent Pricing.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300 sm:text-xl">
            Never pay percentage commissions on your bookings again. Choose a predictable monthly or annual plan tailored to your property portfolio.
          </p>

          {/* 60-Day Trial Callout */}
          <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/40 px-5 py-3 text-sm text-emerald-200 backdrop-blur-xs">
            <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>
              All new property registrations include an introductory <strong>60-Day Free Trial</strong> with full feature access. No payment needed upfront.
            </span>
          </div>

          {/* Billing Cycle Toggle */}
          <div className="mt-12 flex justify-center">
            <div className="relative flex rounded-2xl bg-slate-800/80 p-1.5 ring-1 ring-white/10">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`relative rounded-xl px-6 py-2.5 text-sm font-semibold transition ${
                  billingCycle === "monthly"
                    ? "bg-[#1b2e4b] text-white shadow-md ring-1 ring-white/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={`relative flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold transition ${
                  billingCycle === "annual"
                    ? "bg-emerald-600 text-white shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <span>Annual Billing</span>
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950 uppercase tracking-wider">
                  Save ~16%
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Plan Cards Grid */}
      <section className="relative -mt-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-3">
          {plans.map((plan) => {
            const isPopular = plan.id === "growth";
            const pricing = calculateSubscriptionPricing(plan.id, billingCycle);

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-3xl bg-white p-8 shadow-xl transition-all hover:shadow-2xl ${
                  isPopular
                    ? "ring-2 ring-emerald-500 scale-102 lg:-translate-y-2 z-10"
                    : "border border-slate-200"
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-4 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-md">
                    Most Popular Choice
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl font-bold text-slate-900">{plan.name}</h3>
                      <p className="mt-1 text-xs font-medium text-slate-500">{plan.description}</p>
                    </div>
                    <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                      Up to {plan.maximumUnits} {plan.maximumUnits === 1 ? "Unit" : "Units"}
                    </span>
                  </div>

                  {/* Price display */}
                  <div className="mt-6 border-b border-slate-100 pb-6">
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold tracking-tight text-slate-900">
                        ₹{pricing.baseAmount.toLocaleString("en-IN")}
                      </span>
                      <span className="text-sm font-semibold text-slate-500">
                        /{billingCycle === "annual" ? "year" : "month"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      ₹{pricing.taxAmount.toLocaleString("en-IN")} GST (18%) · Total: ₹
                      {pricing.totalAmount.toLocaleString("en-IN")} incl. taxes
                    </p>
                    {billingCycle === "annual" && (
                      <p className="mt-2 text-xs font-semibold text-emerald-600">
                        Effective ₹{pricing.effectiveMonthlyRate.toLocaleString("en-IN")}/month (~16% discount)
                      </p>
                    )}
                  </div>

                  {/* Highlighted Benefits */}
                  <ul className="mt-6 space-y-3.5 text-sm">
                    <li className="flex items-center gap-3 font-semibold text-emerald-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </div>
                      <span>0% StayCo Commission</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>
                        Max <strong>{plan.maximumUnits}</strong> bookable {plan.maximumUnits === 1 ? "unit" : "units"}
                      </span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>Unlimited confirmed bookings</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>Calendar & Availability controls</span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>
                        {plan.features.advancedPricing
                          ? "Advanced Dynamic Pricing Overrides"
                          : "Standard Rate Management"}
                      </span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>
                        WhatsApp:{" "}
                        {plan.features.whatsappAutomation === "extended"
                          ? "Extended Instant Alerts"
                          : plan.features.whatsappAutomation === "limited"
                            ? "Standard Alerts"
                            : "Optional Add-on"}
                      </span>
                    </li>
                    <li className="flex items-center gap-3 text-slate-700">
                      <div className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        <Check className="h-3.5 w-3.5" />
                      </div>
                      <span>
                        Guest CRM:{" "}
                        {plan.features.guestCRM === "advanced"
                          ? "Full History & Profiles"
                          : plan.features.guestCRM === "basic"
                            ? "Basic Contact Directory"
                            : "Not included"}
                      </span>
                    </li>
                    {plan.features.dedicatedSupport && (
                      <li className="flex items-center gap-3 font-semibold text-amber-700">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                          <Check className="h-3.5 w-3.5" />
                        </div>
                        <span>Dedicated Account Manager & Reviews</span>
                      </li>
                    )}
                  </ul>
                </div>

                <div className="mt-8 pt-4">
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan.id)}
                    className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold transition shadow-sm cursor-pointer active:scale-98 ${
                      isPopular
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-[#1b2e4b] text-white hover:bg-slate-800"
                    }`}
                  >
                    <span>Start 60-Day Free Trial</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <p className="mt-2 text-center text-[11px] text-slate-400">
                    No credit card charged today. Switch or cancel anytime.
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature Comparison Matrix */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
            Compare Plan Capabilities
          </h2>
          <p className="mt-3 text-base text-slate-500">
            A comprehensive matrix of host tools and platform capabilities included in each tier.
          </p>
        </div>

        <div className="mt-12 overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-bold text-slate-700 uppercase tracking-wider">
                <th className="py-4 px-6">Feature</th>
                <th className="py-4 px-6 text-center">Starter</th>
                <th className="py-4 px-6 text-center bg-emerald-50/50 text-emerald-800">Growth</th>
                <th className="py-4 px-6 text-center">Premium</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">StayCo Booking Commission</td>
                <td className="py-4 px-6 text-center font-bold text-emerald-600">0%</td>
                <td className="py-4 px-6 text-center font-bold text-emerald-600 bg-emerald-50/30">0%</td>
                <td className="py-4 px-6 text-center font-bold text-emerald-600">0%</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Bookable Units Included</td>
                <td className="py-4 px-6 text-center font-bold text-slate-800">1 Unit</td>
                <td className="py-4 px-6 text-center font-bold text-emerald-800 bg-emerald-50/30">Up to 5 Units</td>
                <td className="py-4 px-6 text-center font-bold text-slate-800">Up to 15 Units</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Unlimited Confirmed Bookings</td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
                <td className="py-4 px-6 text-center text-emerald-600 bg-emerald-50/30"><Check className="mx-auto h-5 w-5" /></td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Availability & Rate Calendar</td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
                <td className="py-4 px-6 text-center text-emerald-600 bg-emerald-50/30"><Check className="mx-auto h-5 w-5" /></td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Pricing Overrides & Minimum Stay Rules</td>
                <td className="py-4 px-6 text-center text-slate-600">Basic</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Advanced</td>
                <td className="py-4 px-6 text-center font-semibold text-slate-800">Advanced</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Booking Notifications</td>
                <td className="py-4 px-6 text-center text-slate-600">Basic</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Advanced</td>
                <td className="py-4 px-6 text-center font-semibold text-slate-800">Advanced</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">WhatsApp Automation</td>
                <td className="py-4 px-6 text-center text-slate-400">Add-on</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Limited</td>
                <td className="py-4 px-6 text-center font-semibold text-slate-800">Extended</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Revenue Analytics</td>
                <td className="py-4 px-6 text-center text-slate-600">Basic</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Advanced</td>
                <td className="py-4 px-6 text-center font-semibold text-slate-800">Advanced</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Guest CRM & History</td>
                <td className="py-4 px-6 text-center text-slate-300">—</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Basic</td>
                <td className="py-4 px-6 text-center font-semibold text-slate-800">Advanced</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Marketing & Coupon Tools</td>
                <td className="py-4 px-6 text-center text-slate-300">—</td>
                <td className="py-4 px-6 text-center text-emerald-600 bg-emerald-50/30"><Check className="mx-auto h-5 w-5" /></td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Promotional Placement</td>
                <td className="py-4 px-6 text-center text-slate-600">Standard</td>
                <td className="py-4 px-6 text-center font-semibold text-emerald-800 bg-emerald-50/30">Eligible</td>
                <td className="py-4 px-6 text-center font-semibold text-amber-600">Priority Eligible</td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Multi-Property Management</td>
                <td className="py-4 px-6 text-center text-slate-300">—</td>
                <td className="py-4 px-6 text-center text-slate-500 bg-emerald-50/30">Add-on</td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Dedicated Account Manager</td>
                <td className="py-4 px-6 text-center text-slate-300">—</td>
                <td className="py-4 px-6 text-center text-slate-300 bg-emerald-50/30">—</td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
              <tr>
                <td className="py-4 px-6 font-semibold text-slate-900">Monthly Performance Review</td>
                <td className="py-4 px-6 text-center text-slate-300">—</td>
                <td className="py-4 px-6 text-center text-slate-300 bg-emerald-50/30">—</td>
                <td className="py-4 px-6 text-center text-emerald-600"><Check className="mx-auto h-5 w-5" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Commercial Policy Disclaimers */}
      <section className="bg-slate-100 py-12 px-4 sm:px-6 lg:px-8 border-t border-slate-200">
        <div className="mx-auto max-w-4xl space-y-4 text-xs text-slate-600">
          <h4 className="text-sm font-bold text-slate-900">Commercial & Tax Policies</h4>
          <p>
            1. <strong>Taxes:</strong> All subscription plan prices are quoted in Indian Rupees (INR) and exclude applicable 18% Goods and Services Tax (GST). Appropriate GST invoices are issued upon successful transaction completion.
          </p>
          <p>
            2. <strong>0% Commission Policy:</strong> StayCo charges zero percent (0%) booking commission on room revenue for hosts active under an active trial or paid subscription plan. Third-party payment gateway transaction charges and optional messaging add-ons are processed separately.
          </p>
          <p>
            3. <strong>60-Day Trial Policy:</strong> New property registrations receive a complimentary 60-day trial period with full operational capabilities. Upon trial expiry without renewal, existing confirmed bookings remain fully honored and manageable, while new reservations and search visibility are paused.
          </p>
        </div>
      </section>
    </div>
  );
}

export default PricingPage;
