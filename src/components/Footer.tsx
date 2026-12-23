import { Link } from "react-router-dom";
import { business } from "@/data/business";

const columns = [
  {
    title: "Explore",
    links: [
      ["Home", "/"],
      ["Search stays", "/search"],
      ["Pricing & Plans", "/pricing"],
      ["About StayCo", "/about"],
      ["Host with StayCo", "/host"],
    ],
  },
  {
    title: "Support",
    links: [
      ["Help centre", "/help"],
      ["Contact Us", "/contact"],
      ["Cancellation policy", "/cancellation-policy"],
    ],
  },
  {
    title: "Information",
    links: [
      ["Privacy Policies", "/privacy-policies"],
      ["Terms and Conditions", "/terms-and-conditions"],
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-navy)] text-white print:hidden">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1.25fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <h2 className="font-display text-3xl">StayCo</h2>
          <p className="mt-4 text-sm leading-7 text-white/72">
            A curated accommodation marketplace for private villas, farmstays, cottages, and weekend
            stays in India.
          </p>
          {business.supportEmail ? (
            <a
              href={`mailto:${business.supportEmail}`}
              className="focus-ring mt-5 inline-flex rounded text-xs text-white/70"
            >
              {business.supportEmail}
            </a>
          ) : null}
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-white/55">
              {column.title}
            </h3>
            <ul className="mt-4 space-y-3">
              {column.links.map(([label, to]) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="focus-ring rounded-full text-sm text-white/78 transition hover:text-white"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/65 sm:px-6">
        {business.legalEntity ? (
          <>
            <span>StayCo.app is operated by {business.legalEntity}</span>
            <br />
          </>
        ) : null}
        <span>Copyright © 2026 StayCo.app™. All rights reserved.</span>
      </div>
    </footer>
  );
}
