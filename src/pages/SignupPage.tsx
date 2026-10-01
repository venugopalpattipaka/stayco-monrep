import { FormField } from "@/components/FormField";
import { FirebaseNotice, AuthShell } from "@/pages/LoginPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { isGoogleAuthEnabled, isPhoneAuthEnabled } from "@/lib/firebase";
import {
  confirmPhoneSignUp,
  readableAuthError,
  registerWithEmail,
  sendPhoneSignUpCode,
  signInWithGoogle,
} from "@/services/authService";
import { signUpSchema } from "@/services/validation";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

export function SignupPage() {
  const { isConfigured, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = params.get("redirect") || "/account/profile";
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [phoneStep, setPhoneStep] = useState<"phone" | "code">("phone");
  const [phoneNotice, setPhoneNotice] = useState("");
  const mockPhoneOtp = import.meta.env.DEV && !isPhoneAuthEnabled;
  const profilePath = `/account/profile?onboarding=1&redirect=${encodeURIComponent(redirect)}`;
  if (user && !submitting) {
    navigate(redirect, { replace: true });
    return null;
  }
  return (
    <AuthShell
      title="Create your account"
      intro="Your account lets you keep saved stays across devices."
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const result = signUpSchema.safeParse({
            displayName,
            email,
            password,
          });
          if (!result.success) {
            setError(result.error.issues[0]?.message ?? "Check your details.");
            return;
          }
          setSubmitting(true);
          void registerWithEmail(displayName, email, password)
            .then(() => navigate(profilePath))
            .catch((reason) => setError(readableAuthError(reason)))
            .finally(() => setSubmitting(false));
        }}
      >
        <FormField id="signup-name" label="Your name">
          <input
            id="signup-name"
            autoComplete="name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
            required
          />
        </FormField>
        <FormField id="signup-email" label="Email address">
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
            required
          />
        </FormField>
        <FormField id="signup-password" label="Password" hint="At least 8 characters.">
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
            required
          />
        </FormField>
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-[var(--color-error-bg)] p-3 text-sm text-[var(--color-navy)]"
          >
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={!isConfigured || submitting}
          className="focus-ring w-full rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Creating account..." : "Create account"}
        </button>
      </form>
      {!isConfigured ? (
        <FirebaseNotice />
      ) : (
        <>
          {isGoogleAuthEnabled ? (
            <button
              type="button"
              onClick={() => {
                setSubmitting(true);
                void signInWithGoogle()
                  .then(() => navigate(profilePath))
                  .catch((reason) => setError(readableAuthError(reason)))
                  .finally(() => setSubmitting(false));
              }}
              disabled={submitting}
              className="focus-ring mt-3 w-full rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)] disabled:opacity-50"
            >
              Continue with Google
            </button>
          ) : null}
          {isPhoneAuthEnabled || mockPhoneOtp ? (
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                setSubmitting(true);
                const action =
                  phoneStep === "phone"
                    ? mockPhoneOtp
                      ? Promise.resolve().then(() => setPhoneStep("code"))
                      : sendPhoneSignUpCode(phone, "phone-recaptcha").then(() =>
                          setPhoneStep("code"),
                        )
                    : mockPhoneOtp
                      ? code === "123456"
                        ? Promise.resolve().then(() =>
                            setPhoneNotice(
                              "Test code accepted. Enable Firebase Phone Authentication to complete account creation by mobile.",
                            ),
                          )
                        : Promise.reject(new Error("Use test code 123456."))
                      : confirmPhoneSignUp(code, displayName).then(() => navigate(profilePath));
                void action
                  .catch((reason) => setError(readableAuthError(reason)))
                  .finally(() => setSubmitting(false));
              }}
            >
              <FormField
                id="signup-phone"
                label={phoneStep === "phone" ? "Mobile number" : "Verification code"}
                hint={
                  phoneStep === "phone"
                    ? "Include country code, for example +919876543210."
                    : "Enter the code sent to your mobile number."
                }
              >
                <input
                  id="signup-phone"
                  inputMode={phoneStep === "phone" ? "tel" : "numeric"}
                  value={phoneStep === "phone" ? phone : code}
                  onChange={(event) =>
                    phoneStep === "phone"
                      ? setPhone(event.target.value)
                      : setCode(event.target.value)
                  }
                  className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
                  required
                />
              </FormField>
              {mockPhoneOtp ? (
                <p className="rounded-xl bg-[var(--color-surface)] p-3 text-xs text-[var(--color-muted-text)]">
                  Use test code <strong>123456</strong>. Enable Firebase Phone Authentication to
                  finish mobile sign-up.
                </p>
              ) : (
                <div id="phone-recaptcha" />
              )}
              <button
                type="submit"
                disabled={submitting}
                className="focus-ring w-full rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
              >
                {phoneStep === "phone" ? "Send verification code" : "Verify mobile number"}
              </button>
              {phoneNotice ? (
                <p
                  role="status"
                  className="rounded-xl bg-[var(--color-surface)] p-3 text-sm text-[var(--color-navy)]"
                >
                  {phoneNotice}
                </p>
              ) : null}
            </form>
          ) : (
            <button
              type="button"
              disabled
              title="Enable Firebase Phone Authentication and reCAPTCHA to use mobile signup."
              className="focus-ring mt-3 w-full rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue with mobile number (setup required)
            </button>
          )}
          <p className="mt-5 text-sm text-[var(--color-muted-text)]">
            Already have an account?{" "}
            <Link
              to={`/login?redirect=${encodeURIComponent(redirect)}`}
              className="focus-ring rounded font-semibold text-[var(--color-navy)] underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
