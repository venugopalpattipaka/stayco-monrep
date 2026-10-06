import { firestore } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";
import { adminOperation } from "@/services/operationsService";
import { collection, getCountFromServer, limit, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

type Metric = { label: string; value: number; detail: string; to: string };

const metricQueries = [
  [
    "Pending property reviews",
    "properties",
    "status",
    "in",
    ["submitted", "under_review"],
    "Needs a staff decision",
    "/admin/properties?status=submitted,under_review",
  ],
  [
    "Published properties",
    "properties",
    "status",
    "==",
    "published",
    "Visible to guests",
    "/admin/properties?status=published",
  ],
  [
    "Owner applications",
    "ownerApplications",
    "status",
    "==",
    "pending",
    "Awaiting review",
    "/admin/property-submissions?status=pending",
  ],
  [
    "Booking requests",
    "bookings",
    "status",
    "==",
    "requested",
    "Awaiting owner response",
    "/admin/bookings?status=requested",
  ],
  [
    "Confirmed bookings",
    "bookings",
    "status",
    "==",
    "confirmed",
    "Active confirmed stays",
    "/admin/bookings?status=confirmed",
  ],
  [
    "Pending payments",
    "payments",
    "status",
    "in",
    ["pending", "processing"],
    "Requires payment monitoring",
    "/admin/payments?status=pending,processing",
  ],
  [
    "Failed payments",
    "payments",
    "status",
    "==",
    "failed",
    "Requires finance review",
    "/admin/payments?status=failed",
  ],
  [
    "Open support cases",
    "supportCases",
    "status",
    "in",
    ["open", "assigned", "escalated"],
    "Support centre setup pending",
    "/admin/support?status=open,assigned,escalated",
  ],
] as const;

export function AdminDashboardPage() {
  const { role } = useAuth();
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [backfillStatus, setBackfillStatus] = useState("");
  const [backfilling, setBackfilling] = useState(false);
  const [migratingMedia, setMigratingMedia] = useState(false);

  useEffect(() => {
    const db = firestore;
    if (!db) return;
    void Promise.all(
      metricQueries.map(async ([label, source, field, operator, value, detail, to]) => {
        const result = await getCountFromServer(
          query(collection(db, source), where(field, operator, value)),
        );
        return { label, value: result.data().count, detail, to };
      }),
    )
      .then(setMetrics)
      .catch(() =>
        setError(
          "Dashboard metrics could not be loaded. Check your staff permissions and try again.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
            StayCo control
          </p>
          <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
            Operations overview
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Live counts from secured Firestore collections. Financial totals, payouts, and
            reconciliation follow their dedicated workflow milestones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {role === "super_admin" ? (
            <button
              type="button"
              disabled={backfilling}
              onClick={() => {
                setBackfilling(true);
                setBackfillStatus("");
                void adminOperation({ action: "backfill_business_ids" })
                  .then(() => setBackfillStatus("Missing Owner and Property IDs were assigned."))
                  .catch(() => setBackfillStatus("IDs could not be assigned. Please try again."))
                  .finally(() => setBackfilling(false));
              }}
              className="focus-ring rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {backfilling ? "Assigning IDs..." : "Assign missing IDs"}
            </button>
          ) : null}
          {role === "super_admin" ? (
            <button
              type="button"
              disabled={migratingMedia}
              onClick={() => {
                if (!window.confirm("Copy published Firebase images to R2 and update their URLs?")) return;
                setMigratingMedia(true);
                setBackfillStatus("");
                void (async () => {
                  let cursor = 0;
                  let reportId: string | undefined;
                  let result: { done?: boolean; cursor?: number; reportId?: string; [key: string]: unknown } = {};
                  do {
                    result = await adminOperation({
                      action: "migrate_public_media",
                      migrationCursor: cursor,
                      migrationBatchSize: 5,
                      ...(reportId ? { migrationReportId: reportId } : {}),
                    });
                    reportId = result.reportId;
                    cursor = Number(result.cursor ?? cursor);
                    setBackfillStatus(`Migrating images... ${JSON.stringify(result)}`);
                  } while (!result.done);
                  setBackfillStatus(`Media migration completed. Report: ${JSON.stringify(result)}.`);
                })()
                  .catch((reason) =>
                    setBackfillStatus(
                      `Media migration failed: ${reason instanceof Error ? reason.message : "unknown server error"}. Firebase originals were not deleted.`,
                    ),
                  )
                  .finally(() => setMigratingMedia(false));
              }}
              className="focus-ring rounded-full border border-[var(--color-navy)] bg-white px-4 py-2 text-sm font-semibold text-[var(--color-navy)] disabled:opacity-60"
            >
              {migratingMedia ? "Migrating images..." : "Migrate images to R2"}
            </button>
          ) : null}
          <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
            All time
          </span>
        </div>
      </div>
      {backfillStatus ? (
        <p role="status" className="mt-4 text-sm text-[var(--color-muted-text)]">
          {backfillStatus}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="h-32 animate-pulse rounded-2xl bg-white" />
            ))
          : metrics.map((metric) => (
              <Link
                key={metric.label}
                to={metric.to}
                aria-label={`View ${metric.label.toLowerCase()}`}
                className="focus-ring group rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-[var(--color-navy)] hover:shadow-md"
              >
                <p className="text-sm font-medium text-slate-600">{metric.label}</p>
                <p className="mt-4 font-display text-4xl text-[var(--color-navy)]">
                  {metric.value}
                </p>
                <p className="mt-2 text-xs text-slate-500">{metric.detail}</p>
                <p className="mt-4 text-xs font-semibold text-[var(--color-navy)] underline-offset-4 group-hover:underline">
                  View records
                </p>
              </Link>
            ))}
      </div>
      {!loading && !error && metrics.every((metric) => metric.value === 0) ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
          No operational records exist yet. The dashboard will populate as owners, properties,
          bookings, and payments are created.
        </div>
      ) : null}
    </section>
  );
}
