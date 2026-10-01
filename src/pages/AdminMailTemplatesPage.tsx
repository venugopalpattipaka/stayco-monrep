import { useEffect, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";

type Template = {
  id: string;
  subject: string;
  heading: string;
  body: string;
  button: string;
  enabled: boolean;
};
type State = {
  templates: Template[];
  variables: string[];
  enabled: boolean;
  logs: { id: string; type: string; status: string; reason: string; messageId: string }[];
};
const label = (id: string) => id.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
async function call<T>(data: unknown) {
  if (!firebaseFunctions) throw new Error("Firebase is not configured.");
  return (await httpsCallable<unknown, T>(firebaseFunctions, "manageEmailTemplates")(data)).data;
}
export default function AdminMailTemplatesPage() {
  const { role } = useAuth();
  const allowed = role === "super_admin" || role === "operations_admin";
  const [state, setState] = useState<State | null>(null);
  const [draft, setDraft] = useState<Template | null>(null);
  const [html, setHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [recipient, setRecipient] = useState("");
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    call<State>({ action: "list" })
      .then((data) => {
        if (!cancelled) {
          setState(data);
          setDraft(data.templates[0]);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load templates.");
      });
    return () => {
      cancelled = true;
    };
  }, [allowed]);
  async function run(action: "save" | "preview" | "configure" | "refresh" | "sample") {
    if (busy || !draft || !state) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { id, ...template } = draft;
      if (action === "sample") {
        if (!firebaseFunctions) throw new Error("Firebase is not configured.");
        const response = await httpsCallable<unknown, { messageId: string }>(
          firebaseFunctions,
          "sendAdminTestEmail",
        )({ recipient: recipient.trim(), templateId: id, template });
        setNotice(
          `Sample accepted by Brevo for ${recipient.trim()}. Check your inbox and spam folder. Message ID: ${response.data.messageId}`,
        );
      } else if (action === "preview") {
        const result = await call<{ htmlContent: string }>({ action, id, template });
        setHtml(result.htmlContent);
      } else if (action === "save") {
        await call({ action, id, template });
        setState({ ...state, templates: state.templates.map((t) => (t.id === id ? draft : t)) });
        setNotice("Template saved. Future sends will use this version.");
      } else {
        if (action === "configure")
          await call({ action, enabled: !state.enabled, deliveryConfirmed: confirmed });
        setState(await call<State>({ action: "list" }));
        setNotice(
          action === "configure" ? "Delivery setting updated." : "Delivery activity refreshed.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  const field =
    "mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[var(--color-navy)] focus-ring";
  if (!allowed)
    return <p className="p-5">An Admin account is required to manage email templates.</p>;
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
        StayCo communications
      </p>
      <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">Mail templates</h1>
      <p className="mt-3 text-sm text-slate-600">
        Make every message feel like StayCo. Edit the copy, preview the email, and manage delivery.
      </p>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-emerald-900">
          {notice}
        </p>
      )}
      {!state && !error && (
        <p role="status" className="mt-6">
          Loading templates...
        </p>
      )}
      {state && draft && (
        <>
          <div className="my-6 rounded-2xl border border-slate-200 bg-white p-5">
            <strong>Automatic delivery: {state.enabled ? "Enabled" : "Paused"}</strong>
            <p className="mt-2 text-sm text-slate-600">
              New events are emailed only while enabled. Reminders run the day before check-in;
              feedback requests run the day after check-out, in India time.
            </p>
            {role === "super_admin" && (
              <div className="mt-4 flex flex-wrap items-center gap-4">
                {!state.enabled && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                    />
                    I received the test with the correct sender and Reply-To.
                  </label>
                )}
                <button
                  disabled={busy || (!state.enabled && !confirmed)}
                  onClick={() => void run("configure")}
                  className="rounded-xl bg-[var(--color-navy)] px-4 py-2 text-white disabled:opacity-50"
                >
                  {state.enabled ? "Pause automatic emails" : "Enable automatic emails"}
                </button>
              </div>
            )}
          </div>
          <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
            <nav aria-label="Email templates" className="flex gap-2 overflow-auto lg:flex-col">
              {state.templates.map((t) => (
                <button
                  key={t.id}
                  disabled={busy}
                  onClick={() => {
                    setDraft(t);
                    setHtml("");
                    setNotice("");
                  }}
                  className={`shrink-0 rounded-xl px-4 py-3 text-left text-sm ${draft.id === t.id ? "bg-[var(--color-navy)] text-white" : "bg-white text-[var(--color-navy)]"}`}
                >
                  {label(t.id)}
                  {!t.enabled ? " (paused)" : ""}
                </button>
              ))}
            </nav>
            <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-5">
              <h2 className="font-display text-2xl">{label(draft.id)}</h2>
              <p className="mt-2 text-xs leading-6 text-slate-500">
                Variables: {state.variables.map((v) => `{{${v}}}`).join(" · ")}
              </p>
              <fieldset disabled={busy} className="mt-4 space-y-4">
                {(["subject", "heading", "button"] as const).map((key) => (
                  <label key={key} className="block text-sm font-semibold">
                    {label(key)}
                    <input
                      className={field}
                      value={draft[key]}
                      maxLength={key === "subject" ? 160 : key === "heading" ? 120 : 50}
                      onChange={(e) => {
                        setDraft({ ...draft, [key]: e.target.value });
                        setHtml("");
                      }}
                    />
                  </label>
                ))}
                <label className="block text-sm font-semibold">
                  Message
                  <textarea
                    rows={9}
                    maxLength={5000}
                    className={field}
                    value={draft.body}
                    onChange={(e) => {
                      setDraft({ ...draft, body: e.target.value });
                      setHtml("");
                    }}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                  />
                  Enable this template when automatic delivery is on
                </label>
              </fieldset>
              <div className="mt-5 flex gap-3">
                <button
                  disabled={busy}
                  onClick={() => void run("save")}
                  className="rounded-xl bg-[var(--color-navy)] px-5 py-3 text-white disabled:opacity-50"
                >
                  Save template
                </button>
                <button
                  disabled={busy}
                  onClick={() => void run("preview")}
                  className="rounded-xl border border-slate-300 px-5 py-3"
                >
                  Preview draft
                </button>
              </div>
              {html && (
                <iframe
                  title="Email preview with sample information"
                  sandbox=""
                  srcDoc={html}
                  className="mt-6 h-[650px] w-full rounded-xl border border-slate-200"
                />
              )}
              <form
                className="mt-6 rounded-2xl bg-amber-50 p-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run("sample");
                }}
              >
                <h3 className="font-semibold text-[var(--color-navy)]">
                  Try this draft in your inbox
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Sends the current draft with fictional data and a [TEST] subject. No need to save
                  or enable automatic delivery. Wait one minute between tests.
                </p>
                <label htmlFor="sample-recipient" className="mt-4 block text-sm font-semibold">
                  Allowlisted test inbox
                </label>
                <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                  <input
                    id="sample-recipient"
                    required
                    type="email"
                    maxLength={254}
                    disabled={busy}
                    value={recipient}
                    onChange={(event) => setRecipient(event.target.value)}
                    placeholder="Enter your configured test email"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm focus-ring"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-[var(--color-navy)] px-5 py-3 text-white disabled:opacity-50"
                  >
                    {busy ? "Please wait..." : "Send sample email"}
                  </button>
                </div>
              </form>
            </div>
          </div>
          <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl">Recent delivery activity</h2>
              <button
                disabled={busy}
                onClick={() => void run("refresh")}
                className="rounded-xl border px-4 py-2"
              >
                Refresh
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Accepted means Brevo received the message. Check Brevo logs to confirm inbox delivery.
              Unknown or stuck sending attempts require investigation before retrying.
            </p>
            {state.logs.length === 0 && (
              <p className="mt-4 text-sm text-slate-500">No workflow emails queued yet.</p>
            )}
            <ul className="mt-4 divide-y divide-slate-100">
              {state.logs.map((log) => (
                <li key={log.id} className="py-3 text-sm">
                  <strong>{label(log.type)}</strong> · {log.status}
                  <p className="break-words text-xs text-slate-500">
                    {log.reason || log.messageId}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
