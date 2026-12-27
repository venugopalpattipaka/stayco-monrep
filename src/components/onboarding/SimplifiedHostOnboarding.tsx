import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { PhoneOtpVerifier } from "@/components/PhoneOtpVerifier";
import {
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  countTrimmedDescriptionChars,
  validatePropertyDescription,
} from "../../../functions/src/domain/propertyValidation";
import {
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPricing,
} from "@/services/subscriptionPlans";
import { SubscriptionPlanId, BillingCycle } from "@/types/subscription";
import {
  saveOwnerApplicationDraft,
  applyForOwner,
  listOwnerApplications,
} from "@/services/ownerService";
import {
  sendEmailOtp,
  verifyEmailOtp,
  signInWithGoogle,
} from "@/services/authService";
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Building,
  Home,
  Sparkles,
  ShieldCheck,
  Upload,
  Calendar,
  Clock,
  CheckCircle2,
  Lock,
  Save,
  HelpCircle,
  IndianRupee,
  Phone,
  Mail,
  User,
  Image as ImageIcon,
} from "lucide-react";
import { toast } from "sonner";

export type OnboardingData = {
  // Step 1: Account
  fullName: string;
  mobile: string;
  email: string;

  // Step 2: Plan
  planId: SubscriptionPlanId;
  billingCycle: BillingCycle;

  // Step 3: Property Details
  propertyName: string;
  propertyType: "Villa" | "Farmstay" | "Resort" | "Cottage" | "Homestay";
  city: string;
  locality: string;
  address: string;
  unitStructure: "entire" | "units";
  contactPhone: string;
  coverPhotoUrl: string;
  description: string;
};

const STORAGE_KEY = "stayco_host_onboarding_draft";

const PROPERTY_TYPES = [
  { id: "Villa", label: "Villa", icon: "🏡", desc: "Private pool villas and luxury estates" },
  { id: "Farmstay", label: "Farmstay", icon: "🌾", desc: "Nature farm retreats & plantations" },
  { id: "Resort", label: "Resort", icon: "🏨", desc: "Boutique hospitality resorts" },
  { id: "Cottage", label: "Cottage", icon: "🛖", desc: "Cozy scenic cabins and cottages" },
  { id: "Homestay", label: "Homestay", icon: "🏠", desc: "Warm residential & heritage stays" },
] as const;

