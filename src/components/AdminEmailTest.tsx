import { useState, type FormEvent } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";

export default function AdminEmailTest() {
  const [recipient, setRecipient] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setResult("");
    setError("");
    if (!firebaseFunctions) {
      setError("Firebase is not configured.");
      return;
    }
    setBusy(true);
    try {
      const action = httpsCallable<{ recipient: string }, { status: string; messageId: string }>(
        firebaseFunctions,
        "sendAdminTestEmail",
      );
      const response = await action({ recipient: recipient.trim() });
      setResult(
        `Brevo accepted the test. Check your inbox and spam folder to confirm delivery. Message ID: ${response.data.messageId}`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "The test could not be sent. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="email-test-heading"
      className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="email-test-heading" className="font-display text-2xl text-[var(--color-navy)]">
          Test email notifications
        </h2>
        <a
          href="/admin/mail-templates"
          className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900"
        >
          Manage mail templates
        </a>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        From StayCo &lt;bookings@staycationinfra.com&gt; · Replies to support@staycationinfra.com
      </p>
      <form onSubmit={send} className="mt-5">
        <label
          htmlFor="test-email-recipient"
          className="block text-sm font-semibold text-[var(--color-navy)]"
        >
          Allowlisted test recipient
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="test-email-recipient"
            type="email"
            required
            maxLength={254}
            value={recipient}
            disabled={busy}
            onChange={(event) => setRecipient(event.target.value)}
            placeholder="Enter your configured test inbox"
            aria-describedby="test-email-help"
            className="focus-ring min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[var(--color-navy)]"
          />
          <button
            type="submit"
            disabled={busy}
            className="focus-ring rounded-xl bg-[var(--color-navy)] px-5 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Sending..." : "Send test email"}
          </button>
        </div>
        <p id="test-email-help" className="mt-2 text-xs leading-5 text-slate-500">
          Use the inbox configured for email testing. Only allowlisted recipients are accepted. Wait
          one minute between tests.
        </p>
      </form>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {result && (
        <p
          role="status"
          className="mt-4 break-words rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {result}
        </p>
      )}
    </section>
  );
}
