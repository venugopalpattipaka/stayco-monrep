import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";

type Audience = "Guests" | "Owners";
type Faq = { audience: Audience; category: string; question: string; answer: string };

const faqs: Faq[] = [
  {
    audience: "Guests",
    category: "Getting started",
    question: "What is StayCo?",
    answer:
      "StayCo helps you discover and book listed stays. The listing and confirmation identify the accommodation provider, what is included, the total price, house rules, and cancellation terms. Unless a listing says otherwise, the Owner provides the stay and StayCo facilitates booking and support.",
  },
  {
    audience: "Guests",
    category: "Getting started",
    question: "Do I need an account to browse or book?",
    answer:
      "You may browse available property information without signing in where the site allows it. To request or confirm a booking, StayCo may require an account or verified contact information so it can identify the reservation and send important updates.",
  },
  {
    audience: "Guests",
    category: "Finding a stay",
    question: "How can I find a property for my dates and group size?",
    answer:
      "Enter your destination, dates, and guest count, then compare available listings. Review capacity, amenities, location information, price breakdown, check-in times, house rules, and cancellation policy on the property page. A search result does not reserve the property.",
  },
  {
    audience: "Guests",
    category: "Finding a stay",
    question: "Are pets, parties, visitors, and children allowed?",
    answer:
      "Check the property-specific house rules before booking. Do not assume pets, events, visitors, or extra guests are allowed. Include children in your group and check property age, bedding, pricing, and safety rules. Ask through the available enquiry route when a rule is unclear.",
  },
  {
    audience: "Guests",
    category: "Booking and confirmation",
    question: "What is the difference between Request to Book and Instant Book?",
    answer:
      "With Request to Book, the Owner must accept within the response window, any required payment must be completed, and StayCo then confirms the stay. With Instant Book, disclosed conditions, inventory, and payment still need verification before confirmation.",
  },
  {
    audience: "Guests",
    category: "Booking and confirmation",
    question: "When is my booking confirmed?",
    answer:
      "Only when StayCo displays Confirmed and issues a booking reference or confirmation record. A pending request, temporary hold, owner response, payment-provider success screen, or unverified payment is not a confirmed stay.",
  },
  {
    audience: "Guests",
    category: "Booking and confirmation",
    question: "I paid but have no confirmation. Should I pay again?",
    answer:
      "No. Check your booking status first and contact StayCo with the payment reference, amount, date, and contact used at checkout. Do not send a full card number, card security code, bank password, or one-time password.",
  },
  {
    audience: "Guests",
    category: "Payments",
    question: "Is the search price the final amount?",
    answer:
      "Not always. Final checkout shows the accommodation amount, applicable taxes, mandatory fees, optional extras, discounts, and any refundable security deposit before payment. A confirmed booking's agreed price cannot be increased unilaterally.",
  },
  {
    audience: "Guests",
    category: "Payments",
    question: "Can an Owner ask me to pay directly?",
    answer:
      "Do not move a StayCo booking off-platform or pay an undisclosed additional charge. An onsite charge is permitted only when its nature and amount or calculation were clearly shown in the listing and confirmation.",
  },
  {
    audience: "Guests",
    category: "Cancellations and refunds",
    question: "Where can I see the cancellation policy for my stay?",
    answer:
      "Read the property-specific policy on the listing and at checkout. Your confirmation retains the policy version and exact deadline that applied when the booking became confirmed. A later listing edit should not silently replace it.",
  },
  {
    audience: "Guests",
    category: "Cancellations and refunds",
    question: "How do I cancel or change a confirmed booking?",
    answer:
      "Use the booking cancellation or change action when available, or contact support with the booking reference. Before confirming, review the calculated refund, retained amount, cutoff, and treatment of extras and deposit. A change takes effect only when approved and you accept revised terms.",
  },
  {
    audience: "Guests",
    category: "Cancellations and refunds",
    question: "What if the Owner cancels or the property is unavailable?",
    answer:
      "Contact StayCo promptly. An Owner-caused cancellation is not treated as your voluntary cancellation. You may choose the applicable refund for affected accommodation and precharged mandatory amounts or consider a clearly described alternative.",
  },
  {
    audience: "Guests",
    category: "Cancellations and refunds",
    question: "When will a refund reach my account?",
    answer:
      "Once a cancellation is accepted or refund is approved, the responsible merchant initiates it through the payment provider and shares its amount and status. Your bank or payment provider controls when the credit appears. Keep your booking and payment references if a refund is overdue.",
  },
  {
    audience: "Guests",
    category: "Check-in and your stay",
    question: "What if the property is dirty, unsafe, or not as described?",
    answer:
      "For immediate danger, leave the unsafe area and contact local emergency services. Otherwise, contact the Owner promptly, document the issue when safe, and open a StayCo support case. Report problems during the stay so a practical remedy can be considered.",
  },
  {
    audience: "Guests",
    category: "Check-in and your stay",
    question: "Who should I contact for a lockout, power issue, or urgent onsite problem?",
    answer:
      "Use the property's local contact in your confirmation first, then report the issue to StayCo if you cannot reach them or need further help. For personal safety or medical emergencies, contact local emergency services.",
  },
  {
    audience: "Guests",
    category: "Account and security",
    question: "How do I update contact details or protect my account?",
    answer:
      "Update account settings where available. Tell support as well when a changed number or email could affect check-in or important messages. Never share a password or one-time code with anyone claiming to be StayCo.",
  },
  {
    audience: "Guests",
    category: "Account and security",
    question: "How does StayCo use my personal information?",
    answer:
      "StayCo uses information to operate accounts, listings, bookings, payments, support, safety, and lawful records. The relevant Owner receives only information needed for the booked stay and legitimate obligations. Read the Privacy Policy for data categories, retention, sharing, and available choices.",
  },
  {
    audience: "Owners",
    category: "Joining StayCo",
    question: "Who can list a property?",
    answer:
      "An individual or business with authority to offer accommodation and comply with applicable property, safety, registration, and tax requirements may apply. Publication is subject to StayCo's onboarding checks and listing standards.",
  },
  {
    audience: "Owners",
    category: "Joining StayCo",
    question: "What information may StayCo request?",
    answer:
      "StayCo may need identity and business details, evidence of ownership or management authority, relevant licences or registrations, tax identifiers, bank or payout information, and property safety information. Use only the secure onboarding route.",
  },
  {
    audience: "Owners",
    category: "Joining StayCo",
    question: "Can I set my own prices, rules, and cancellation policy?",
    answer:
      "Yes, within law, StayCo's listing standards, and the Owner Agreement. Disclose occupancy, visitor and pet rules, check-in and checkout times, fees, and optional charges before booking. Choose only an approved cancellation plan and do not change terms unilaterally for an existing confirmed booking.",
  },
  {
    audience: "Owners",
    category: "Managing bookings",
    question: "How do I receive and handle booking requests?",
    answer:
      "The Owner workspace shows requests, response deadlines, and confirmed stays. Review and accept or decline Request to Book reservations within the displayed window. Acceptance alone may not be final confirmation; required payment and StayCo Confirmed status must still follow.",
  },
  {
    audience: "Owners",
    category: "Managing bookings",
    question: "What does Instant Book mean for an Owner?",
    answer:
      "By enabling Instant Book, you authorize eligible reservations to be confirmed when disclosed conditions, inventory, and payment checks are satisfied. Keep availability, prices, and rules current, and do not cancel a confirmed guest because a different offer is more attractive.",
  },
  {
    audience: "Owners",
    category: "Managing bookings",
    question: "How can I prevent double bookings?",
    answer:
      "Update or synchronize availability promptly, review pending holds and confirmed reservations before offering dates manually, and notify StayCo immediately if a conflict occurs. Do not ask a guest to cancel on your behalf or pay more to keep a reservation.",
  },
  {
    audience: "Owners",
    category: "Managing bookings",
    question: "What if I cannot honour a confirmed booking?",
    answer:
      "Notify StayCo immediately, explain the reason, and help resolve the guest's stay. An Owner-caused cancellation is not a guest's voluntary cancellation. The guest should be offered the applicable refund or a clearly described alternative they freely accept.",
  },
  {
    audience: "Owners",
    category: "Payouts and claims",
    question: "When will I receive a payout?",
    answer:
      "The Owner Agreement and payout statement set the trigger, amount, deductions, and timing. Verification, bank processing, refunds, chargebacks, fraud review, or a legal hold can affect release. Use Owner support when an expected payout is delayed.",
  },
  {
    audience: "Owners",
    category: "Payouts and claims",
    question: "How do I submit a damage claim?",
    answer:
      "Use the Owner claims route within the applicable Owner Agreement period. Provide an itemized amount, date, photos or other evidence, and relevant guest correspondence. Distinguish actual damage or extraordinary cleaning from ordinary wear.",
  },
];

