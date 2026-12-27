import { useAuth } from "@/features/auth/AuthProvider";
import { peekLocalLoginSession } from "@/lib/localAuthCache";
import { isGoogleAuthEnabled } from "@/lib/firebase";
import { isStaffRole, staffRoles, isCustomStaffRole } from "@/lib/roles";
import {
  getConfiguredAppOrigins,
  getCurrentAppKey,
  getCurrentOrigin,
  isMultiDomainRoutingEnabled,
  isPinnedAppBuild,
  sanitizeRedirectPath,
  type AppKey,
} from "@/lib/domainConfig";
import { resolveNativeAppPath, resolvePostLoginTarget } from "@/lib/postLoginRouting";
import { navigateToApplication, resolveServerAuthorizedSession } from "@/services/sessionService";
import { isNativePlatform } from "@/platform";
import { setSigningOut } from "@/lib/signOutState";
import type { UserRole } from "@/types/firestore";
import {
  confirmPhoneSignUp,
  consumePendingOtpDestination,
  readableAuthError,
  resetPhoneVerifier,
  sendEmailOtp,
  sendPhoneSignUpCode,
  signInWithGoogle,
  verifyEmailOtp,
} from "@/services/authService";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Edit3,
  KeyRound,
  Loader2,
  Mail,
  Phone,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { SUBSCRIPTION_PLANS } from "@/services/subscriptionPlans";

function looksLikePhone(value: string) {
  return !value.includes("@") && /^[+\d][\d\s().-]{6,}$/.test(value.trim());
}

function normalizePhoneNumber(value: string) {
  const compact = value.trim().replace(/[\s().-]/g, "");
  if (/^0\d{10}$/.test(compact)) return `+91${compact.slice(1)}`;
  if (/^91\d{10}$/.test(compact)) return `+${compact}`;
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  if (/^00\d+$/.test(compact)) return `+${compact.slice(2)}`;
  return compact;
}

function isValidInternationalPhone(value: string) {
  return /^\+[1-9]\d{7,14}$/.test(normalizePhoneNumber(value));
}

function GoogleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.65v3h3.88c2.27-2.09 3.66-5.17 3.66-9.09z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.27v3.09C3.25 21.32 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.32c-.25-.72-.38-1.49-.38-2.32s.13-1.6.38-2.32V6.59H1.27C.46 8.21 0 10.05 0 12s.46 3.79 1.27 5.41l4.01-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.68 1.27 6.59l4.01 3.09c.95-2.83 3.6-4.93 6.72-4.93z"
      />
    </svg>
  );
}

