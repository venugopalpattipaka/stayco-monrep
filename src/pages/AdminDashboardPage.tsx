import { firestore } from "@/lib/firebase";
import { useAuth } from "@/features/auth/AuthProvider";
import { adminOperation } from "@/services/operationsService";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck2,
  Clock,
  CreditCard,
  FileCheck2,
  Fingerprint,
  Headphones,
  Home,
  RefreshCw,
  UploadCloud,
  type LucideIcon,
} from "lucide-react";

type MetricConfig = {
  label: string;
  source: string;
  field: string;
  operator: "==" | "in";
  value: string | string[];
  detail: string;
  to: string;
  icon: LucideIcon;
  colorScheme: {
    bg: string;
    text: string;
    border: string;
    iconBg: string;
  };
};

const METRIC_CONFIGS: MetricConfig[] = [
  {
    label: "Pending property reviews",
    source: "properties",
    field: "status",
    operator: "in",
    value: ["submitted", "under_review"],
    detail: "Needs a staff decision",
    to: "/admin/properties?status=submitted,under_review",
    icon: Clock,
    colorScheme: {
      bg: "bg-amber-50/60",
      text: "text-amber-800",
      border: "border-amber-200/80",
      iconBg: "bg-amber-100 text-amber-700",
    },
  },
  {
    label: "Published properties",
    source: "properties",
    field: "status",
    operator: "==",
    value: "published",
    detail: "Visible to guests on storefront",
    to: "/admin/properties?status=published",
    icon: Home,
    colorScheme: {
      bg: "bg-emerald-50/60",
      text: "text-emerald-800",
      border: "border-emerald-200/80",
      iconBg: "bg-emerald-100 text-emerald-700",
    },
  },
  {
    label: "Owner applications",
    source: "ownerApplications",
    field: "status",
    operator: "==",
    value: "pending",
    detail: "Awaiting host vetting",
    to: "/admin/property-submissions?status=pending",
    icon: Building2,
    colorScheme: {
      bg: "bg-blue-50/60",
      text: "text-blue-800",
      border: "border-blue-200/80",
      iconBg: "bg-blue-100 text-blue-700",
    },
  },
  {
    label: "Booking requests",
    source: "bookings",
    field: "status",
    operator: "==",
    value: "requested",
    detail: "Awaiting owner response",
    to: "/admin/bookings?status=requested",
    icon: CalendarCheck2,
    colorScheme: {
      bg: "bg-sky-50/60",
      text: "text-sky-800",
      border: "border-sky-200/80",
      iconBg: "bg-sky-100 text-sky-700",
    },
  },
  {
    label: "Confirmed bookings",
    source: "bookings",
    field: "status",
    operator: "==",
    value: "confirmed",
    detail: "Active confirmed stays",
    to: "/admin/bookings?status=confirmed",
    icon: FileCheck2,
    colorScheme: {
      bg: "bg-teal-50/60",
      text: "text-teal-800",
      border: "border-teal-200/80",
      iconBg: "bg-teal-100 text-teal-700",
    },
  },
  {
    label: "Pending payments",
    source: "payments",
    field: "status",
    operator: "in",
    value: ["pending", "processing"],
    detail: "Requires payment monitoring",
    to: "/admin/payments?status=pending,processing",
    icon: CreditCard,
    colorScheme: {
      bg: "bg-indigo-50/60",
      text: "text-indigo-800",
      border: "border-indigo-200/80",
      iconBg: "bg-indigo-100 text-indigo-700",
    },
  },
  {
    label: "Failed payments",
    source: "payments",
    field: "status",
    operator: "==",
    value: "failed",
    detail: "Requires finance review",
    to: "/admin/payments?status=failed",
    icon: AlertTriangle,
    colorScheme: {
      bg: "bg-rose-50/60",
      text: "text-rose-800",
      border: "border-rose-200/80",
      iconBg: "bg-rose-100 text-rose-700",
    },
  },
  {
    label: "Open support cases",
    source: "supportCases",
    field: "status",
    operator: "in",
    value: ["open", "assigned", "escalated"],
    detail: "Support centre setup pending",
    to: "/admin/support?status=open,assigned,escalated",
    icon: Headphones,
    colorScheme: {
      bg: "bg-violet-50/60",
      text: "text-violet-800",
      border: "border-violet-200/80",
      iconBg: "bg-violet-100 text-violet-700",
    },
  },
];

type LoadedMetric = {
  config: MetricConfig;
  count: number;
};

export function AdminDashboardPage() {
  const { role } = useAuth();
  const [metrics, setMetrics] = useState<LoadedMetric[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState("");
  const [backfilling, setBackfilling] = useState(false);
  const [migratingMedia, setMigratingMedia] = useState(false);

  const fetchMetrics = async () => {
    const db = firestore;
    if (!db) return;
    try {
      setError("");
      const results = await Promise.all(
        METRIC_CONFIGS.map(async (config) => {
          const snapshot = await getCountFromServer(
            query(collection(db, config.source), where(config.field, config.operator, config.value)),
          );
          return {
            config,
            count: snapshot.data().count,
          };
        }),
      );
      setMetrics(results);
    } catch {
      setError("Dashboard metrics could not be loaded. Check your staff permissions and try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void fetchMetrics();
  }, []);

  const handleManualRefresh = () => {
    setRefreshing(true);
    void fetchMetrics();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
              Live Operations
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">Real-time Firestore Engine</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500 max-w-3xl">
            Live counts from secured Firestore collections. Financial totals, payouts, and
            reconciliation follow their dedicated workflow milestones.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing || loading}
            aria-label="Refresh dashboard data"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#1b2e4b]" : "text-slate-400"}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          {role === "super_admin" && (
            <>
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                <Fingerprint className="h-3.5 w-3.5" />
                <span>{backfilling ? "Assigning IDs..." : "Assign missing IDs"}</span>
              </button>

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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#1b2e4b] shadow-xs transition hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{migratingMedia ? "Migrating images..." : "Migrate images to R2"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Operational Alerts / Status Messages */}
      {backfillStatus && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs font-medium text-blue-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-blue-600" />
          <span>{backfillStatus}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 animate-pulse rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              />
            ))
          : metrics.map(({ config, count }) => {
              const Icon = config.icon;
              return (
                <Link
                  key={config.label}
                  to={config.to}
                  aria-label={`View ${config.label.toLowerCase()}`}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600 leading-tight">
                        {config.label}
                      </span>
                      <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${config.colorScheme.iconBg}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
                      {count.toLocaleString()}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{config.detail}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-[#1b2e4b]">
                    <span>View records</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              );
            })}
      </div>

      {/* Empty State */}
      {!loading && !error && metrics.every((m) => m.count === 0) && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-2 text-sm font-semibold text-slate-800">No operational records exist yet</h3>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            The dashboard will automatically populate as owners, properties, bookings, and payments are created.
          </p>
        </div>
      )}
    </div>
  );
}

export default AdminDashboardPage;