export function HelpPage() {
  const [audience, setAudience] = useState<Audience | "All">("All");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const visible = faqs.filter(
    (faq) =>
      (audience === "All" || faq.audience === audience) &&
      (!deferredSearch ||
        `${faq.category} ${faq.question} ${faq.answer}`.toLowerCase().includes(deferredSearch)),
  );
  const categories = [...new Set(visible.map((faq) => faq.category))];

  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          Help centre
        </p>
        <h1 className="mt-3 font-display text-5xl text-[var(--color-navy)] sm:text-6xl">
          How can we help?
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-[var(--color-muted-text)]">
          Find practical answers about stays, bookings, payments, cancellations, check-in, and
          managing a property.
        </p>

        <div className="mt-8 rounded-[28px] border border-[var(--color-border)] bg-white p-5 sm:p-4">
          <label className="block text-sm font-semibold text-[var(--color-navy)]">
            Search help topics
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Try refund, Instant Book, or check-in"
              className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-3 text-sm font-normal outline-none"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2" aria-label="Help audience">
            {(["All", "Guests", "Owners"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setAudience(item)}
                className={`focus-ring rounded-full px-4 py-2 text-sm font-semibold transition ${audience === item ? "bg-[var(--color-navy)] text-white" : "border border-[var(--color-border-strong)] text-[var(--color-navy)] hover:bg-[var(--color-surface)]"}`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <aside className="mt-6 rounded-[24px] border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-[var(--color-navy)]">
          <p className="font-semibold">Need urgent help at a property?</p>
          <p className="mt-1">
            For immediate danger or a medical emergency, contact local emergency services first. For
            a lockout, safety concern, or essential service failure, use the property's onsite
            number in your confirmation and report the issue to StayCo. Do not post identity
            documents or payment details in a public review.
          </p>
        </aside>

        <div className="mt-6 space-y-10">
          {categories.map((category) => (
            <section key={category}>
              <h2 className="font-display text-3xl text-[var(--color-navy)]">{category}</h2>
              <div className="mt-4 overflow-hidden rounded-[24px] border border-[var(--color-border)] bg-white">
                {visible
                  .filter((faq) => faq.category === category)
                  .map((faq) => (
                    <details
                      key={faq.question}
                      className="group border-b border-[var(--color-border)] last:border-b-0"
                    >
                      <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-[var(--color-navy)] sm:px-6">
                        {faq.question}
                        <span
                          aria-hidden="true"
                          className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--color-surface)] text-lg transition group-open:rotate-45"
                        >
                          +
                        </span>
                      </summary>
                      <p className="px-5 pb-5 text-sm leading-7 text-[var(--color-muted-text)] sm:px-6 sm:pb-6">
                        {faq.answer}
                      </p>
                    </details>
                  ))}
              </div>
            </section>
          ))}
          {!visible.length ? (
            <p className="rounded-2xl bg-[var(--color-surface)] p-4 text-center text-sm text-[var(--color-muted-text)]">
              No FAQ matched that search. Try another word or browse the policy links below.
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/cancellation-policy"
            className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
          >
            Cancellation policy
          </Link>
          <Link
            to="/terms-and-conditions"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Terms and Conditions
          </Link>
          <Link
            to="/privacy-policies"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Privacy Policies
          </Link>
          <Link
            to="/contact"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Contact StayCo
          </Link>
        </div>
      </div>
    </section>
  );
}
