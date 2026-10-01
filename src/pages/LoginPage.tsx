import { FormField } from "@/components/FormField";
import { useAuth } from "@/features/auth/AuthProvider";
import { isGoogleAuthEnabled } from "@/lib/firebase";
import { isStaffRole } from "@/lib/roles";
import { loginDestination } from "@/lib/loginDestination";
import { readableAuthError, signInWithEmail, signInWithGoogle } from "@/services/authService";
import { signInSchema } from "@/services/validation";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

export function LoginPage() {
  const { isConfigured, isLoading, roles, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedRedirect = params.get("redirect");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const destination = loginDestination(
    requestedRedirect,
    roles.some(isStaffRole),
    roles.includes("owner"),
  );

  useEffect(() => {
    if (user && !isLoading) navigate(destination, { replace: true });
  }, [destination, isLoading, navigate, user]);

  if (user) return null;
  const submit = async () => {
    const result = signInSchema.safeParse({ email, password });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your details.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await signInWithEmail(email, password);
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <AuthShell
      title="Welcome back"
      intro="Sign in to keep a persistent account and manage saved stays."
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <FormField id="login-email" label="Email address">
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
            required
          />
        </FormField>
        <FormField id="login-password" label="Password">
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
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
          disabled={!isConfigured || isLoading || submitting}
          className="focus-ring w-full rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
      {isConfigured ? (
        <>
          {isGoogleAuthEnabled ? (
            <button
              type="button"
              onClick={() =>
                void signInWithGoogle().catch((reason) => setError(readableAuthError(reason)))
              }
              className="focus-ring mt-3 w-full rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
            >
              Continue with Google
            </button>
          ) : null}
          <div className="mt-5 flex justify-between text-sm">
            <Link to="/forgot-password" className="focus-ring rounded underline underline-offset-4">
              Forgot password?
            </Link>
            <Link to="/signup" className="focus-ring rounded underline underline-offset-4">
              Create account
            </Link>
          </div>
        </>
      ) : (
        <FirebaseNotice />
      )}
    </AuthShell>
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
  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-md rounded-[32px] border border-[var(--color-border)] bg-white p-4 shadow-[0_20px_60px_rgba(27,46,75,0.08)] sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
          StayCo account
        </p>
        <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">{title}</h1>
        <p className="mt-3 text-sm leading-7 text-[var(--color-muted-text)]">{intro}</p>
        <div className="mt-7">{children}</div>
      </div>
    </section>
  );
}
export function FirebaseNotice() {
  return (
    <p
      role="status"
      className="mt-5 rounded-xl bg-[var(--color-surface)] p-4 text-sm leading-6 text-[var(--color-muted-text)]"
    >
      Firebase is not configured in this environment, so sign-in is unavailable. Add the public
      values in `.env.local` based on `.env.example`.
    </p>
  );
}
