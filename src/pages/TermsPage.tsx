import { Link } from "react-router-dom";

const sections = [
  {
    title: "Using StayCo",
    paragraphs: [
      "These Terms govern use of the StayCo website, booking tools, customer support, and related services. By creating an account, publishing a listing, making a booking request, confirming a booking, or otherwise using StayCo, you agree to the version presented at that time.",
      "A property-specific cancellation policy, house rules, privacy notice, payment terms, and any relevant Owner Agreement also apply. If terms conflict, mandatory law applies first, followed by the booking confirmation and property terms saved with that confirmed booking.",
    ],
  },
  {
    title: "Accounts and eligibility",
    paragraphs: [
      "Users must be at least 18, legally able to enter a contract, and provide current, accurate information. Anyone booking for a group or acting for a business confirms they have authority to do so.",
      "Keep passwords and one-time codes private, maintain account security, and report suspected unauthorized access promptly. StayCo may request reasonable identity, contact, property, payment, tax, or authority information to protect users and meet legal obligations.",
    ],
  },
  {
    title: "Listings and the accommodation provider",
    paragraphs: [
      "Unless a listing clearly says otherwise, the identified Owner provides and controls the accommodation, onsite services, admission, safety, and legal compliance. StayCo supplies discovery, reservation-status, payment-support, communication, and support tools.",
      "Owners must keep listings accurate and disclose material features, occupancy, check-in and checkout times, house rules, safety information, cancellation policy, taxes, mandatory fees, deposits, and paid add-ons. A verification badge is not an insurance policy or unconditional guarantee.",
    ],
  },
  {
    title: "When a booking is confirmed",
    paragraphs: [
      "For Instant Book, a stay is confirmed only after StayCo verifies required payment or an approved payment arrangement, validates inventory, and issues a booking reference. For Request to Book, the Owner must accept, the Guest must complete required payment in time, and StayCo must issue Confirmed status.",
      "A payment-provider success screen, debit alert, or browser message alone does not confirm a booking. If money is debited without confirmation, do not pay again. Check the account or contact support so the payment and booking records can be reconciled.",
    ],
  },
  {
    title: "Prices, payments, and records",
    paragraphs: [
      "Before payment, checkout shows the final payable amount and separately identifies applicable prices, taxes, fees, deposits, discounts, add-ons, and any lawful onsite charge. The agreed price for a confirmed booking cannot be increased unilaterally.",
      "Do not make or request an off-platform payment for a StayCo reservation unless the listing and confirmation expressly permit a disclosed onsite charge. StayCo and its payment partners may delay, reject, hold, or reverse a payment for security, regulatory, provider, or reconciliation reasons.",
    ],
  },
  {
    title: "Guest rights and responsibilities",
    paragraphs: [
      "Guests have the right to clear listing information, total price, saved cancellation terms, a durable confirmation, the confirmed accommodation and material amenities, and a remedy where a stay is unavailable or materially different from the listing.",
      "The lead Guest is responsible for accurate identity, contact, payment, arrival, and guest-count information; for ensuring accompanying guests follow disclosed rules; and for reasonable care of the property. Unauthorized events, concealed guests or pets, safety-device tampering, unlawful conduct, harassment, and fraudulent claims are prohibited.",
    ],
  },
  {
    title: "Cancellations, changes, and service issues",
    paragraphs: [
      "The property cancellation policy shown at checkout and saved with the confirmation governs a voluntary Guest cancellation. Before cancellation, StayCo shows the relevant cutoff, time zone, refund, retained amount, and treatment of fees, taxes, deposits, coupons, and add-ons.",
      "A change is effective only when approved and the Guest accepts the revised price and policy terms. If an Owner cancels, cannot provide the stay, or materially fails to supply what was agreed, the Guest's voluntary cancellation tier does not limit the applicable contractual or legal remedy.",
    ],
  },
  {
    title: "Damage, deposits, and claims",
    paragraphs: [
      "A security deposit must be disclosed before booking and remains refundable except for a lawful, evidenced deduction. It cannot be treated as an automatic cancellation penalty or used for ordinary wear, routine cleaning, or an unproven loss.",
      "A Guest may be responsible for actual damage, loss, or extraordinary cleaning caused by the Guest or invitees beyond ordinary wear. Before collecting a disputed amount, the Owner or StayCo must identify the event, amount, and evidence and give the Guest a reasonable opportunity to respond.",
    ],
  },
  {
    title: "Owner and platform responsibilities",
    paragraphs: [
      "Owners may set lawful pricing, availability, occupancy, and house rules, but must honour confirmed bookings or resolve them lawfully. An Owner must not cancel to seek a higher rate or make a materially inferior substitution without the Guest's informed consent.",
      "StayCo may review, verify, rank, pause, restrict, or remove listings and accounts for quality, safety, fraud prevention, legal compliance, or a breach of these Terms. StayCo will use reasonable processes to maintain accurate booking status, present material terms before commitment, process authorized transactions, and preserve accepted policy versions.",
    ],
  },
  {
    title: "Content, conduct, and privacy",
    paragraphs: [
      "Reviews must reflect genuine experiences. Users may not submit false, discriminatory, threatening, privacy-invasive, unlawful, or extortionate content, manipulate reviews or availability, misuse personal data, scrape the platform, introduce malicious code, or circumvent booking and security controls.",
      "StayCo processes personal data for the lawful purposes described in its Privacy Notice. Owners may use Guest information only for legitimate booking, safety, support, payment, and legal purposes, not for unrelated marketing or public disclosure.",
    ],
  },
  {
    title: "Support, complaints, and legal terms",
    paragraphs: [
      "Report booking, payment, property, refund, or safety issues through the Help Centre with the booking reference and available evidence. Consumers retain rights and remedies available under applicable law, including access to consumer commissions, courts, and payment-dispute processes.",
      "These Terms are governed by the laws of India, without limiting non-waivable consumer rights. StayCo may update terms prospectively for legal, safety, product, or business changes; an update does not rewrite the price, cancellation policy, or material rights of an existing confirmed booking without agreement or a legal requirement.",
    ],
  },
];

