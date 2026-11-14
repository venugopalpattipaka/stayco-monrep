import { FormField } from "@/components/FormField";
import { AuthShell, FirebaseNotice } from "@/pages/LoginPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { readableAuthError, resetPassword } from "@/services/authService";
import { resetPasswordSchema } from "@/services/validation";
import { useState } from "react";

export function ForgotPasswordPage() {
  const { isConfigured } = useAuth();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  return (
    <AuthShell
      title="Reset your password"
      intro="We will send a reset link to the email associated with your StayCo account."
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const result = resetPasswordSchema.safeParse({ email });
          if (!result.success) {
            setError(result.error.issues[0]?.message ?? "Enter your email.");
            return;
          }
          setError("");
          void resetPassword(email)
            .then(() =>
              setStatus("If an account exists for this email, a reset link has been sent."),
            )
            .catch((reason) => setError(readableAuthError(reason)));
        }}
      >
        <FormField id="reset-email" label="Email address">
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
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
        {status ? (
          <p
            role="status"
            className="rounded-xl bg-[var(--color-surface)] p-3 text-sm text-[var(--color-navy)]"
          >
            {status}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={!isConfigured}
          title={!isConfigured ? "Authentication service is currently unconfigured" : undefined}
          className="focus-ring min-h-[44px] w-full rounded-xl sm:rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 transition active:scale-98"
        >
          Send reset link
        </button>
      </form>
      {!isConfigured ? <FirebaseNotice /> : null}
    </AuthShell>
  );
}
