import { Link } from "react-router-dom";

const plans = [
  {
    name: "Flexible",
    rows: [
      ["At least 48 hours before check-in", "100% refund"],
      ["Less than 48 hours before check-in, but before check-in", "50% refund"],
      ["At or after check-in, including no-show", "No voluntary-cancellation refund"],
    ],
  },
  {
    name: "Standard",
    rows: [
      ["At least 7 days before check-in", "100% refund"],
      ["Less than 7 days but at least 72 hours before check-in", "50% refund"],
      ["Less than 72 hours before check-in, including no-show", "No voluntary-cancellation refund"],
    ],
  },
  {
    name: "Strict",
    rows: [
      ["At least 14 days before check-in", "100% refund"],
      ["Less than 14 days but at least 7 days before check-in", "50% refund"],
      ["Less than 7 days before check-in, including no-show", "No voluntary-cancellation refund"],
    ],
  },
];

export function CancellationPolicyPage() {
  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          StayCo policy
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl text-[var(--color-navy)] sm:text-6xl">
          Cancellation and refund policy.
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-[var(--color-muted-text)]">
          Every property has a cancellation plan shown on its listing, at checkout, and in your
          booking confirmation. The plan saved with a confirmed booking applies to that stay.
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <PolicyPoint
            title="Confirm first"
            copy="A booking is confirmed only after StayCo verifies payment, confirms availability, and issues a booking reference."
          />
          <PolicyPoint
            title="See the amount first"
            copy="Before you cancel, we show the cutoff used and the refund or amount retained."
          />
          <PolicyPoint
            title="Local check-in time"
            copy="Cancellation cutoffs are measured from the property's stated check-in time, normally in IST for Indian stays."
          />
        </div>

        <section className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
            Approved plans
          </p>
          <h2 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
            Choose with clarity
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--color-muted-text)]">
            Your property's selected plan appears before payment. Refund percentages apply to the
            eligible booking amount, including mandatory cleaning charges, service fees, and taxes
            attributable to them, subject to applicable law.
          </p>
          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            {plans.map((plan) => (
              <article
                key={plan.name}
                className="overflow-hidden rounded-[26px] border border-[var(--color-border)] bg-white"
              >
                <h3 className="bg-[var(--color-navy)] px-5 py-4 font-display text-2xl text-white">
                  {plan.name}
                </h3>
                <dl className="divide-y divide-[var(--color-border)]">
                  {plan.rows.map(([cutoff, refund]) => (
                    <div key={cutoff} className="p-5">
                      <dt className="text-sm leading-6 text-[var(--color-muted-text)]">{cutoff}</dt>
                      <dd className="mt-2 text-sm font-semibold text-[var(--color-navy)]">
                        {refund}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <PolicySection title="What happens when you cancel">
            <p>
              Complete your cancellation request in your StayCo account. The time we receive the
              completed request determines the applicable refund tier.
            </p>
            <p>
              A pending Request to Book can be withdrawn before the host accepts without a property
              cancellation penalty. An unpaid or expired request is not a confirmed booking.
            </p>
            <p>
              Changes to dates, guest count, property, or add-ons need approval. Until then, the
              original booking remains in force.
            </p>
          </PolicySection>
          <PolicySection title="Deposits, add-ons, and early departure">
            <p>
              A refundable security deposit is returned separately unless there is a documented,
              legally recoverable deduction for damage or missing items beyond ordinary wear.
            </p>
            <p>
              Optional third-party add-ons may have their own disclosed policy. Promotional credits
              follow their promotion terms and are not automatically redeemable for cash.
            </p>
            <p>
              Unused nights after check-in and voluntary early departure are not automatically
              refundable. We will still assess issues where accommodation was not supplied as
              agreed.
            </p>
          </PolicySection>
          <PolicySection title="If a host cancels or the stay is materially different">
            <p>
              If a host cancels a confirmed stay, cannot provide it, or the property is materially
              different from the agreed listing, you may reject a replacement and receive a full
              refund of amounts collected for the affected accommodation, mandatory fees, and taxes.
            </p>
            <p>
              If you choose an alternative, we will show its location, amenities, price, and policy
              before you agree. Your selected cancellation plan does not reduce these protections.
            </p>
          </PolicySection>
          <PolicySection title="Refund timing and help">
            <p>
              Once a cancellation or refund decision is accepted, StayCo or the responsible merchant
              normally submits the approved refund to the original payment method within five
              business days.
            </p>
            <p>
              Your bank or payment provider controls when the credit appears. For normal Razorpay
              refunds, this may take about 7 to 10 business days after initiation.
            </p>
            <p>
              If a refund is missing or incorrect, contact the Help Centre with your booking and
              payment references. Never share a one-time password to receive a refund.
            </p>
          </PolicySection>
        </div>

        <p className="mt-6 max-w-4xl text-sm leading-7 text-[var(--color-muted-text)]">
          Mandatory consumer rights and remedies are not limited by this policy. Emergency, safety,
          or service issues are assessed based on the booking, evidence, and applicable law.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/help"
            className="focus-ring inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
          >
            Visit Help Centre
          </Link>
          <Link
            to="/terms-and-conditions"
            className="focus-ring inline-flex rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Read Terms and Conditions
          </Link>
        </div>
      </div>
    </section>
  );
}

function PolicyPoint({ title, copy }: { title: string; copy: string }) {
  return (
    <article className="rounded-[24px] bg-[var(--color-surface)] p-5">
      <h2 className="font-semibold text-[var(--color-navy)]">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{copy}</p>
    </article>
  );
}

function PolicySection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[28px] border border-[var(--color-border)] bg-white p-4 sm:p-5">
      <h2 className="font-display text-3xl text-[var(--color-navy)]">{title}</h2>
      <div className="mt-4 space-y-4 text-sm leading-7 text-[var(--color-muted-text)]">
        {children}
      </div>
    </section>
  );
}
