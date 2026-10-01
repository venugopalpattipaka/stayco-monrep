import { Link } from "react-router-dom";

type InfoPageProps = {
  eyebrow: string;
  title: string;
  introduction: string;
  sections: InfoSection[];
};

type InfoSection = {
  title: string;
  copy: string;
};

export function InfoPage({ eyebrow, title, introduction, sections }: InfoPageProps) {
  return (
    <section className="px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          {eyebrow}
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-5xl text-[var(--color-navy)] sm:text-6xl">
          {title}
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-[var(--color-muted-text)]">
          {introduction}
        </p>
        <div className="mt-6 space-y-6">
          {sections.map((section) => (
            <article
              key={section.title}
              className="rounded-[28px] border border-[var(--color-border)] bg-white p-4 shadow-[0_12px_35px_rgba(27,46,75,0.06)]"
            >
              <h2 className="font-display text-3xl text-[var(--color-navy)]">{section.title}</h2>
              <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
                {section.copy}
              </p>
            </article>
          ))}
        </div>
        <Link
          to="/"
          className="focus-ring mt-6 inline-flex rounded-full border border-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)] transition hover:bg-[var(--color-navy)] hover:text-white"
        >
          Return home
        </Link>
      </div>
    </section>
  );
}
