import { Link } from "react-router-dom";
import type { Property } from "@/types/property";

const groups = [
  {
    label: "Children & beds",
    match: /child|infant|crib|cot\b|extra bed/i,
    icon: "M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-3a6 6 0 0 1 12 0v3M18 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM15 20v-2a3 3 0 0 1 6 0v2",
  },
  {
    label: "Age requirement",
    match: /age|years old/i,
    icon: "M12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 23V12H6a6 6 0 0 1 12 0h-2v11M12 15v8",
  },
  {
    label: "Pets",
    match: /pet|animal/i,
    icon: "M8 14c-5 6-1 8 4 5 5 3 9 1 4-5-2-3-6-3-8 0ZM4 8h.01M9 5h.01M15 5h.01M20 8h.01",
  },
  {
    label: "Smoking",
    match: /smok|vaping|tobacco/i,
    icon: "M3 14h15v5H3zM21 14v5M16 3c-3 3 4 4 1 7M3 3l18 18",
  },
  {
    label: "Parties & events",
    match: /part(y|ies)|event|noise|quiet/i,
    icon: "M5 10h14v12H5zM8 10V6h8v4M12 1v2M4 3l2 2M20 3l-2 2",
  },
];
function RuleIcon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

export default function PropertyHouseRules({
  property,
  availabilityAnchor,
}: {
  property: Property;
  availabilityAnchor: string;
}) {
  const grouped = groups.map((group) => ({ ...group, rules: [] as string[] }));
  const other: string[] = [];
  for (const rule of property.houseRules) {
    const group = grouped.find((item) => item.match.test(rule));
    (group ? group.rules : other).push(rule);
  }
  const rowClass = "grid gap-2 py-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-5";
  const labelClass = "flex items-center gap-2 text-sm font-semibold";
  return (
    <section id="house-rules" aria-labelledby="house-rules-heading" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="house-rules-heading" className="text-xl font-semibold">
          House rules
        </h2>
        <a
          href={`#${availabilityAnchor}`}
          className="focus-ring rounded-md bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
        >
          See availability
        </a>
      </div>
      <dl className="divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)] bg-white px-4 text-sm">
        <div className="grid gap-0 border-b border-[var(--color-border)] sm:grid-cols-2">
          <div className="grid gap-2 py-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center sm:border-r sm:border-[var(--color-border)] sm:pr-5">
            <dt className={labelClass}>
              <RuleIcon path="M14 3h6v18h-6M3 12h12M10 7l5 5-5 5" />
              Check-in
            </dt>
            <dd>{property.checkIn || "Confirm check-in time with the host."}</dd>
          </div>
          <div className="grid gap-2 py-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center sm:pl-5">
            <dt className={labelClass}>
              <RuleIcon path="M10 3H4v18h6M9 12h12M16 7l5 5-5 5" />
              Check-out
            </dt>
            <dd>{property.checkOut || "Confirm check-out time with the host."}</dd>
          </div>
        </div>
        <div id="cancellation-policy" className={`${rowClass} scroll-mt-24`}>
          <dt className={labelClass}>
            <RuleIcon path="M12 8h.01M12 11v6M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20" />
            Cancellation / prepayment
          </dt>
          <dd className="space-y-2 leading-6">
            <p>
              {property.cancellationPolicy ||
                "Check the cancellation conditions for your selected unit."}
            </p>
            <Link to="/cancellation-policy" className="focus-ring underline underline-offset-2">
              Read the cancellation policy
            </Link>
            <p className="text-xs text-[var(--color-muted-text)]">
              Review payment terms before confirming your reservation.
            </p>
          </dd>
        </div>
        {grouped.map((group) => (
          <div key={group.label} className={rowClass}>
            <dt className={labelClass}>
              <RuleIcon path={group.icon} />
              {group.label}
            </dt>
            <dd className="space-y-2 leading-6">
              {group.rules.length ? (
                group.rules.map((rule) => <p key={rule}>{rule}</p>)
              ) : (
                <p className="text-[var(--color-muted-text)]">
                  Not specified by the host. Please confirm before booking.
                </p>
              )}
            </dd>
          </div>
        ))}
        {other.length > 0 && (
          <div className={rowClass}>
            <dt className={labelClass}>
              <RuleIcon path="m5 12 4 4L19 6" />
              Additional house rules
            </dt>
            <dd>
              <ul className="list-disc space-y-2 pl-4">
                {other.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