export function TermsPage() {
  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          StayCo terms
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl text-[var(--color-navy)] sm:text-6xl">
          Terms and Conditions.
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-[var(--color-muted-text)]">
          These terms explain how StayCo works for guests, owners, and the platform, including how
          bookings form, what each party is responsible for, and how support and refunds are
          handled.
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <TermPoint
            title="Clear before payment"
            copy="See material listing details, total price, cancellation terms, house rules, and booking conditions before you commit."
          />
          <TermPoint
            title="Confirmed means confirmed"
            copy="A stay is confirmed only when StayCo verifies the required conditions and issues a booking reference."
          />
          <TermPoint
            title="Consumer rights remain"
            copy="Nothing in these terms removes a right or remedy that applicable law does not allow a user to waive."
          />
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {sections.map((section) => (
            <article
              key={section.title}
              className="rounded-[28px] border border-[var(--color-border)] bg-white p-4 shadow-[0_12px_35px_rgba(27,46,75,0.06)] sm:p-5"
            >
              <h2 className="font-display text-3xl text-[var(--color-navy)]">{section.title}</h2>
              <div className="mt-4 space-y-4 text-sm leading-7 text-[var(--color-muted-text)]">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </article>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/cancellation-policy"
            className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
          >
            Cancellation and refund policy
          </Link>
          <Link
            to="/privacy-policies"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Privacy Policies
          </Link>
          <Link
            to="/help"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Help Centre
          </Link>
        </div>
      </div>
    </section>
  );
}

function TermPoint({ title, copy }: { title: string; copy: string }) {
  return (
    <article className="rounded-[24px] bg-[var(--color-surface)] p-5">
      <h2 className="font-semibold text-[var(--color-navy)]">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{copy}</p>
    </article>
  );
}
