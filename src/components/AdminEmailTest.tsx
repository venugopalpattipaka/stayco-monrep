import { useState, type FormEvent } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { AlertCircle, CheckCircle2, Mail, Send } from "lucide-react";
import { Link } from "react-router-dom";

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
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-[#1b2e4b]" />
          <h2 id="email-test-heading" className="text-sm font-bold text-slate-900">
            Test Email Notifications
          </h2>
        </div>
        <Link
          to="/admin/mail-templates"
          className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          Manage mail templates
        </Link>
      </div>

      <p className="mt-3 text-xs text-slate-500 leading-relaxed">
        From StayCo &lt;bookings@staycationinfra.com&gt; · Replies to support@staycationinfra.com
      </p>

      <form onSubmit={send} className="mt-4">
        <label
          htmlFor="test-email-recipient"
          className="block text-xs font-bold text-slate-700"
        >
          Allowlisted test recipient
        </label>
        <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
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
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{busy ? "Sending..." : "Send test email"}</span>
          </button>
        </div>
        <p id="test-email-help" className="mt-1.5 text-[11px] text-slate-400">
          Use the inbox configured for email testing. Only allowlisted recipients are accepted. Wait
          one minute between tests.
        </p>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{result}</span>
        </div>
      )}
    </section>
  );
}
