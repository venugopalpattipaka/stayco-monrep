import { Link } from "react-router-dom";

const sections = [
  {
    title: "Information we collect",
    paragraphs: [
      "When you create an account or contact us, we may collect your name, email address, mobile number, sign-in information, communication preferences, messages, and support attachments. When you book, we may collect travel dates, destination, selected property, guest count, arrival information, requests, and feedback you choose to provide.",
      "We also record booking requests, confirmations, cancellations, policy versions accepted, charges, payment and refund references, support decisions, and other events needed for a reliable transaction history. When you use StayCo, we may collect IP address, browser and device information, session identifiers, pages visited, approximate network location, timestamps, error reports, and interactions with search and forms.",
    ],
  },
  {
    title: "Why we use information",
    paragraphs: [
      "We use information to create and protect accounts; show and improve listings; calculate prices; communicate with guests and owners; manage bookings, payments, refunds, and payouts; issue records; respond to complaints; prevent fraud; protect users; and meet legal obligations.",
      "Where consent is required, we ask for specific permission and provide a way to withdraw it. Withdrawing optional marketing permission does not cancel an existing booking. If information essential to a requested service is unavailable, we may be unable to provide that part of the service.",
    ],
  },
  {
    title: "How booking data is shared",
    paragraphs: [
      "Before confirmation, an owner receives only the details needed to consider a booking request, such as dates, guest count, and relevant questions or suitability requirements. After confirmation, the owner may receive the lead guest's name and contact path, dates, guest count, agreed services, necessary arrival details, and relevant payment-status information.",
      "Owners do not receive your full payment-card number or access to your complete StayCo account. Owners must use booking information only to provide and support the stay, meet lawful onsite requirements, and resolve a relevant issue. They may not add guests to unrelated marketing lists or resell StayCo guest information.",
    ],
  },
  {
    title: "Payments and financial information",
    paragraphs: [
      "Payments may be handled by a regulated payment gateway or bank. In a hosted or embedded payment flow, that provider collects the card, UPI, or banking credentials needed to authorize payment. StayCo receives transaction references and limited details needed for booking status, reconciliation, refunds, fraud checks, and accounting.",
      "We never ask for a card security code, bank password, or one-time password by email, chat, or phone to make a booking or receive a refund. Owner payout details are used to verify accounts, transfer funds, manage refunds or chargebacks, issue statements, and meet tax requirements.",
    ],
  },
  {
    title: "Cookies and communications",
    paragraphs: [
      "StayCo may use essential cookies or local storage for sign-in, session continuity, security, language choice, and booking flow. Analytics, advertising, personalization, or embedded third-party content may use identifiers only when enabled and subject to the choices and notices required by law.",
      "We may send necessary booking, security, payment, refund, safety, and support messages through the contact channels connected to your account or booking. Marketing messages are separate and use the consent and unsubscribe process required for the relevant channel.",
    ],
  },
  {
    title: "Who may receive information",
    paragraphs: [
      "We may share the minimum relevant information with the applicable owner and authorized onsite staff; payment, payout, refund, identity, and fraud-prevention providers; cloud hosting, support, communication, analytics, and software vendors; professional advisers and insurers; and authorities where disclosure is required or permitted by law.",
      "We do not share guest identity or booking records with an unrelated advertiser for its own direct marketing without the permission or other lawful basis required. Some authorized providers may process data outside India; we assess safeguards and applicable transfer restrictions for those services.",
    ],
  },
  {
    title: "Retention and security",
    paragraphs: [
      "We retain personal information only for as long as reasonably needed for the purposes described here or for a longer period required or permitted by law. Retention depends on the record, whether an account or booking is active, payment and tax obligations, safety or fraud concerns, disputes, and legal retention requirements.",
      "We use reasonable technical and organizational safeguards, including access restrictions, secure authentication, protective storage and transmission methods, monitoring, backups, vendor controls, and incident procedures. No online system is risk-free, so keep credentials and one-time codes private and report suspicious activity promptly.",
    ],
  },
  {
    title: "Your choices and rights",
    paragraphs: [
      "Depending on the law in force and your circumstances, you may ask about the personal data we process and with whom it has been shared; request correction, completion, updating, or erasure where retention is no longer justified; withdraw consent; make a privacy grievance; or nominate another person to exercise certain rights on your behalf.",
      "We may verify identity and ask for clarification before acting on a request. We will explain a lawful refusal or partial response and any available escalation route. You can use available account controls to update profile fields and change optional preferences; a request to delete an account does not itself cancel a confirmed stay or unpaid obligation.",
    ],
  },
  {
    title: "Children and accompanying guests",
    paragraphs: [
      "StayCo accounts and bookings are intended for adults aged 18 or older. A parent or responsible adult may include a child in a family booking and provide only the information needed for occupancy, pricing, safety, or legally required check-in.",
      "We do not knowingly allow a child to open a StayCo account or use a child's information for targeted marketing. A lead guest who provides another adult's information should tell that person about the booking and this policy.",
    ],
  },
  {
    title: "Automated checks and external services",
    paragraphs: [
      "We may use rules or automated signals to detect duplicate bookings, suspicious payments, account abuse, security incidents, listing anomalies, and to rank search results. You can seek human review of a material account, refund, or payout dispute through support, subject to urgent safety needs and legal restrictions.",
      "Links to an owner website, maps, messaging service, payment flow, or social network may take you to another provider with its own privacy practices. Keeping booking changes and material service issues in StayCo's supported channels helps preserve a reliable support record.",
    ],
  },
];

export function PrivacyPage() {
  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          StayCo privacy
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl text-[var(--color-navy)] sm:text-6xl">
          Privacy Policies.
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-[var(--color-muted-text)]">
          This policy explains the personal information StayCo uses when you browse, create an
          account, book a stay, list a property, or contact support, along with the choices
          available to you.
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <PrivacyPoint
            title="Only what is needed"
            copy="We collect information needed for accounts, bookings, payments, safety, support, and lawful operations."
          />
          <PrivacyPoint
            title="Booking data is limited"
            copy="Owners receive only the information reasonably needed to evaluate, provide, and support a stay."
          />
          <PrivacyPoint
            title="No OTPs for refunds"
            copy="StayCo will never ask for your bank password, card security code, or one-time password to release a refund."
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

        <p className="mt-6 max-w-4xl text-sm leading-7 text-[var(--color-muted-text)]">
          We may revise this policy as the service, vendors, or law changes. A revised version will
          show a new effective date, and material changes will receive additional notice or consent
          where required.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/help"
            className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
          >
            Privacy help
          </Link>
          <Link
            to="/terms-and-conditions"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Terms and Conditions
          </Link>
          <Link
            to="/cancellation-policy"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Cancellation policy
          </Link>
        </div>
      </div>
    </section>
  );
}

function PrivacyPoint({ title, copy }: { title: string; copy: string }) {
  return (
    <article className="rounded-[24px] bg-[var(--color-surface)] p-5">
      <h2 className="font-semibold text-[var(--color-navy)]">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{copy}</p>
    </article>
  );
}
