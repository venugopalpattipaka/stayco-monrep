import { useEffect, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Mail,
  Play,
  Power,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";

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

  if (!allowed) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        An Admin account is required to manage email templates.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            Transactional Email
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Brevo Platform</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Mail Templates
        </h1>
        <p className="mt-1 text-xs text-slate-500 max-w-2xl">
          Make every message feel like StayCo. Edit copy, preview rendered HTML, and manage live
          automated delivery.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {!state && !error && (
        <p role="status" className="p-8 text-center text-xs text-slate-500">
          Loading templates...
        </p>
      )}

      {state && draft && (
        <div className="space-y-6">
          {/* Automatic delivery card */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Power className={`h-4 w-4 ${state.enabled ? "text-emerald-600" : "text-slate-400"}`} />
                <span className="text-sm font-bold text-slate-900">
                  Automatic delivery:{" "}
                  <span className={state.enabled ? "text-emerald-700 font-extrabold" : "text-amber-700"}>
                    {state.enabled ? "Enabled" : "Paused"}
                  </span>
                </span>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-500 max-w-2xl">
              New transactional events are emailed only while enabled. Reminders run the day before
              check-in; feedback requests run the day after check-out, in India time.
            </p>

            {role === "super_admin" && (
              <div className="mt-4 flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
                {!state.enabled && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="h-4 w-4 rounded text-[#1b2e4b]"
                    />
                    <span>I received the test with the correct sender and Reply-To.</span>
                  </label>
                )}
                <button
                  type="button"
                  disabled={busy || (!state.enabled && !confirmed)}
                  onClick={() => void run("configure")}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-xs disabled:opacity-50 ${
                    state.enabled
                      ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "bg-[#1b2e4b] text-white hover:bg-[#243d64]"
                  }`}
                >
                  {state.enabled ? "Pause automatic emails" : "Enable automatic emails"}
                </button>
              </div>
            )}
          </div>

          {/* Template Editor Grid */}
          <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
            {/* Sidebar list of templates */}
            <nav aria-label="Email templates" className="flex gap-1.5 overflow-x-auto lg:flex-col">
              {state.templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDraft(t);
                    setHtml("");
                    setNotice("");
                  }}
                  className={`shrink-0 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition ${
                    draft.id === t.id
                      ? "bg-[#1b2e4b] font-semibold text-white shadow-xs"
                      : "border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <p className="truncate">{label(t.id)}</p>
                  {!t.enabled && <p className="text-[10px] opacity-75">(paused)</p>}
                </button>
              ))}
            </nav>

            {/* Template Editor Body */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">{label(draft.id)}</h2>
                <p className="mt-1 text-[11px] font-mono text-slate-500">
                  Variables: {state.variables.map((v) => `{{${v}}}`).join(" · ")}
                </p>
              </div>

              <fieldset disabled={busy} className="space-y-3.5">
                {(["subject", "heading", "button"] as const).map((key) => (
                  <label key={key} className="block text-xs font-bold text-slate-700">
                    {label(key)}
                    <input
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                      value={draft[key]}
                      maxLength={key === "subject" ? 160 : key === "heading" ? 120 : 50}
                      onChange={(e) => {
                        setDraft({ ...draft, [key]: e.target.value });
                        setHtml("");
                      }}
                    />
                  </label>
                ))}

                <label className="block text-xs font-bold text-slate-700">
                  Message body
                  <textarea
                    rows={8}
                    maxLength={5000}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                    value={draft.body}
                    onChange={(e) => {
                      setDraft({ ...draft, body: e.target.value });
                      setHtml("");
                    }}
                  />
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                    className="h-4 w-4 rounded text-[#1b2e4b]"
                  />
                  <span>Enable this template when automatic delivery is on</span>
                </label>
              </fieldset>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run("save")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save template</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run("preview")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5 text-slate-400" />
                  <span>Preview draft</span>
                </button>
              </div>

              {html && (
                <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                  <iframe
                    title="Email preview with sample information"
                    sandbox=""
                    srcDoc={html}
                    className="h-[600px] w-full bg-white"
                  />
                </div>
              )}

              {/* Sample Email Dispatch */}
              <form
                className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run("sample");
                }}
              >
                <div>
                  <h3 className="text-xs font-bold text-slate-900">Try this draft in your inbox</h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Sends the current draft with sample data and a [TEST] subject tag. Wait one
                    minute between sends.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    id="sample-recipient"
                    required
                    type="email"
                    maxLength={254}
                    disabled={busy}
                    value={recipient}
                    onChange={(event) => setRecipient(event.target.value)}
                    placeholder="Enter your test email address"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{busy ? "Please wait..." : "Send sample email"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Delivery Activity Log */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Recent delivery activity</h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run("refresh")}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3 text-slate-400" />
                <span>Refresh</span>
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Accepted means Brevo received the message. Check Brevo logs to confirm inbox delivery.
            </p>

            {state.logs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">No workflow emails queued yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {state.logs.map((log) => (
                  <li key={log.id} className="py-2.5 text-xs">
                    <span className="font-bold text-slate-900">{label(log.type)}</span> ·{" "}
                    <span className="font-semibold text-emerald-700">{log.status}</span>
                    <p className="font-mono text-[10px] text-slate-400 break-words mt-0.5">
                      {log.reason || log.messageId}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