export function LoginPage() {
  const { isConfigured, isLoading, roles, permissions, authorizedApps, user, profileComplete } =
    useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isSignup = location.pathname.includes("/signup");
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"identifier" | "code">("identifier");
  const [authMethod, setAuthMethod] = useState<"email" | "phone">("email");
  const [phoneMode, setPhoneMode] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const navigationStartedRef = useRef(false);
  const planParam = params.get("plan");
  const cycleParam = params.get("cycle") || "monthly";
  const selectedPlanConfig = planParam && (SUBSCRIPTION_PLANS as any)[planParam];
  const requestedRedirect = params.get("redirect");
  const requestedAppParam = params.get("app") as AppKey | null;
  const fallbackTarget = resolvePostLoginTarget({
    requestedRedirect,
    requestedApp: requestedAppParam,
    roles,
    permissions,
    authorizedApps,
  });

  const currentApp = getCurrentAppKey();
  const pinnedNativeApp = isPinnedAppBuild() ? currentApp : null;

  const getNativeDestination = (
    effectiveRoles: readonly UserRole[],
    effectiveAuthorizedApps?: readonly AppKey[],
  ): string =>
    resolveNativeAppPath({
      pinnedApp: pinnedNativeApp,
      requestedRedirect,
      requestedApp: requestedAppParam,
      roles: effectiveRoles,
      permissions: pinnedNativeApp || effectiveAuthorizedApps ? permissions : undefined,
      authorizedApps: effectiveAuthorizedApps,
    });

  const shouldRedirectToProfileOnboarding = (
    effectiveRoles: readonly UserRole[],
    destinationPath: string,
    _hintNewUser?: boolean,
    hintProfileComplete?: boolean,
  ) => {
    const isPlainGuest =
      !effectiveRoles.some(isStaffRole) &&
      !effectiveRoles.includes("owner") &&
      !effectiveRoles.includes("supervisor");
    if (!isPlainGuest || destinationPath.startsWith("/account/profile")) return false;
    const localSession = peekLocalLoginSession();
    if (hintProfileComplete !== undefined) return !hintProfileComplete;
    if (localSession) return !localSession.profileComplete;
    return Boolean(user) && !profileComplete;
  };

  const onboardingPath = (path: string) =>
    `/account/profile?onboarding=1&redirect=${encodeURIComponent(path)}`;

  const completeNavigation = async (
    hintRoles?: readonly UserRole[],
    hintOnboarding?: { isNewUser?: boolean; profileComplete?: boolean },
  ) => {
    if (navigationStartedRef.current) return;
    navigationStartedRef.current = true;
    const effectiveRoles = hintRoles && hintRoles.length ? hintRoles : roles;
    if (isNativePlatform()) {
      const nativePath = getNativeDestination(
        effectiveRoles,
        hintRoles ? undefined : authorizedApps,
      );
      navigate(
        shouldRedirectToProfileOnboarding(
          effectiveRoles,
          nativePath,
          hintOnboarding?.isNewUser,
          hintOnboarding?.profileComplete,
        )
          ? onboardingPath(nativePath)
          : nativePath,
        { replace: true },
      );
      return;
    }
    if (isMultiDomainRoutingEnabled()) {
      try {
        const currentOrigin = getCurrentOrigin();
        const serverSession = await resolveServerAuthorizedSession({
          requestedApp: requestedAppParam,
          redirectPath: requestedRedirect,
          currentOrigin,
          issueHandoffIfCrossOrigin: true,
        });
        if (serverSession?.handoff?.callbackUrl) {
          window.location.assign(serverSession.handoff.callbackUrl);
          return;
        }
        if (serverSession?.defaultDestination) {
          const destPath = serverSession.defaultDestination.path || "/";
          const nextPath =
            serverSession.defaultDestination.app === "guest" &&
            shouldRedirectToProfileOnboarding(
              effectiveRoles,
              destPath,
              hintOnboarding?.isNewUser,
              hintOnboarding?.profileComplete ?? serverSession.profileComplete,
            )
              ? onboardingPath(destPath)
              : destPath;
          await navigateToApplication(
            serverSession.defaultDestination.app,
            nextPath,
            (to) => navigate(to, { replace: true }),
          );
          return;
        }
      } catch {
        // Fall back to claims-derived routing if session helper is unavailable
      }
    }
    const target = resolvePostLoginTarget({
      requestedRedirect,
      requestedApp: requestedAppParam,
      roles: effectiveRoles,
      permissions: hintRoles ? undefined : permissions,
      authorizedApps: hintRoles ? undefined : authorizedApps,
    });
    const nextTargetPath =
      target.app === "guest" &&
      shouldRedirectToProfileOnboarding(
        effectiveRoles,
        target.path,
        hintOnboarding?.isNewUser,
        hintOnboarding?.profileComplete,
      )
        ? onboardingPath(target.path)
        : target.path;
    await navigateToApplication(target.app, nextTargetPath, (to) =>
      navigate(to, { replace: true }),
    );
  };

  useEffect(() => {
    setSigningOut(false);
    const buildRole = import.meta.env.VITE_APP_ROLE || "all";
    if (buildRole === "guest" || buildRole === "all") {
      void import("@/pages/AccountProfilePage").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (user && !isLoading && !navigationStartedRef.current) {
      if (isNativePlatform()) {
        const nativePath = getNativeDestination(roles, authorizedApps);
        navigate(
          shouldRedirectToProfileOnboarding(roles, nativePath)
            ? onboardingPath(nativePath)
            : nativePath,
          { replace: true },
        );
      } else if (isMultiDomainRoutingEnabled()) {
        void completeNavigation();
      } else {
        navigate(
          fallbackTarget.app === "guest" &&
            shouldRedirectToProfileOnboarding(roles, fallbackTarget.path)
            ? onboardingPath(fallbackTarget.path)
            : fallbackTarget.path,
          { replace: true },
        );
      }
    }
  }, [fallbackTarget.app, fallbackTarget.path, isLoading, navigate, profileComplete, user]);

  useEffect(() => {
    if (step !== "code" || typeof document === "undefined" || isNativePlatform()) return;
    const currentOrigin = getCurrentOrigin();
    const origins = Object.values(getConfiguredAppOrigins()).filter(
      (origin) => origin && origin !== currentOrigin && origin.startsWith("http"),
    );
    const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
    const preconnectTargets = [
      ...origins,
      "https://identitytoolkit.googleapis.com",
      "https://securetoken.googleapis.com",
      "https://firestore.googleapis.com",
      ...(projectId && window.location.hostname !== "localhost"
        ? [`https://asia-south1-${projectId}.cloudfunctions.net`]
        : []),
    ];
    const buildRole = import.meta.env.VITE_APP_ROLE || "all";
    if (buildRole === "guest" || buildRole === "all") {
      void import("@/pages/SearchPage");
    }
    const createdLinks: HTMLLinkElement[] = [];
    for (const origin of new Set(preconnectTargets)) {
      if (document.head.querySelector(`link[data-stayco-preconnect="${origin}"]`)) continue;
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = origin;
      link.crossOrigin = "anonymous";
      link.setAttribute("data-stayco-preconnect", origin);
      document.head.appendChild(link);
      createdLinks.push(link);
    }

    return () => {
      createdLinks.forEach((link) => link.remove());
    };
  }, [step]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      resetPhoneVerifier?.("phone-recaptcha");
    };
  }, []);

  if (user) return null;

  const handleIdentifierChange = (value: string) => {
    setIdentifier(value);
    if (value.includes("@") && authMethod !== "email") {
      setAuthMethod("email");
    }
  };

  const submit = async () => {
    setError("");
    const value = identifier.trim();
    if (!value) {
      setError(
        authMethod === "phone"
          ? "Please enter your mobile phone number."
          : "Please enter your email address.",
      );
      return;
    }
    if (step === "code" && !/^\d{6}$/.test(code.trim())) {
      setError("Please enter the complete 6-digit verification code.");
      return;
    }
    const usingPhone = authMethod === "phone" || looksLikePhone(value);
    if (usingPhone && !isValidInternationalPhone(value)) {
      setError("Enter a valid mobile number with country code, e.g. +91 79937 56362.");
      return;
    }
    setSubmitting(true);
    try {
      if (step === "identifier") {
        if (usingPhone) {
          const normalizedPhone = normalizePhoneNumber(value);
          const phoneOutcome = await sendPhoneSignUpCode(normalizedPhone, "phone-recaptcha");
          setIdentifier(normalizedPhone);
          if (phoneOutcome === "auto_signed_in") {
            toast.success("Welcome back! Signed in successfully.");
            await completeNavigation();
            return;
          }
          setPhoneMode(true);
        } else {
          await sendEmailOtp(value);
          setPhoneMode(false);
        }
        setResendCooldown(60);
        setStep("code");
        toast.success(
          usingPhone
            ? "Verification code sent to your mobile."
            : "Verification code sent to your email inbox.",
        );
      } else if (usingPhone) {
        // Prevent AuthProvider onIdTokenChanged effect from firing duplicate navigation while handling OTP destination
        navigationStartedRef.current = true;
        const multiDomain = !isNativePlatform() && isMultiDomainRoutingEnabled();
        await confirmPhoneSignUp(code);
        const destination = consumePendingOtpDestination?.();
        toast.success("Welcome back! Signed in successfully.");
        if (multiDomain && destination?.callbackUrl) {
          window.location.replace(destination.callbackUrl);
          return;
        }
        if (multiDomain && destination && destination.origin === getCurrentOrigin()) {
          const destPath = destination.path || "/";
          navigate(
            destination.app === "guest" &&
              shouldRedirectToProfileOnboarding(
                ["guest"],
                destPath,
                res.isNewUser,
                (res as { profileComplete?: boolean }).profileComplete,
              )
              ? onboardingPath(destPath)
              : destPath,
            { replace: true },
          );
          return;
        }
        navigationStartedRef.current = false;
        await completeNavigation(
          destination?.app === "host"
            ? ["owner"]
            : destination?.app === "admin"
              ? ["super_admin"]
              : destination?.app === "support"
                ? ["support_agent"]
                : undefined,
        );
      } else {
        navigationStartedRef.current = true;
        const multiDomain = !isNativePlatform() && isMultiDomainRoutingEnabled();
        const res = await verifyEmailOtp(value, code);
        const destination =
          (res as { destination?: ReturnType<typeof consumePendingOtpDestination> }).destination ??
          consumePendingOtpDestination?.();
        toast.success("Welcome back! Signed in successfully.");
        if (multiDomain && destination?.callbackUrl) {
          window.location.replace(destination.callbackUrl);
          return;
        }
        if (multiDomain && destination && destination.origin === getCurrentOrigin()) {
          const destPath = destination.path || "/";
          navigate(
            destination.app === "guest" &&
              shouldRedirectToProfileOnboarding(
                ["guest"],
                destPath,
                res.isNewUser,
                (res as { profileComplete?: boolean }).profileComplete,
              )
              ? onboardingPath(destPath)
              : destPath,
            { replace: true },
          );
          return;
        }
        navigationStartedRef.current = false;
        const resRoles = Array.isArray((res as { roles?: unknown }).roles)
          ? (res as { roles: UserRole[] }).roles
          : res?.role
            ? [res.role as UserRole]
            : undefined;
        await completeNavigation(resRoles, {
          isNewUser: res.isNewUser,
          profileComplete: (res as { profileComplete?: boolean }).profileComplete,
        });
      }
    } catch (reason) {
      navigationStartedRef.current = false;
      if (reason instanceof Error && reason.message === "Verification was cancelled.") {
        return;
      }
      const msg = readableAuthError(reason);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    if (submitting) return;
    setError("");
    setSubmitting(true);
    const value = identifier.trim();
    const usingPhone = phoneMode || looksLikePhone(value);
    try {
      if (usingPhone) {
        const phoneOutcome = await sendPhoneSignUpCode(
          normalizePhoneNumber(value),
          "phone-recaptcha",
        );
        if (phoneOutcome === "auto_signed_in") {
          toast.success("Welcome back! Signed in successfully.");
          await completeNavigation();
          return;
        }
        toast.success("New verification code sent to your mobile.");
      } else {
        await sendEmailOtp(value);
        toast.success("New verification code sent to your email.");
      }
      setResendCooldown(60);
    } catch (reason) {
      if (reason instanceof Error && reason.message === "Verification was cancelled.") {
        return;
      }
      const msg = readableAuthError(reason);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isNative = isNativePlatform();

  return (
    <section
      className={
        isNative
          ? "relative flex flex-1 min-h-0 flex-col overflow-y-auto overscroll-contain bg-[#fffdf9] px-4 py-4"
          : "relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-gradient-to-b from-slate-50 via-slate-100/70 to-slate-200/60 p-4 sm:p-6"
      }
    >
      {/* Luminous ambient subtle backgrounds */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[450px] w-[700px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(27,46,75,0.07)_0%,transparent_70%)] blur-3xl" />
      <div className="pointer-events-none absolute -right-20 top-1/4 h-[350px] w-[350px] rounded-full bg-[radial-gradient(circle,rgba(232,162,74,0.1)_0%,transparent_70%)] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-[350px] w-[350px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.06)_0%,transparent_70%)] blur-3xl" />

      <div
        className={
          isNative
            ? "relative z-10 m-auto w-full max-w-[390px] sm:max-w-[420px]"
            : "relative z-10 w-full max-w-[390px] sm:max-w-[420px]"
        }
      >
        {/* Compact, Scroll-Free Login Card */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-6">
          {/* Subtle top brand hairline accent */}
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-[#1b2e4b] to-amber-400 opacity-90" />

          {/* Header with Logo (Native) and Stays Link */}
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 pt-0.5">
            {isNative ? (
              <Link
                to="/"
                className="inline-block rounded-lg outline-none transition-transform hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                aria-label="StayCo Home"
              >
                <img
                  src="/brand/StayCo-no-tagline.svg"
                  alt="StayCo"
                  className="h-8 w-auto object-contain"
                />
              </Link>
            ) : (
              <span className="text-xs font-bold uppercase tracking-wider text-[#1b2e4b]">
                StayCo Account
              </span>
            )}
            {!isNative ? (
              <Link
                to="/search"
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-[#1b2e4b]"
              >
                <span>Explore Stays</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-[var(--color-amber)]">
                Quick OTP Login
              </span>
            )}
          </div>

          {/* Selected Plan Summary Banner (for Host Onboarding Funnel) */}
          {selectedPlanConfig && (
            <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold text-xs shrink-0 shadow-xs">
                  ✓
                </div>
                <div>
                  <p className="font-bold text-emerald-950">
                    {selectedPlanConfig.name} Plan ({cycleParam === "annual" ? "Annual" : "Monthly"}
                    )
                  </p>
                  <p className="text-[11px] text-emerald-700">60-Day Free Trial · ₹0 due today</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-200/60 px-2 py-0.5 text-[10px] font-bold text-emerald-900 uppercase tracking-wider">
                Selected
              </span>
            </div>
          )}

          {/* Title & Subtitle */}
          <div className="mb-4">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {selectedPlanConfig
                ? "Sign up & start your 60-day free trial"
                : step === "identifier"
                  ? isSignup
                    ? "Create your account"
                    : "Sign in or register"
                  : "Verification code"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
              {step === "identifier"
                ? selectedPlanConfig
                  ? "Sign up or sign in to activate your free trial with zero upfront charge."
                  : isSignup
                    ? "Sign up with your email or phone to get started."
                    : "Enter your email or phone to receive an instant code."
                : `Enter the 6-digit code sent to ${identifier.trim()}.`}
            </p>
          </div>

          {/* Auth Form */}
          <form
            className="space-y-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {step === "identifier" ? (
              <>
                {/* Method Selector Segmented Tabs */}
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      resetPhoneVerifier?.("phone-recaptcha");
                      setResendCooldown(0);
                      setAuthMethod("email");
                      setIdentifier("");
                      setCode("");
                      setError("");
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold outline-none transition ${
                      authMethod === "email"
                        ? "bg-white text-[#1b2e4b] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span>Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetPhoneVerifier?.("phone-recaptcha");
                      setResendCooldown(0);
                      setAuthMethod("phone");
                      setIdentifier("");
                      setCode("");
                      setError("");
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold outline-none transition ${
                      authMethod === "phone"
                        ? "bg-white text-[#1b2e4b] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>Mobile</span>
                  </button>
                </div>

                {/* Input Field with Contextual Icon */}
                {authMethod === "email" ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="login-identifier"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      Email Address
                    </label>
                    <div className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50/60 transition hover:border-slate-300 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
                      <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                      <input
                        id="login-identifier"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="name@example.com"
                        value={identifier}
                        onChange={(event) => handleIdentifierChange(event.target.value)}
                        className="w-full bg-transparent py-2.5 pl-9.5 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label
                      htmlFor="login-identifier"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      Mobile Phone
                    </label>
                    <div className="relative flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 transition hover:border-slate-300 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
                      <div className="flex select-none items-center gap-1 border-r border-slate-200 bg-slate-100/80 px-2.5 py-2.5 text-xs font-semibold text-slate-700">
                        <span>🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <input
                        id="login-identifier"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="98765 43210"
                        value={identifier}
                        onChange={(event) => handleIdentifierChange(event.target.value)}
                        className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                        required
                      />
                    </div>
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  Instant 6-digit login code. No password required.
                </p>
              </>
            ) : (
              <>
                {/* Destination Banner in Code Step */}
                <div className="flex items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                      {phoneMode ? (
                        <Phone className="h-3.5 w-3.5" />
                      ) : (
                        <Mail className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-amber-900">Code sent to</p>
                      <p className="truncate text-xs font-bold text-slate-900">
                        {identifier.trim()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("identifier");
                      setCode("");
                      setError("");
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-[#1b2e4b] shadow-2xs outline-none transition hover:bg-amber-50 focus-visible:ring-1 focus-visible:ring-amber-500"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>Change</span>
                  </button>
                </div>

                {/* 6-Digit OTP Code Input */}
                <div className="space-y-1">
                  <label
                    htmlFor="login-code"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                  >
                    6-Digit Code
                  </label>
                  <input
                    id="login-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    placeholder="••••••"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                    className="block w-full rounded-xl border-2 border-slate-300 bg-slate-50/50 py-2.5 text-center font-mono text-xl font-bold tracking-[0.4em] text-slate-900 outline-none transition placeholder:text-slate-300 hover:border-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:ring-2 focus:ring-[#1b2e4b]/15 sm:tracking-[0.5em]"
                    required
                  />
                  <div className="flex items-center justify-between pt-0.5 text-[11px] text-slate-500">
                    <span>Numbers only</span>
                    <button
                      type="button"
                      onClick={() => void handleResendCode()}
                      disabled={submitting || resendCooldown > 0}
                      className="font-medium text-[#1b2e4b] outline-none hover:underline focus-visible:ring-1 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : "Didn't receive code? Resend"}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Invisible mount retained only for Firebase Phone Auth fallback when no server SMS/WhatsApp gateway is configured */}
            <div id="phone-recaptcha" />

            {/* Error Alert Box */}
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                <span className="flex-1">{error}</span>
              </div>
            ) : null}

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={!isConfigured || isLoading || submitting}
              title={!isConfigured ? "Authentication service is currently unavailable" : undefined}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs outline-none transition duration-150 hover:bg-[#243d64] hover:shadow-sm active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : step === "identifier" ? (
                <>
                  <span>Continue with {authMethod === "phone" ? "Mobile" : "Email"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Verify & Continue</span>
                </>
              )}
            </button>
          </form>

          {/* Step 2 Back Option */}
          {step === "code" ? (
            <button
              type="button"
              onClick={() => {
                resetPhoneVerifier?.("phone-recaptcha");
                setResendCooldown(0);
                setStep("identifier");
                setCode("");
                setError("");
              }}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Use different email or mobile</span>
            </button>
          ) : null}

          {/* Google Sign-in Option (Placed cleanly below Continue with Email / Mobile button) */}
          {isConfigured && step === "identifier" && isGoogleAuthEnabled ? (
            <div className="mt-3.5 space-y-3">
              <div className="relative flex items-center justify-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative bg-white px-2.5 text-[11px] font-medium uppercase tracking-wider text-slate-600">
                  or
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || isLoading}
                onClick={async () => {
                  try {
                    setError("");
                    setSubmitting(true);
                    const signedInUser = await signInWithGoogle();
                    if (signedInUser) {
                      toast.success("Welcome back! Signed in with Google.");
                      await completeNavigation();
                    }
                  } catch (reason) {
                    const msg = readableAuthError(reason);
                    setError(msg);
                    toast.error(msg);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs outline-none transition duration-150 hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                <GoogleIcon className="h-4 w-4 shrink-0" />
                <span>Continue with Google</span>
              </button>
            </div>
          ) : null}

          {!isConfigured ? <FirebaseNotice /> : null}

          {/* Footer Links */}
          <SignInFooter />
        </div>
      </div>
    </section>
  );
}

function SignInFooter() {
  return (
    <div className="mt-4 text-center text-xs text-slate-500">
      <span>Lost access to your email? </span>
      <Link
        to="/forgot-password"
        className="font-semibold text-[#1b2e4b] underline underline-offset-2 outline-none hover:no-underline focus-visible:ring-1 focus-visible:ring-[#1b2e4b]"
      >
        Recover account
      </Link>
    </div>
  );
}

export function AuthShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const isNative = isNativePlatform();

  return (
    <section
      className={
        isNative
          ? "relative flex flex-1 min-h-0 flex-col overflow-y-auto overscroll-contain bg-[#fffdf9] px-4 py-4"
          : "relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-gradient-to-b from-slate-50 via-slate-100/70 to-slate-200/60 p-4 sm:p-6"
      }
    >
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[450px] w-[700px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(27,46,75,0.07)_0%,transparent_70%)] blur-3xl" />
      <div className="pointer-events-none absolute -right-20 top-1/4 h-[350px] w-[350px] rounded-full bg-[radial-gradient(circle,rgba(232,162,74,0.1)_0%,transparent_70%)] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-[350px] w-[350px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.06)_0%,transparent_70%)] blur-3xl" />

      <div
        className={
          isNative
            ? "relative z-10 m-auto w-full max-w-[390px] sm:max-w-[420px]"
            : "relative z-10 w-full max-w-[390px] sm:max-w-[420px]"
        }
      >
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 via-[#1b2e4b] to-amber-400 opacity-90" />

          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 pt-0.5">
            {isNativePlatform() ? (
              <Link
                to="/"
                className="inline-block rounded-lg outline-none transition-transform hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                aria-label="StayCo Home"
              >
                <img
                  src="/brand/StayCo-no-tagline.svg"
                  alt="StayCo"
                  className="h-8 w-auto object-contain"
                />
              </Link>
            ) : (
              <span className="text-xs font-bold uppercase tracking-wider text-[#1b2e4b]">
                StayCo Account
              </span>
            )}
            <Link
              to="/login"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-[#1b2e4b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>

          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">{intro}</p>
          <div className="mt-4">{children}</div>
        </div>
      </div>
    </section>
  );
}

export function FirebaseNotice() {
  return (
    <div
      role="status"
      className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <div>
        <p className="font-semibold text-amber-950">Development Mode</p>
        <p className="mt-0.5">Firebase authentication is not configured in this environment.</p>
      </div>
    </div>
  );
}

export default LoginPage;
