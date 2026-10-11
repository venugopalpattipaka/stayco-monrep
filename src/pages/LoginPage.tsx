import { FormField } from "@/components/FormField";
import { useAuth } from "@/features/auth/AuthProvider";
import { isGoogleAuthEnabled, isPhoneAuthEnabled } from "@/lib/firebase";
import { isStaffRole } from "@/lib/roles";
import { loginDestination } from "@/lib/loginDestination";
import { confirmPhoneSignUp, readableAuthError, sendEmailOtp, sendPhoneSignUpCode, signInWithGoogle, verifyEmailOtp } from "@/services/authService";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

function looksLikePhone(value: string) {
  return !value.includes("@") && /^[+\d][\d\s().-]{6,}$/.test(value.trim());
}

function normalizePhoneNumber(value: string) {
  const compact = value.trim().replace(/[\s().-]/g, "");
  if (/^\d{10}$/.test(compact)) return `+91${compact}`;
  if (/^00\d+$/.test(compact)) return `+${compact.slice(2)}`;
  return compact;
}

function isValidInternationalPhone(value: string) {
  return /^\+[1-9]\d{7,14}$/.test(normalizePhoneNumber(value));
}

function addDefaultIndianPrefix(value: string) {
  const compact = value.replace(/\D/g, "");
  return /^\d{10}$/.test(compact) ? `+91 ${compact.slice(0, 5)} ${compact.slice(5)}` : value;
}

export function LoginPage() {
  const { isConfigured, isLoading, roles, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"identifier" | "code">("identifier");
  const [phoneMode, setPhoneMode] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const destination = loginDestination(params.get("redirect"), roles.some(isStaffRole), roles.includes("owner"));

  useEffect(() => {
    if (user && !isLoading) navigate(destination, { replace: true });
  }, [destination, isLoading, navigate, user]);

  if (user) return null;

  const submit = async () => {
    setError("");
    const value = identifier.trim();
    if (!value) {
      setError("Enter your email address or mobile number.");
      return;
    }
    if (step === "code" && !/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    const usingPhone = phoneMode || looksLikePhone(value);
    if (usingPhone && !isValidInternationalPhone(value)) {
      setError("Enter a valid mobile number with its country code, for example +91 79937 56362.");
      return;
    }
    setSubmitting(true);
    try {
      if (step === "identifier") {
        if (usingPhone) {
          if (!isPhoneAuthEnabled) throw new Error("Mobile sign-in is not enabled yet.");
          await sendPhoneSignUpCode(normalizePhoneNumber(value), "phone-recaptcha");
          setPhoneMode(true);
        } else {
          await sendEmailOtp(value);
          setPhoneMode(false);
        }
        setStep("code");
      } else if (usingPhone) {
        await confirmPhoneSignUp(code);
        navigate(destination, { replace: true });
      } else {
        await verifyEmailOtp(value, code);
        navigate(destination, { replace: true });
      }
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={step === "identifier" ? "Sign in or create an account" : "Enter your verification code"}
      intro={step === "identifier" ? "Sign in or create an account with your email address or mobile number." : `We sent a verification code to ${identifier.trim()}.`}
    >
      <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div id="phone-recaptcha" />
        {step === "identifier" ? (
          <FormField id="login-identifier" label="Email address or Mobile number">
            <input id="login-identifier" type="text" inputMode="email" autoComplete="email tel" placeholder="you@example.com or 98765 43210" value={identifier} onChange={(event) => setIdentifier(event.target.value)} onBlur={() => setIdentifier((value) => addDefaultIndianPrefix(value))} className="focus-ring w-full rounded-md border border-slate-400 bg-white px-4 py-3 text-sm outline-none transition focus:border-[var(--color-navy)]" required />
          </FormField>
        ) : (
          <>
            <FormField id="login-code" label="Verification code">
              <input id="login-code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Enter 6-digit code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} className="focus-ring w-full rounded-md border border-slate-400 bg-white px-4 py-3 text-sm tracking-[0.3em] outline-none transition focus:border-[var(--color-navy)]" required />
            </FormField>
          </>
        )}
        {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        <button type="submit" disabled={!isConfigured || isLoading || submitting} className="focus-ring w-full rounded-md bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-navy-light)] disabled:cursor-not-allowed disabled:opacity-50">
          {submitting ? "Please wait..." : step === "identifier" ? "Continue with Email / Mobile" : "Verify and continue"}
        </button>
      </form>
      {isConfigured ? (
        <>
          {step === "code" ? <button type="button" onClick={() => { setStep("identifier"); setCode(""); setError(""); }} className="focus-ring mt-3 w-full rounded-md border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-[var(--color-surface)]">Use a different email or mobile number</button> : null}
          {step === "identifier" && isGoogleAuthEnabled ? (
            <div className="mt-6">
              <div className="flex items-center gap-3 text-xs text-[var(--color-muted-text)]"><span className="h-px flex-1 bg-[var(--color-border-strong)]" /><span>or use one of these options</span><span className="h-px flex-1 bg-[var(--color-border-strong)]" /></div>
              <button type="button" onClick={() => void signInWithGoogle().catch((reason) => setError(readableAuthError(reason)))} className="focus-ring mt-4 w-full rounded-md border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-[var(--color-surface)]">Continue with Google</button>
            </div>
          ) : null}
        </>
      ) : <FirebaseNotice />}
      <SignInFooter />
    </AuthShell>
  );
}

function SignInFooter() {
  return (
    <div className="mt-8 text-center text-xs leading-5 text-[var(--color-muted-text)]">
      <p>
        Lost access to your email?{" "}
        <Link
          to="/forgot-password"
          className="focus-ring rounded text-[var(--color-navy)] underline underline-offset-2 hover:no-underline"
        >
          Recover your account
        </Link>
      </p>
      <div className="my-7 h-px bg-[var(--color-border)]" />
      <p>
        By signing in or creating an account, you agree to our{" "}
        <Link
          to="/terms-and-conditions"
          className="focus-ring rounded text-[var(--color-navy)] underline underline-offset-2 hover:no-underline"
        >
          Terms and Conditions
        </Link>{" "}
        and{" "}
        <Link
          to="/privacy-policies"
          className="focus-ring rounded text-[var(--color-navy)] underline underline-offset-2 hover:no-underline"
        >
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-3">All rights reserved.</p>
      <p>Copyright ({new Date().getFullYear()}) - StayCo</p>
    </div>
  );
}

export function AuthShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return <section className="min-h-[calc(100vh-4rem)] bg-white px-4 py-12 sm:py-16"><div className="mx-auto max-w-[620px]"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">StayCo account</p><h1 className="mt-4 font-body text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">{title}</h1><p className="mt-4 max-w-[560px] text-base leading-7 text-slate-700">{intro}</p><div className="mt-8">{children}</div></div></section>;
}

export function FirebaseNotice() {
  return <p role="status" className="mt-5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm leading-6 text-[var(--color-muted-text)]">Firebase is not configured in this environment, so sign-in is unavailable. Add the public values in `.env.local` based on `.env.example`.</p>;
}
