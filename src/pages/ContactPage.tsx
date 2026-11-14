import { useAuth } from "@/features/auth/AuthProvider";
import {
  submitContactRequest,
  type ContactRequest,
  type ContactTopic,
} from "@/services/contactService";
import { useEffect, useState, type FormEvent } from "react";

const topicOptions: Array<{ value: ContactTopic; label: string; detail: string }> = [
  {
    value: "question",
    label: "General question",
    detail: "Help with stays, bookings, or your account.",
  },
  {
    value: "suggestion",
    label: "Suggestion",
    detail: "Share an idea that could make StayCo better.",
  },
  {
    value: "hosting",
    label: "Host with StayCo",
    detail: "Ask about listing your property with us.",
  },
  {
    value: "collaboration",
    label: "Collaboration",
    detail: "Discuss partnerships, press, or brand collaborations.",
  },
  {
    value: "other",
    label: "Something else",
    detail: "Tell us what you need and we will point you in the right direction.",
  },
];

const emptyForm: ContactRequest = {
  name: "",
  email: "",
  category: "question",
  subject: "",
  message: "",
};

const fieldClass =
  "w-full rounded-xl border border-[var(--color-border)] bg-[#fcfbf8] px-4 py-3 text-sm font-medium text-[var(--color-navy)] outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-[var(--color-navy)] focus:bg-white focus:ring-4 focus:ring-[rgba(28,52,87,0.08)]";

export function ContactPage() {
  const { user } = useAuth();
  const [form, setForm] = useState<ContactRequest>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      name: current.name || user.displayName || "",
      email: current.email || user.email || "",
    }));
  }, [user]);

  const updateField = <K extends keyof ContactRequest>(field: K, value: ContactRequest[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setReference("");
    setIsSubmitting(true);
    try {
      const result = await submitContactRequest({
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });
      setReference(result.caseId.slice(0, 8).toUpperCase());
      setForm((current) => ({ ...emptyForm, name: current.name, email: current.email }));
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "We could not send your message. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const selectedTopic =
    topicOptions.find((topic) => topic.value === form.category) ?? topicOptions[0];

  return (
    <section className="overflow-hidden px-4 py-6 sm:px-6 sm:py-8 lg:py-10">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
          <div className="lg:sticky lg:top-28">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
              Contact Us
            </p>
            <h1 className="mt-3 max-w-xl font-display text-5xl leading-[1.02] text-[var(--color-navy)] sm:text-6xl">
              A good stay starts with a good conversation.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-8 text-[var(--color-muted-text)]">
              Send us a question, an idea, a hosting enquiry, or a collaboration proposal. The right
              StayCo team will pick it up from there.
            </p>

            <div className="mt-8 rounded-[28px] bg-[var(--color-navy)] p-4 text-white shadow-[0_24px_60px_rgba(16,41,75,0.16)]">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
                Office location
              </p>
              <h2 className="mt-3 font-display text-3xl">StayCo Experience Office</h2>
              <p className="mt-4 text-sm leading-7 text-white/75">
                4th Floor, Meridian House, Road No. 12
                <br />
                Banjara Hills, Hyderabad, Telangana 500034
              </p>
              <div className="mt-5 border-t border-white/15 pt-5 text-sm leading-6 text-white/75">
                <p>Monday to Friday, 10:00 AM to 6:00 PM IST</p>
                <p className="mt-2 text-xs text-white/50">
                  Temporary office details for the current launch phase.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[32px] border border-[var(--color-border)] bg-white p-4 shadow-[0_20px_60px_rgba(27,48,81,0.08)] sm:p-5">
            <div className="flex flex-col gap-2 border-b border-[var(--color-border)] pb-6">
              <h2 className="font-display text-4xl text-[var(--color-navy)]">How can we help?</h2>
              <p className="text-sm leading-6 text-[var(--color-muted-text)]">
                Include a little context and we will make sure your message reaches the appropriate
                team.
              </p>
            </div>

            {reference ? (
              <div
                className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900"
                role="status"
              >
                <p className="font-semibold">Your message is with the StayCo team.</p>
                <p className="mt-1 text-sm">
                  Keep reference <span className="font-semibold">#{reference}</span> for any
                  follow-up.
                </p>
              </div>
            ) : null}
            {error ? (
              <div className="mt-6 rounded-2xl bg-red-50 p-4 text-sm text-red-700" role="alert">
                {error}
              </div>
            ) : null}

            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-semibold text-[var(--color-navy)]">
                  <span>Your name</span>
                  <input
                    className={fieldClass}
                    required
                    value={form.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    autoComplete="name"
                    placeholder="Your full name"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-[var(--color-navy)]">
                  <span>Email address</span>
                  <input
                    className={fieldClass}
                    required
                    type="email"
                    value={form.email}
                    onChange={(event) => updateField("email", event.target.value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-[var(--color-border)] bg-[#f7f4ee] p-4">
                <label className="grid gap-1.5 text-sm font-semibold text-[var(--color-navy)]">
                  <span>What is this about?</span>
                  <select
                    className={`${fieldClass} bg-white`}
                    value={form.category}
                    onChange={(event) =>
                      updateField("category", event.target.value as ContactTopic)
                    }
                  >
                    {topicOptions.map((topic) => (
                      <option key={topic.value} value={topic.value}>
                        {topic.label}
                      </option>
                    ))}
                  </select>
                  <span className="mt-0.5 text-xs font-normal leading-5 text-[var(--color-muted-text)]">
                    {selectedTopic.detail}
                  </span>
                </label>
              </div>

              <label className="grid gap-1.5 text-sm font-semibold text-[var(--color-navy)]">
                <span>Subject</span>
                <input
                  className={fieldClass}
                  required
                  minLength={3}
                  maxLength={160}
                  value={form.subject}
                  onChange={(event) => updateField("subject", event.target.value)}
                  placeholder="A short summary of your message"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-semibold text-[var(--color-navy)]">
                <span>Tell us more</span>
                <textarea
                  className={`${fieldClass} min-h-28 resize-y leading-6`}
                  required
                  minLength={20}
                  maxLength={4000}
                  value={form.message}
                  onChange={(event) => updateField("message", event.target.value)}
                  placeholder="Share the details that will help us understand your request."
                />
              </label>

              <div className="flex flex-col items-start justify-between gap-4 border-t border-[var(--color-border)] pt-5 sm:flex-row sm:items-center">
                <p className="max-w-sm text-xs leading-5 text-[var(--color-muted-text)]">
                  Please do not include payment card information or passwords in your message.
                </p>
                <button
                  className="w-full sm:w-auto min-h-[44px] shrink-0 rounded-xl bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#29466f] disabled:cursor-not-allowed disabled:opacity-60 active:scale-98"
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Sending message..." : "Send message"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
