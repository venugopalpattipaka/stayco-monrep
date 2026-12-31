import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import {
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPricing,
} from "@/services/subscriptionPlans";
import {
  getHostSubscription,
  getHostSubscriptionPayments,
  calculateDaysRemaining,
  isSubscriptionActive,
  createSubscriptionCheckoutOrder,
  verifySubscriptionPayment,
  cancelSubscription,
} from "@/services/subscriptionService";
import {
  HostSubscriptionDocument,
  SubscriptionPaymentDocument,
  SubscriptionPlanId,
  BillingCycle,
} from "@/types/subscription";
import { listOwnerProperties } from "@/services/ownerService";
import {
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  Building,
  RefreshCw,
  FileText,
  IndianRupee,
  Calendar,
  X,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { launchRazorpayCheckout, preloadRazorpaySdk } from "@/platform";

export function HostSubscriptionPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<HostSubscriptionDocument | null>(null);
  const [payments, setPayments] = useState<SubscriptionPaymentDocument[]>([]);
  const [totalUnits, setTotalUnits] = useState(0);
  const [propertyCount, setPropertyCount] = useState(0);

  // Upgrade / Checkout Modal state
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>("growth");
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>("annual");
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false);

  // Cancel Modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);

  // Preload Razorpay web SDK on browsers (no-op on native mobile)
  useEffect(() => {
    void preloadRazorpaySdk().catch(() => undefined);
  }, []);

  // Fetch host subscription, properties & billing history
  const loadHostData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [subData, payData, properties] = await Promise.all([
        getHostSubscription(user.uid),
        getHostSubscriptionPayments(user.uid),
        listOwnerProperties(user.uid),
      ]);

      setSubscription(subData);
      setPayments(payData);
      setPropertyCount(properties.length);

      // Calculate total units active
      const units = properties.reduce((total: number, p: any) => {
        if (p.units && p.units.length > 0) {
          return (
            total +
            p.units.reduce((uSum: number, u: any) => uSum + Math.max(1, u.quantity || 1), 0)
          );
        }
        return total + 1;
      }, 0);
      setTotalUnits(units);
    } catch (err) {
      console.error("Failed to load subscription data", err);
      toast.error("Failed to load subscription status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHostData();
  }, [user]);

  // Handle URL query parameters for direct plan checkout e.g. /host/subscription?plan=growth&cycle=annual
  useEffect(() => {
    const planParam = searchParams.get("plan") as SubscriptionPlanId;
    const cycleParam = (searchParams.get("cycle") || searchParams.get("billing")) as BillingCycle;
    if (planParam && ["starter", "growth", "premium"].includes(planParam)) {
      setSelectedPlanId(planParam);
      if (cycleParam && ["monthly", "annual"].includes(cycleParam)) {
        setSelectedCycle(cycleParam);
      }
      setShowCheckoutModal(true);
    }
  }, [searchParams]);

  const formatSubscriptionDate = (value: unknown, fallback?: unknown): string => {
    const raw = value ?? fallback;
    if (!raw) return "—";
    let date: Date;
    if (typeof (raw as { toDate?: () => Date }).toDate === "function") {
      date = (raw as { toDate: () => Date }).toDate();
    } else if (typeof (raw as { seconds?: number }).seconds === "number") {
      date = new Date((raw as { seconds: number }).seconds * 1000);
    } else {
      date = new Date(raw as string | number | Date);
    }
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const closeCheckoutModal = () => {
    setShowCheckoutModal(false);
    if (searchParams.has("plan") || searchParams.has("cycle") || searchParams.has("billing")) {
      navigate("/host/subscription", { replace: true });
    }
  };

  // Current active plan metadata (align default trial fallback to Growth plan to match Dashboard)
  const currentPlan = subscription
    ? SUBSCRIPTION_PLANS[subscription.planId]
    : SUBSCRIPTION_PLANS.growth;
  const activeCycle: BillingCycle = subscription?.billingCycle === "annual" ? "annual" : "monthly";
  const isPlanActive = subscription ? isSubscriptionActive(subscription.status) : false;
  const isTrial = !subscription || subscription.status === "trialing";
  const daysLeft = subscription ? calculateDaysRemaining(subscription) : 60;
  const maxUnits = currentPlan.maximumUnits;
  const unitUsagePercent = Math.min(100, Math.round((totalUnits / maxUnits) * 100));

  // Handle Razorpay Checkout
  const handleInitiatePayment = async () => {
    if (!user) {
      toast.error("Please login to proceed with payment.");
      return;
    }

    setIsProcessingCheckout(true);
    try {
      const orderData = await createSubscriptionCheckoutOrder(
        user.uid,
        selectedPlanId,
        selectedCycle
      );

      const response = await launchRazorpayCheckout({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "StayCo Subscriptions",
        description: `${SUBSCRIPTION_PLANS[selectedPlanId].name} Plan (${selectedCycle})`,
        orderId: orderData.orderId,
        prefill: {
          name: user.displayName || "Property Host",
          email: user.email || "",
        },
        theme: {
          color: "#059669",
        },
      });

      toast.loading("Verifying payment...", { id: "verify-sub" });
      const verifyResult = await verifySubscriptionPayment({
        razorpayOrderId: response.razorpay_order_id || orderData.orderId,
        razorpayPaymentId: response.razorpay_payment_id,
        razorpaySignature: response.razorpay_signature,
      });

      if (verifyResult.success) {
        toast.success("Subscription activated successfully!", { id: "verify-sub" });
        closeCheckoutModal();
        void loadHostData();
      } else {
        toast.error(verifyResult.message || "Payment verification failed.", {
          id: "verify-sub",
        });
      }
    } catch (err: any) {
      const msg = err?.message || "Could not complete checkout.";
      if (!msg.toLowerCase().includes("cancelled")) {
        console.error("Subscription checkout error", err);
        toast.error(msg, { id: "verify-sub" });
      }
    } finally {
      setIsProcessingCheckout(false);
    }
  };

  // Handle Cancel Subscription
  const handleConfirmCancel = async () => {
    if (!subscription) return;
    setIsCanceling(true);
    try {
      const result = await cancelSubscription(subscription.id, "Host requested cancellation from dashboard");
      if (result.success) {
        toast.success(
          result.message ||
            "Subscription cancellation scheduled. Your plan will remain active until the end of the current billing period.",
        );
        setShowCancelModal(false);
        void loadHostData();
      } else {
        toast.error(result.message || "Failed to schedule subscription cancellation.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to schedule cancellation.");
    } finally {
      setIsCanceling(false);
    }
  };

  if (loading) {
    return (
      <OwnerShell title="Subscription & Billing">
        <div className="flex h-64 items-center justify-center">
          <RefreshCw className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell
      title="Subscription & Billing"
      subtitle="Manage your StayCo host subscription, inventory units allowance, and tax invoices."
    >
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Urgent Expiration Alert Banner */}
        {daysLeft <= 7 && daysLeft > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-amber-900">
                  {isTrial ? "Trial Expiring Soon" : "Subscription Renewal Due"}
                </h4>
                <p className="text-xs text-amber-800">
                  You have <strong>{daysLeft} days remaining</strong>. Subscribe or renew now to ensure your listings stay live and bookable on StayCo. Confirmed bookings will always remain safe.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCheckoutModal(true)}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition cursor-pointer shrink-0"
            >
              Subscribe Now
            </button>
          </div>
        )}

        {/* Expired Alert Banner */}
        {daysLeft <= 0 && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-rose-600 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-rose-900">Subscription Expired</h4>
                <p className="text-xs text-rose-800">
                  Your trial or subscription has expired. New bookings and search visibility are currently paused. Subscribe now to instantly restore full platform listing.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCheckoutModal(true)}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700 transition cursor-pointer shrink-0"
            >
              Reactivate Account
            </button>
          </div>
        )}

        {/* Top 3 Metric Cards */}
        <div className="grid gap-5 md:grid-cols-3">
          {/* Card 1: Current Plan */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Current Plan
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                    isTrial
                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                      : isPlanActive
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {subscription ? subscription.status.replace("_", " ") : "60-Day Trial"}
                </span>
              </div>
              <h3 className="mt-3 text-2xl font-extrabold text-slate-900">
                {currentPlan.name} Tier
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {activeCycle === "annual" ? "Annual Billing" : "Monthly Billing"} · ₹
                {activeCycle === "annual"
                  ? currentPlan.annualPrice.toLocaleString("en-IN")
                  : currentPlan.monthlyPrice.toLocaleString("en-IN")}
                /cycle (+18% GST)
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowCheckoutModal(true)}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition cursor-pointer"
              >
                Change Plan →
              </button>
            </div>
          </div>

          {/* Card 2: Expiration / Renewal Timeline */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {isTrial ? "Trial Period" : "Next Renewal"}
                </span>
                <Clock className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{daysLeft}</span>
                <span className="text-xs font-semibold text-slate-500">days remaining</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {isTrial
                  ? `Trial concludes on ${new Date(subscription?.trialEnd || Date.now() + 60 * 86400000).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}`
                  : `Next billing date: ${new Date(subscription?.currentPeriodEnd || Date.now()).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}`}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {subscription?.cancelAtPeriodEnd
                  ? "Cancellation scheduled at cycle end"
                  : "Auto-renews seamlessly"}
              </span>
              {isPlanActive && !subscription?.cancelAtPeriodEnd && !isTrial && (
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-800 transition cursor-pointer"
                >
                  Cancel Plan
                </button>
              )}
            </div>
          </div>

          {/* Card 3: Unit Allocation Meter */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Bookable Units
                </span>
                <Building className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{totalUnits}</span>
                <span className="text-xs font-semibold text-slate-500">
                  of {maxUnits} allowed units
                </span>
              </div>
              <div className="mt-3 w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    unitUsagePercent >= 100
                      ? "bg-rose-500"
                      : unitUsagePercent >= 80
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min(100, unitUsagePercent)}%` }}
                />
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Across {propertyCount} {propertyCount === 1 ? "listing" : "listings"}
              </span>
              {totalUnits >= maxUnits && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlanId("premium");
                    setShowCheckoutModal(true);
                  }}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-800 transition cursor-pointer"
                >
                  Increase Capacity →
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Feature Entitlements Breakdown for Current Plan */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs">
          <h3 className="text-lg font-bold text-slate-900">Your Plan Entitlements</h3>
          <p className="text-xs text-slate-500 mt-1">
            Active platform tools and features unlocked for your StayCo host account.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <span className="text-xs text-slate-400 font-semibold">Bookings Allowance</span>
              <p className="mt-1 text-sm font-bold text-slate-900">Unlimited Bookings</p>
              <span className="text-[11px] text-slate-500">No volume caps</span>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <span className="text-xs text-slate-400 font-semibold">Dynamic Pricing</span>
              <p className="mt-1 text-sm font-bold text-slate-900 capitalize">
                {currentPlan.features.advancedPricing ? "Advanced" : "Basic"} Rules
              </p>
              <span className="text-[11px] text-slate-500">Custom date rates & minimum stays</span>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
              <span className="text-xs text-slate-400 font-semibold">WhatsApp Automation</span>
              <p className="mt-1 text-sm font-bold text-slate-900 capitalize">
                {currentPlan.features.whatsappAutomation.replace(/_/g, " ")}
              </p>
              <span className="text-[11px] text-slate-500">Instant reservation notifications</span>
            </div>
          </div>
        </div>

        {/* Billing & Tax Invoices Table */}
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Billing History & GST Invoices</h3>
              <p className="text-xs text-slate-500 mt-1">
                Official tax invoices and transaction records for your subscription cycles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadHostData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="mt-6 overflow-x-auto">
            {payments.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                <FileText className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No payment records yet</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  You are currently on the complimentary 60-day trial period.
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-bold text-slate-400 uppercase tracking-wider">
                    <th className="pb-3 px-4">Invoice #</th>
                    <th className="pb-3 px-4">Date</th>
                    <th className="pb-3 px-4">Plan / Cycle</th>
                    <th className="pb-3 px-4">Base Amount</th>
                    <th className="pb-3 px-4">GST (18%)</th>
                    <th className="pb-3 px-4">Total Paid</th>
                    <th className="pb-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {p.invoiceNumber || p.id.slice(0, 12)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {formatSubscriptionDate(p.paidAt, p.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 capitalize">
                        {p.planId} ({p.billingCycle})
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        ₹{Number(p.amount || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        ₹{Number(p.taxAmount || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        ₹{Number(p.totalAmount ?? (Number(p.amount || 0) + Number(p.taxAmount || 0))).toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold capitalize ${
                            ["paid", "captured"].includes(String(p.status))
                              ? "bg-emerald-50 text-emerald-700"
                              : ["created", "pending"].includes(String(p.status))
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Plan Checkout & Upgrade Modal */}
      {showCheckoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-white p-5 sm:p-8 shadow-2xl">
            <button
              type="button"
              onClick={closeCheckoutModal}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="text-xl font-bold text-slate-900">Choose Your Subscription Plan</h3>
            <p className="mt-1 text-xs text-slate-500">
              Manage your StayCo listing tier and bookable unit capacity.
            </p>

            {/* Cycle Selector */}
            <div className="mt-6 flex justify-center">
              <div className="flex rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSelectedCycle("monthly")}
                  className={`rounded-xl px-5 py-2 text-xs font-bold transition ${
                    selectedCycle === "monthly"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCycle("annual")}
                  className={`flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold transition ${
                    selectedCycle === "annual"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  <span>Annual</span>
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-extrabold text-slate-950 uppercase">
                    Save ~16%
                  </span>
                </button>
              </div>
            </div>

            {/* Plan Options Grid */}
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {(["starter", "growth", "premium"] as SubscriptionPlanId[]).map((planKey) => {
                const plan = SUBSCRIPTION_PLANS[planKey];
                const pricing = calculateSubscriptionPricing(planKey, selectedCycle);
                const isSelected = selectedPlanId === planKey;

                return (
                  <button
                    key={planKey}
                    type="button"
                    onClick={() => setSelectedPlanId(planKey)}
                    className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{plan.name}</span>
                      {isSelected && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      Up to {plan.maximumUnits} {plan.maximumUnits === 1 ? "unit" : "units"}
                    </span>
                    <div className="mt-3">
                      <div className="flex items-baseline gap-1 flex-wrap">
                        <span className="text-lg font-extrabold text-slate-900">
                          ₹{pricing.totalAmount.toLocaleString("en-IN")}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          /{selectedCycle === "annual" ? "yr" : "mo"}
                        </span>
                      </div>
                      <span className="text-[10px] text-emerald-700 font-bold">
                        incl. 18% GST (Base: ₹{pricing.baseAmount.toLocaleString("en-IN")})
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Order Price Summary */}
            {(() => {
              const pricing = calculateSubscriptionPricing(selectedPlanId, selectedCycle);
              return (
                <div className="mt-6 rounded-2xl bg-slate-50 p-4 border border-slate-200/80 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {SUBSCRIPTION_PLANS[selectedPlanId].name} Plan ({selectedCycle})
                    </span>
                    <span>₹{pricing.baseAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST (18%)</span>
                    <span>₹{pricing.taxAmount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm text-slate-900">
                    <span>Total Amount Payable</span>
                    <span>₹{pricing.totalAmount.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              );
            })()}

            {/* Security Note & Checkout Button */}
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                disabled={isProcessingCheckout}
                onClick={handleInitiatePayment}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md hover:bg-emerald-700 transition disabled:opacity-50 cursor-pointer"
              >
                {isProcessingCheckout ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Preparing Secure Checkout...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4" />
                    <span>Proceed to Razorpay Payment</span>
                  </>
                )}
              </button>
              <p className="text-center text-[11px] text-slate-400 flex items-center justify-center gap-1">
                <Lock className="h-3 w-3" />
                <span>Secured 256-bit encrypted Razorpay payment gateway</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Subscription Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Cancel Subscription Renewal?</h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Your subscription will remain active until the end of your current billing period (
              <strong>
                {new Date(subscription?.currentPeriodEnd || Date.now()).toLocaleDateString("en-IN")}
              </strong>
              ).
            </p>
            <div className="mt-4 rounded-2xl bg-emerald-50 p-3 text-xs text-emerald-800">
              ✓ All confirmed guest bookings will remain completely intact and honored.
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Keep Subscription
              </button>
              <button
                type="button"
                disabled={isCanceling}
                onClick={handleConfirmCancel}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isCanceling ? "Canceling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </OwnerShell>
  );
}

export default HostSubscriptionPage;