export function SimplifiedHostOnboarding() {
  const { user, roles, isConfigured, profileData, verifiedPhones } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Wizard Step (1, 2, 3, or 4 for submitted success)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);

  // Form State with persistence
  const [formData, setFormData] = useState<OnboardingData>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // ignore JSON parse error
      }
    }
    return {
      fullName: "",
      mobile: "",
      email: "",
      planId: (searchParams.get("plan") as SubscriptionPlanId) || "growth",
      billingCycle: (searchParams.get("cycle") as BillingCycle) || "monthly",
      propertyName: "",
      propertyType: "Farmstay",
      city: "",
      locality: "",
      address: "",
      unitStructure: "entire",
      contactPhone: "",
      coverPhotoUrl: "",
      description: "",
    };
  });

  // Pre-fill user data if already signed in as guest
  useEffect(() => {
    if (user) {
      const knownPhone = profileData?.mobileNumber || user.phoneNumber || "";
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || profileData?.displayName || user.displayName || "",
        email: prev.email || user.email || "",
        mobile: prev.mobile || knownPhone,
        contactPhone: prev.contactPhone || knownPhone || prev.mobile || "",
      }));
      // If already signed in, advance to Step 2 if on Step 1
      if (currentStep === 1 && !searchParams.get("step")) {
        setCurrentStep(2);
      }
    }
  }, [user]);

  // URL query parameter synchronization
  useEffect(() => {
    const stepParam = searchParams.get("step");
    if (stepParam && ["1", "2", "3"].includes(stepParam)) {
      setCurrentStep(parseInt(stepParam, 10) as 1 | 2 | 3);
    }
    const planParam = searchParams.get("plan") as SubscriptionPlanId;
    if (planParam && ["starter", "growth", "premium"].includes(planParam)) {
      setFormData((prev) => ({ ...prev, planId: planParam }));
    }
    const cycleParam = searchParams.get("cycle") as BillingCycle;
    if (cycleParam && ["monthly", "annual"].includes(cycleParam)) {
      setFormData((prev) => ({ ...prev, billingCycle: cycleParam }));
    }
  }, [searchParams]);

  // Auto-save draft to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(formData));
  }, [formData]);

  // Auth UI state for Step 1
  const [authEmail, setAuthEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Handle Step 1 Email OTP Sign In / Sign Up
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim()) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setIsAuthenticating(true);
    try {
      await sendEmailOtp(authEmail);
      setOtpSent(true);
      toast.success("Verification code sent to your email.");
    } catch (err: any) {
      toast.error(err.message || "Failed to send verification code.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      toast.error("Please enter the verification code.");
      return;
    }
    setIsAuthenticating(true);
    try {
      const res = await verifyEmailOtp(authEmail, otpCode);
      if (res.user) {
        toast.success("Account verified successfully!");
        setCurrentStep(2);
      } else {
        toast.error("Invalid verification code.");
      }
    } catch (err: any) {
      toast.error(err.message || "Verification failed.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsAuthenticating(true);
    try {
      await signInWithGoogle();
      toast.success("Signed in with Google!");
      setCurrentStep(2);
    } catch (err: any) {
      toast.error(err.message || "Google sign-in failed.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  // Handle Save & Continue Later
  const handleSaveAndContinueLater = async () => {
    if (!user) {
      toast.info("Your draft is saved locally on this browser. Sign in to sync across devices.");
      return;
    }
    setIsSavingDraft(true);
    try {
      await saveOwnerApplicationDraft(user.uid, {
        name: formData.propertyName || "Untitled Property Draft",
        category: formData.propertyType,
        city: formData.city,
        locality: formData.locality,
        address: formData.address,
        unitStructure: formData.unitStructure,
        contactPhone: formData.contactPhone || formData.mobile,
        coverPhotoUrl: formData.coverPhotoUrl,
        description: formData.description,
        selectedPlanId: formData.planId,
        billingCycle: formData.billingCycle,
        currentStep,
      });
      toast.success("Draft saved! You can resume anytime from your dashboard.");
    } catch (err: any) {
      toast.error(err.message || "Could not save draft to cloud.");
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Handle Final Submission for Verification
  const handleSubmitForVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in or complete Step 1 before submitting.");
      setCurrentStep(1);
      return;
    }

    if (!formData.propertyName.trim()) {
      toast.error("Property name is required.");
      return;
    }
    if (!formData.city.trim() || !formData.address.trim()) {
      toast.error("City and address are required.");
      return;
    }
    const descriptionError = validatePropertyDescription(formData.description);
    if (descriptionError) {
      toast.error(descriptionError);
      return;
    }

    setIsSubmitting(true);
    try {
      const propertyProfile = {
        name: formData.propertyName,
        category: formData.propertyType,
        city: formData.city,
        locality: formData.locality,
        address: formData.address,
        hasMultipleUnits: formData.unitStructure === "units",
        contactPhone: formData.contactPhone || formData.mobile,
        coverPhotoUrl: formData.coverPhotoUrl,
        description: formData.description.trim(),
        selectedPlanId: formData.planId,
        billingCycle: formData.billingCycle,
        pricingModel: "0_commission_subscription",
        status: "pending_verification",
      };

      await applyForOwner(
        user.uid,
        `Host onboarding application for ${formData.propertyName}. Plan: ${formData.planId} (${formData.billingCycle}).`,
        propertyProfile
      );

      // Clear local draft upon submission
      localStorage.removeItem(STORAGE_KEY);

      toast.success("Property submitted for curation verification!");
      setCurrentStep(4);
    } catch (err: any) {
      console.error("Submission error", err);
      toast.error(err.message || "Failed to submit property application.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2 Pricing Calculation
  const selectedPlan = SUBSCRIPTION_PLANS[formData.planId];
  const pricing = calculateSubscriptionPricing(formData.planId, formData.billingCycle);

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link to="/" className="inline-block">
            <span className="font-extrabold text-2xl tracking-tight text-[#1b2e4b]">
              Stay<span className="text-amber-500">Co</span>
            </span>
          </Link>
          <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>60-Day Free Trial · 0% Booking Commission · One Simple Subscription</span>
          </div>
        </div>

        {/* 3-Step Visual Progress Bar */}
        {currentStep <= 3 && (
          <div className="mb-10">
            <div className="flex items-center justify-between max-w-xl mx-auto relative">
              {/* Connector line */}
              <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-200 -translate-y-1/2 z-0" />
              <div
                className="absolute top-1/2 left-0 h-0.5 bg-emerald-600 -translate-y-1/2 z-0 transition-all duration-300"
                style={{ width: currentStep === 1 ? "0%" : currentStep === 2 ? "50%" : "100%" }}
              />

              {/* Step 1 Node */}
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className={`relative z-10 flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer`}
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition ${
                    currentStep > 1
                      ? "bg-emerald-600 text-white"
                      : currentStep === 1
                        ? "bg-[#1b2e4b] text-white ring-4 ring-blue-100"
                        : "bg-white text-slate-400 border border-slate-300"
                  }`}
                >
                  {currentStep > 1 ? <Check className="h-4 w-4 stroke-[3]" /> : "1"}
                </div>
                <span className="text-xs font-bold text-slate-700 hidden sm:block">1. Account</span>
              </button>

              {/* Step 2 Node */}
              <button
                type="button"
                onClick={() => (user ? setCurrentStep(2) : setCurrentStep(1))}
                className={`relative z-10 flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer`}
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition ${
                    currentStep > 2
                      ? "bg-emerald-600 text-white"
                      : currentStep === 2
                        ? "bg-[#1b2e4b] text-white ring-4 ring-blue-100"
                        : "bg-white text-slate-400 border border-slate-300"
                  }`}
                >
                  {currentStep > 2 ? <Check className="h-4 w-4 stroke-[3]" /> : "2"}
                </div>
                <span className="text-xs font-bold text-slate-700 hidden sm:block">2. Choose Plan</span>
              </button>

              {/* Step 3 Node */}
              <button
                type="button"
                onClick={() => (user ? setCurrentStep(3) : setCurrentStep(1))}
                className={`relative z-10 flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer`}
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold transition ${
                    currentStep === 3
                      ? "bg-[#1b2e4b] text-white ring-4 ring-blue-100"
                      : "bg-white text-slate-400 border border-slate-300"
                  }`}
                >
                  3
                </div>
                <span className="text-xs font-bold text-slate-700 hidden sm:block">3. Property Details</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 1: CREATE OR UPGRADE ACCOUNT */}
        {currentStep === 1 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm max-w-xl mx-auto">
            <div className="text-center">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Step 1 of 3</span>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Welcome to StayCo
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-500">
                Create your free host account or upgrade your existing guest profile.
              </p>
            </div>

            {/* Recognized Existing User Banner */}
            {user ? (
              <div className="mt-8 space-y-6">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 flex items-start gap-3.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-bold text-emerald-950">
                      Signed in as {user.displayName || user.email || "StayCo Guest"}
                    </h4>
                    <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                      We found your existing account. No need to create a duplicate account or password. We will seamlessly upgrade you to Property Host privileges.
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Full Name</label>
                    <input
                      type="text"
                      value={formData.fullName}
                      onChange={(e) => setFormData((prev) => ({ ...prev, fullName: e.target.value }))}
                      placeholder="Enter your full name"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">Primary Mobile Phone (+91)</label>
                    <input
                      type="tel"
                      value={formData.mobile}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          mobile: e.target.value,
                          contactPhone: prev.contactPhone || e.target.value,
                        }))
                      }
                      placeholder="+91 98765 43210"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#1b2e4b] py-3.5 text-sm font-bold text-white shadow-md hover:bg-slate-800 transition cursor-pointer"
                >
                  <span>Continue to Step 2: Choose Plan</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              /* Non-authenticated user form */
              <div className="mt-8 space-y-6">
                {/* Social Login Button */}
                <button
                  type="button"
                  disabled={isAuthenticating}
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-3 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <span className="relative bg-white px-3 text-xs uppercase tracking-wider text-slate-400">
                    Or sign in with email
                  </span>
                </div>

                {!otpSent ? (
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">Email Address</label>
                      <input
                        type="email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isAuthenticating}
                      className="w-full rounded-2xl bg-[#1b2e4b] py-3 text-sm font-bold text-white shadow-xs hover:bg-slate-800 transition disabled:opacity-50 cursor-pointer"
                    >
                      {isAuthenticating ? "Sending code..." : "Send Verification Code"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700">
                        Enter 6-Digit Code sent to {authEmail}
                      </label>
                      <input
                        type="text"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        required
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-center text-lg font-mono tracking-widest text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isAuthenticating}
                      className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 transition disabled:opacity-50 cursor-pointer"
                    >
                      {isAuthenticating ? "Verifying..." : "Verify & Continue"}
                    </button>
                  </form>
                )}

                <p className="text-center text-xs text-slate-500">
                  Already have an account?{" "}
                  <Link to="/login" className="font-bold text-blue-600 hover:underline">
                    Sign in here
                  </Link>
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: CHOOSE SUBSCRIPTION PLAN */}
        {currentStep === 2 && (
          <div className="space-y-8">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Step 2 of 3</span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Choose your subscription plan
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-500">
                All plans include <strong>60 days free</strong> and <strong>0% StayCo booking commission</strong>. No card needed today.
              </p>

              {/* Billing Cycle Toggle */}
              <div className="mt-6 flex justify-center">
                <div className="flex rounded-2xl bg-slate-200/80 p-1">
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, billingCycle: "monthly" }))}
                    className={`rounded-xl px-5 py-2 text-xs font-bold transition cursor-pointer ${
                      formData.billingCycle === "monthly"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Monthly Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, billingCycle: "annual" }))}
                    className={`flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold transition cursor-pointer ${
                      formData.billingCycle === "annual"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span>Annual Billing</span>
                    <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-extrabold text-slate-950 uppercase">
                      Save ~16%
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* 3 Plan Cards Grid */}
            <div className="grid gap-6 sm:grid-cols-3">
              {(["starter", "growth", "premium"] as SubscriptionPlanId[]).map((planId) => {
                const plan = SUBSCRIPTION_PLANS[planId];
                const isSelected = formData.planId === planId;
                const isPopular = planId === "growth";
                const pPrice = calculateSubscriptionPricing(planId, formData.billingCycle);

                return (
                  <div
                    key={planId}
                    onClick={() => setFormData((prev) => ({ ...prev, planId }))}
                    className={`relative rounded-3xl border bg-white p-6 shadow-sm transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? "border-emerald-600 ring-2 ring-emerald-500 shadow-md scale-102"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    {isPopular && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-xs">
                        Popular Choice
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold text-slate-900">{plan.name}</h3>
                        <div
                          className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                            isSelected
                              ? "bg-emerald-600 border-emerald-600 text-white"
                              : "border-slate-300"
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                      </div>

                      <p className="mt-1 text-xs text-slate-500">{plan.description}</p>

                      <div className="mt-4 border-b border-slate-100 pb-4">
                        <div className="flex items-baseline gap-1">
                          <span className="text-3xl font-extrabold text-slate-900">
                            ₹{pPrice.baseAmount.toLocaleString("en-IN")}
                          </span>
                          <span className="text-xs text-slate-500">
                            /{formData.billingCycle === "annual" ? "year" : "month"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          After 60-day trial · (+18% GST)
                        </p>
                      </div>

                      <ul className="mt-4 space-y-2 text-xs text-slate-600">
                        <li className="flex items-center gap-2 font-bold text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          <span>0% StayCo Commission</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            Up to <strong>{plan.maximumUnits}</strong> bookable {plan.maximumUnits === 1 ? "unit" : "units"}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-slate-400" />
                          <span>Unlimited confirmed bookings</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-slate-400" />
                          <span>Availability Calendar & Rates</span>
                        </li>
                      </ul>
                    </div>

                    <div className="mt-6 pt-3 border-t border-slate-100 text-center">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? "text-emerald-700" : "text-slate-400"
                        }`}
                      >
                        {isSelected ? "✓ Plan Selected" : "Select Plan"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Due Today ₹0 Banner */}
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/80 p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                    Due Today
                  </span>
                  <span className="text-2xl font-extrabold text-emerald-950">₹0</span>
                </div>
                <p className="mt-1 text-xs text-emerald-900">
                  Selected: <strong>{selectedPlan.name} Plan</strong> ({formData.billingCycle} billing) · No automatic payment without explicit authorization. Your first 60 days are completely free.
                </p>
              </div>

              <div className="text-right text-xs text-emerald-800 shrink-0">
                <span>After trial: ₹{pricing.totalAmount.toLocaleString("en-IN")}/cycle (incl. GST)</span>
              </div>
            </div>

            {/* Step Navigation Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#1b2e4b] px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-slate-800 transition cursor-pointer"
              >
                <span>Next: Add Property Details</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: ADD PROPERTY DETAILS (SIMPLIFIED INITIAL DRAFT) */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Step 3 of 3</span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Add your property
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-500">
                Only essential details are needed to create your listing draft. You can add more photos, amenities, and pricing anytime in your dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmitForVerification} className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-6">
              {/* Field 1: Property Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Property Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.propertyName}
                  onChange={(e) => setFormData((prev) => ({ ...prev, propertyName: e.target.value }))}
                  placeholder="e.g. Vruksha Vihaar Nature Stay, Silver Oak Farmstay"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                />
              </div>

              {/* Field 2: Property Type Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Property Type <span className="text-rose-500">*</span>
                </label>
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {PROPERTY_TYPES.map((t) => {
                    const isSelected = formData.propertyType === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, propertyType: t.id as any }))}
                        className={`rounded-2xl border p-3 text-center transition cursor-pointer flex flex-col items-center justify-center gap-1 ${
                          isSelected
                            ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <span className="text-2xl">{t.icon}</span>
                        <span className="text-xs font-bold text-slate-800">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Field 3: Location Details */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    City / District <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                    placeholder="e.g. Hyderabad, Udaipur, Warangal"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Locality / Area <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.locality}
                    onChange={(e) => setFormData((prev) => ({ ...prev, locality: e.target.value }))}
                    placeholder="e.g. Moinabad, Shamirpet, Lake Road"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Full Property Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.address}
                    onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="e.g. Survey No. 42, Green Meadows Lane, Moinabad"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>
              </div>

              {/* Field 4: Bookable Units Structure */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Bookable Units Structure
                </label>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, unitStructure: "entire" }))}
                    className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                      formData.unitStructure === "entire"
                        ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-slate-700" />
                      <span className="text-xs font-bold text-slate-900">Entire Property</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Rented as one full unit to 1 group at a time.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, unitStructure: "units" }))}
                    className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                      formData.unitStructure === "units"
                        ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-slate-700" />
                      <span className="text-xs font-bold text-slate-900">Multiple Individual Units</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Multiple cottages or separate rooms booked independently.
                    </p>
                  </button>
                </div>
              </div>

              {/* Field 5: Contact Phone */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Host Contact Phone Number
                </label>
                <input
                  type="tel"
                  value={formData.contactPhone}
                  onChange={(e) => setFormData((prev) => ({ ...prev, contactPhone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                />
                <PhoneOtpVerifier
                  phone={formData.contactPhone}
                  authPhone={user?.phoneNumber}
                  verifiedPhones={verifiedPhones}
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Pre-filled from your profile. Used for guest booking coordination.
                </p>
              </div>

              {/* Field 6: Cover Photo URL / Uploader */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Cover Photo (One photo initially)
                </label>
                <div className="mt-1.5 flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    value={formData.coverPhotoUrl}
                    onChange={(e) => setFormData((prev) => ({ ...prev, coverPhotoUrl: e.target.value }))}
                    placeholder="Paste image URL (or use default placeholder)"
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        coverPhotoUrl:
                          prev.propertyType === "Farmstay"
                            ? "https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=80"
                            : prev.propertyType === "Villa"
                              ? "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80"
                              : "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80",
                      }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shrink-0 cursor-pointer"
                  >
                    Use Sample Photo
                  </button>
                </div>
                {formData.coverPhotoUrl && (
                  <div className="mt-2 h-36 w-full rounded-2xl overflow-hidden border border-slate-200 relative">
                    <img
                      src={formData.coverPhotoUrl}
                      alt="Cover Preview"
                      className="h-full w-full object-cover"
                      onError={() => setFormData((prev) => ({ ...prev, coverPhotoUrl: "" }))}
                    />
                  </div>
                )}
              </div>

              {/* Field 7: Description */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="simplified-property-description"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Property Description *
                  </label>
                  <span
                    className={`text-[11px] font-medium ${
                      countTrimmedDescriptionChars(formData.description) >=
                      MIN_PROPERTY_DESCRIPTION_LENGTH
                        ? "text-emerald-700"
                        : "text-amber-700"
                    }`}
                  >
                    {countTrimmedDescriptionChars(formData.description)} /{" "}
                    {MIN_PROPERTY_DESCRIPTION_LENGTH} min characters
                  </span>
                </div>
                <textarea
                  id="simplified-property-description"
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Tell guests what makes your property special, the surroundings, and nearby nature attractions (minimum 50 characters)..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#1b2e4b] focus:outline-none"
                />
                {validatePropertyDescription(formData.description) ? (
                  <p role="alert" className="mt-1 text-[11px] font-medium text-rose-700">
                    {validatePropertyDescription(formData.description)}
                  </p>
                ) : null}
              </div>

              {/* Save & Submit Actions */}
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Plan</span>
                </button>

                <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    disabled={isSavingDraft}
                    onClick={handleSaveAndContinueLater}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{isSavingDraft ? "Saving..." : "Save & Continue Later"}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-700 transition disabled:opacity-50 cursor-pointer"
                  >
                    <span>{isSubmitting ? "Submitting..." : "Submit for Verification"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* STEP 4: SUBMITTED SUCCESS & TRIAL QUEUED SCREEN */}
        {currentStep === 4 && (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 sm:p-12 shadow-sm max-w-xl mx-auto text-center space-y-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-10 w-10 stroke-[2.5]" />
            </div>

            <div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
                60-Day Free Trial Queued
              </span>
              <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Listing Submitted for Verification!
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed">
                Thank you, <strong>{formData.fullName || "Partner"}</strong>. Our curation team will review your property details within <strong>24–48 hours</strong>.
              </p>
            </div>

            {/* Trial Guarantee Highlight */}
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between font-bold text-slate-900">
                <span>Selected Plan:</span>
                <span className="capitalize">{formData.planId} Tier ({formData.billingCycle})</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Amount Due Today:</span>
                <span className="font-bold text-emerald-600">₹0 (Free Trial)</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Trial Activation:</span>
                <span>Starts automatically upon Admin approval</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>StayCo Booking Commission:</span>
                <span className="font-bold text-emerald-600">0% Fixed</span>
              </div>
            </div>

            <div className="pt-4 flex flex-col gap-3">
              <Link
                to="/host/dashboard"
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#1b2e4b] py-3.5 text-sm font-bold text-white shadow-md hover:bg-slate-800 transition cursor-pointer"
              >
                <span>Go to Partner Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/host/calendar"
                className="w-full flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Explore Calendar & Availability
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default SimplifiedHostOnboarding;
