import { useState } from "react";
import { Modal } from "./Modal";

const categories = [
  "Location",
  "Cleanliness",
  "Value for money",
  "Facilities",
  "Comfort",
  "Staff",
  "WiFi",
] as const;
type Category = (typeof categories)[number];
export type GuestReview = {
  id: string;
  name: string;
  country?: string;
  text: string;
  score: number;
  categories: Partial<Record<Category, number>>;
  topics: string[];
};
const topics = ["Cleanliness", "Room", "Breakfast", "Location", "Comfort"];
const validScore = (score: number | undefined): score is number =>
  typeof score === "number" && Number.isFinite(score) && score >= 1 && score <= 10;

export default function GuestReviews({
  reviews = [],
  availabilityAnchor = "availability",
}: {
  reviews?: GuestReview[];
  availabilityAnchor?: string;
}) {
  const [topic, setTopic] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const rated = reviews.filter((review) => validScore(review.score));
  const average = rated.length
    ? rated.reduce((sum, review) => sum + review.score, 0) / rated.length
    : null;
  const filtered = topic ? rated.filter((review) => review.topics.includes(topic)) : rated;
  function card(review: GuestReview) {
    return (
      <article
        key={review.id}
        className="min-w-0 rounded-lg border border-[var(--color-border)] bg-white p-4"
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-navy)] font-semibold text-white"
          >
            {review.name.charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{review.name}</p>
            {review.country && (
              <p className="text-xs text-[var(--color-muted-text)]">{review.country}</p>
            )}
          </div>
          <span className="rounded bg-[var(--color-surface)] px-2 py-1 text-sm font-semibold">
            {review.score.toFixed(1)}
          </span>
        </div>
        <p className={`mt-3 text-sm leading-6 ${expanded === review.id ? "" : "line-clamp-3"}`}>
          {review.text}
        </p>
        {review.text.length > 160 && (
          <button
            type="button"
            className="focus-ring mt-2 text-sm font-semibold text-blue-700"
            onClick={() => setExpanded(expanded === review.id ? null : review.id)}
          >
            {expanded === review.id ? "Read less" : "Read more"}
          </button>
        )}
      </article>
    );
  }
  return (
    <section
      id="guest-reviews"
      aria-labelledby="reviews-heading"
      className="scroll-mt-24 rounded-xl border border-[var(--color-border)] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reviews-heading" className="text-xl font-semibold text-[var(--color-navy)]">
          Guest reviews
        </h2>
        <a
          href={`#${availabilityAnchor}`}
          className="focus-ring rounded-md bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
        >
          See availability
        </a>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span
          className="grid min-h-9 min-w-9 place-items-center rounded-t-lg rounded-br-lg bg-[var(--color-navy)] px-2 font-semibold text-white"
          aria-label={average === null ? "Not rated" : `${average.toFixed(1)} out of 10`}
        >
          {average === null ? "—" : average.toFixed(1)}
        </span>
        <span className="font-semibold">
          {average === null
            ? "Not rated yet"
            : average >= 9
              ? "Wonderful"
              : average >= 8
                ? "Very good"
                : average >= 7
                  ? "Good"
                  : "Guest rating"}
        </span>
        <span className="text-[var(--color-muted-text)]">{rated.length} reviews</span>
        {rated.length > 0 && (
          <button
            type="button"
            onClick={() => setAllOpen(true)}
            className="focus-ring text-blue-700 underline"
          >
            Read all reviews
          </button>
        )}
      </div>
      <h3 className="mt-6 text-sm font-semibold">Categories</h3>
      <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => {
          const scores = rated.map((review) => review.categories[category]).filter(validScore);
          const score = scores.length
            ? scores.reduce((sum, value) => sum + value, 0) / scores.length
            : null;
          return (
            <div key={category}>
              <div className="mb-1.5 flex justify-between gap-2 text-xs">
                <span>{category}</span>
                <span className="text-[var(--color-muted-text)]">
                  {score === null ? "Not rated" : score.toFixed(1)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-border)]">
                {score !== null && (
                  <div
                    className="h-full rounded-full bg-[var(--color-navy)]"
                    style={{ width: `${score * 10}%` }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      <h3 className="mt-6 text-sm font-semibold">Select topics to read reviews</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        {topics.map((item) => (
          <button
            key={item}
            type="button"
            disabled={!rated.some((review) => review.topics.includes(item))}
            aria-pressed={topic === item}
            onClick={() => setTopic(topic === item ? null : item)}
            className={`focus-ring rounded-full border px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 ${topic === item ? "border-[var(--color-navy)] bg-[var(--color-navy)] text-white" : "border-[var(--color-border-strong)]"}`}
          >
            {topic === item ? "−" : "+"} {item}
          </button>
        ))}
      </div>
      <h3 className="mt-6 text-sm font-semibold">See what guests loved the most</h3>
      {filtered.length ? (
        <div className="mt-3 grid gap-3 md:grid-cols-3">{filtered.slice(0, 3).map(card)}</div>
      ) : (
        <div
          role="status"
          className="mt-3 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] px-4 py-6 text-sm text-[var(--color-muted-text)]"
        >
          {rated.length
            ? "No reviews match this topic."
            : "Guest reviews are not available for this property yet. Ratings and guest experiences will appear here when available."}
        </div>
      )}
      {rated.length > 0 && (
        <button
          type="button"
          onClick={() => setAllOpen(true)}
          className="focus-ring mt-4 rounded-md border border-[var(--color-navy)] px-4 py-2 text-sm font-semibold"
        >
          Read all reviews
        </button>
      )}
      {allOpen && (
        <Modal title="Guest reviews" onClose={() => setAllOpen(false)}>
          <div className="space-y-3">{filtered.map(card)}</div>
        </Modal>
      )}
    </section>
  );
}
