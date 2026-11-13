import { firestore, firebaseFunctions } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";
import {
  adminOperation,
  getAdminDirectory,
  type AdminDirectory,
} from "@/services/operationsService";
import { useAuth } from "@/features/auth/AuthProvider";
import { AdminManualCreateModal } from "@/components/AdminManualCreateModal";
import { AdminStaffCreateModal } from "@/components/AdminStaffCreateModal";
import AdminEmailTest from "@/components/AdminEmailTest";
import { Modal } from "@/components/Modal";
import { isStaffRole, roleLabel } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Filter,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";

type RecordRow = { id: string; data: Record<string, unknown> };
type UserDirectory = AdminDirectory;
type PendingAction = {
  id: string;
  action: Parameters<typeof adminOperation>[0]["action"];
  status: string;
  requireReason: boolean;
};

function readableAdminError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : "Action failed.";
  return message.replace(/\s*\[\d{3}\]\s*$/, "");
}

function submittedProperty(data: Record<string, unknown>) {
  const profile = data.propertyProfile;
  return profile && typeof profile === "object" ? (profile as Record<string, unknown>) : {};
}

function userRole(data: Record<string, unknown>) {
  return typeof data.role === "string" ? data.role : "guest";
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  if (["published", "approved", "active", "verified"].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        <span className="capitalize">{status.replace(/_/g, " ")}</span>
      </span>
    );
  }
  if (["pending", "submitted", "under_review", "requested"].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <Clock className="h-3 w-3" />
        <span className="capitalize">{status.replace(/_/g, " ")}</span>
      </span>
    );
  }
  if (["suspended", "rejected", "failed", "cancelled"].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <XCircle className="h-3 w-3" />
        <span className="capitalize">{status.replace(/_/g, " ")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      <span className="capitalize">{status ? status.replace(/_/g, " ") : "-"}</span>
    </span>
  );
}

export function AdminPage({
  title,
  collectionName = "properties",
  reviewQueueOnly = false,
  directory,
}: {
  title: string;
  collectionName?: string;
  reviewQueueOnly?: boolean;
  directory?: UserDirectory;
}) {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRecordId = searchParams.get("record");
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [modalMode, setModalMode] = useState<"property" | "owner" | "staff" | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [approvers, setApprovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  // Fetch approvers for properties and owner applications
  useEffect(() => {
    if (
      !firebaseFunctions ||
      !["properties", "ownerApplications"].includes(collectionName) ||
      !records.length
    )
      return;
    let active = true;
    httpsCallable<unknown, Record<string, string>>(
      firebaseFunctions,
      "adminWorkspace",
    )({ action: "approvers", collection: collectionName, ids: records.map((r) => r.id) })
      .then((result) => {
        if (active) setApprovers(result.data);
      })
      .catch(() => {
        if (active) setApprovers({});
      });
    return () => {
      active = false;
    };
  }, [records, collectionName]);

  // Load records
  useEffect(() => {
    const db = firestore;
    if (!db) return;
    let cancelled = false;
    setError(null);
    setLoading(true);
    setRecords([]);
    const loadRecords = directory
      ? getAdminDirectory(directory).then((items) =>
          items.map((item) => ({ id: item.id, data: item })),
        )
      : selectedRecordId && !selectedRecordId.includes("/")
        ? getDoc(doc(db, collectionName, selectedRecordId)).then((item) =>
            item.exists() ? [{ id: item.id, data: item.data() }] : [],
          )
        : getDocs(
            query(collection(db, collectionName), orderBy("createdAt", "desc"), limit(50)),
          ).then((result) => result.docs.map((item) => ({ id: item.id, data: item.data() })));
    void loadRecords
      .then((rows) => {
        if (!cancelled)
          setRecords(
            collectionName === "ownerApplications"
              ? rows.filter((row) => row.data.status !== "draft")
              : rows,
          );
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "Records could not be loaded.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [collectionName, directory, selectedRecordId]);

  async function runAction(
    id: string,
    action: Parameters<typeof adminOperation>[0]["action"],
    status: string,
    note: string,
  ) {
    setBusy(id);
    try {
      const approvingChanges = action === "property_update" && status === "approve_changes";
      await adminOperation(
        approvingChanges
          ? { action, targetId: id, applyPendingChanges: true, note }
          : { action, targetId: id, status, note },
      );
      setRecords((current) => {
        if (reviewQueueOnly && action === "owner_application_status" && status === "approved") {
          return current.filter((record) => record.id !== id);
        }
        if (action === "property_verify") {
          return current.map((record) =>
            record.id === id
              ? { ...record, data: { ...record.data, verificationStatus: status } }
              : record,
          );
        }
        return current.map((record) => {
          if (record.id !== id) return record;
          if (approvingChanges) {
            const pending =
              record.data.pendingChanges && typeof record.data.pendingChanges === "object"
                ? (record.data.pendingChanges as Record<string, unknown>)
                : {};
            const data = { ...record.data, ...pending };
            delete data.pendingChanges;
            delete data.pendingChangeStatus;
            delete data.pendingChangesUpdatedAt;
            return { ...record, data };
          }
          return { ...record, data: { ...record.data, status } };
        });
      });
    } catch (reason) {
      setError(readableAdminError(reason));
    } finally {
      setBusy(null);
    }
  }

  function requestAction(
    id: string,
    action: Parameters<typeof adminOperation>[0]["action"],
    status: string,
    requireReason = false,
  ) {
    setActionNote("");
    setPendingAction({ id, action, status, requireReason });
  }

  async function confirmAction() {
    if (!pendingAction) return;
    if (pendingAction.requireReason && !actionNote.trim()) {
      setError("Add a reason before continuing.");
      return;
    }
    await runAction(pendingAction.id, pendingAction.action, pendingAction.status, actionNote);
    setPendingAction(null);
  }

  async function manualAdd() {
    try {
      if (collectionName === "properties") {
        setModalMode("property");
        return;
      }
      if (collectionName === "ownerApplications") {
        setModalMode("owner");
        return;
      }
      if (collectionName === "users") {
        setModalMode("staff");
        return;
      }
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Manual record action failed.");
    }
  }

  async function reconcileDirectory() {
    setBusy("directory-reconciliation");
    setError(null);
    try {
      await adminOperation({ action: "reconcile_user_directory" });
      window.location.reload();
    } catch (reason) {
      setError(readableAdminError(reason));
    } finally {
      setBusy(null);
    }
  }

  const statusFilters = (searchParams.get("status") ?? "").split(",").filter(Boolean);
  const visible = useMemo(() => {
    return records.filter((record) => {
      const matchesStatus =
        !statusFilters.length || statusFilters.includes(String(record.data.status ?? ""));
      return (
        matchesStatus &&
        (!reviewQueueOnly || record.data.status !== "approved") &&
        JSON.stringify(record.data).toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [records, statusFilters, reviewQueueOnly, search]);

  const labels = tableLabels(collectionName, directory);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
              StayCo Control
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-500">Secured Directory</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 max-w-2xl">
            Live records with only permitted, audited controls. Financial and booking history cannot
            be directly edited or deleted.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {role === "super_admin" && directory && (
            <button
              type="button"
              onClick={() => void reconcileDirectory()}
              disabled={busy === "directory-reconciliation"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#1b2e4b] shadow-xs transition hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === "directory-reconciliation" ? "animate-spin" : ""}`} />
              <span>{busy === "directory-reconciliation" ? "Reconciling..." : "Reconcile directory"}</span>
            </button>
          )}

          {role === "super_admin" && ["properties", "ownerApplications"].includes(collectionName) && (
            <button
              type="button"
              onClick={() => void manualAdd()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add manually</span>
            </button>
          )}

          {role === "super_admin" && directory === "staff" && (
            <button
              type="button"
              onClick={() => void manualAdd()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add staff member</span>
            </button>
          )}
        </div>
      </div>

      {/* Selected Drilldown Card */}
      {selectedRecordId && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Selected Record:
              </span>
              <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
                {selectedRecordId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="text-xs font-semibold text-[#1b2e4b] hover:underline"
            >
              Show all records
            </button>
          </div>
          {records[0] && (
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {[
                "status",
                "subject",
                "category",
                "message",
                "name",
                "email",
                "phone",
                "guestId",
                "ownerId",
                "propertyId",
                "checkIn",
                "checkOut",
                "totalAmount",
                "currency",
                "paymentStatus",
                "razorpayPaymentId",
              ]
                .filter((key) => records[0].data[key] != null)
                .map((key) => (
                  <div key={key} className={key === "message" ? "sm:col-span-2 md:col-span-3" : ""}>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {key.replace(/([A-Z])/g, " $1")}
                    </dt>
                    <dd className="mt-0.5 whitespace-pre-wrap break-words text-xs font-medium text-slate-800">
                      {String(records[0].data[key])}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
        </div>
      )}

      {/* Settings email testing */}
      {collectionName === "settings" && (role === "super_admin" || role === "operations_admin") && (
        <AdminEmailTest />
      )}

      {/* Search and Filters Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            aria-label={`Search ${title}`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter visible records by title, id, email..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition hover:bg-slate-100/70 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusFilters.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
              <Filter className="h-3 w-3" />
              <span>
                Status: <strong className="capitalize">{statusFilters.join(", ")}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                aria-label="Clear status filter"
                className="ml-1 text-amber-700 hover:text-amber-900"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
            {visible.length} {visible.length === 1 ? "record" : "records"}
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50/80 font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                {labels.map((label, idx) => (
                  <th key={label} scope="col" className={`px-4 py-3.5 ${idx === 0 ? "pl-5" : ""}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td colSpan={labels.length} className="px-4 py-4">
                      <div className="h-4 w-full rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : visible.length > 0 ? (
                visible.map((record) => {
                  const hasPendingChanges =
                    collectionName === "properties" &&
                    record.data.pendingChangeStatus === "submitted";

                  return (
                    <tr
                      key={record.id}
                      className={`transition-colors hover:bg-slate-50/70 ${
                        hasPendingChanges ? "bg-amber-50/40" : ""
                      }`}
                    >
                      {collectionName === "users" ? (
                        <>
                          <td className="px-4 py-3.5 pl-5 font-semibold text-slate-900">
                            {isStaffRole(userRole(record.data) as UserRole) ? (
                              <Link
                                to={`/admin/staff/${record.id}`}
                                className="inline-flex items-center gap-1.5 text-[#1b2e4b] hover:underline"
                              >
                                <span>{String(record.data.displayName ?? record.id)}</span>
                                <ExternalLink className="h-3 w-3 text-slate-400" />
                              </Link>
                            ) : (
                              <span>{String(record.data.displayName ?? record.id)}</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={String(record.data.status ?? "-")} />
                          </td>
                          <td className="px-4 py-3.5 capitalize font-medium text-slate-700">
                            {directory === "hosts"
                              ? `Host · ${String(record.data.propertyCount ?? 0)} properties`
                              : directory === "guests"
                                ? "Guest"
                                : roleLabel(userRole(record.data) as UserRole)}
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5 text-slate-500 font-mono">
                            {String(record.data.email ?? "-")}
                          </td>
                          <td className="px-4 py-3.5">
                            {renderControls(collectionName, record, busy, requestAction, (p) =>
                              navigate(`/admin/properties/${p.id}/edit`),
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-3.5 pl-5 font-semibold text-slate-900">
                            {collectionName === "properties" ||
                            collectionName === "ownerApplications" ? (
                              <Link
                                to={
                                  collectionName === "properties"
                                    ? `/admin/properties/${record.id}`
                                    : `/admin/property-submissions/${record.id}`
                                }
                                className="inline-flex items-center gap-1.5 text-[#1b2e4b] hover:underline"
                              >
                                <span className="font-semibold">
                                  {String(
                                    collectionName === "ownerApplications"
                                      ? (submittedProperty(record.data).name ?? "Property application")
                                      : (record.data.name ?? record.data.title ?? record.id),
                                  )}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                              </Link>
                            ) : (
                              <span className="font-semibold text-slate-900">
                                {String(
                                  record.data.name ??
                                    record.data.title ??
                                    record.data.displayName ??
                                    record.id,
                                )}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <StatusBadge
                                status={String(
                                  record.data.status ??
                                    record.data.paymentStatus ??
                                    record.data.role ??
                                    "-",
                                )}
                              />
                              {hasPendingChanges && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                                  Changes pending
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                            {String(
                              (collectionName === "ownerApplications"
                                ? [
                                    submittedProperty(record.data).city,
                                    submittedProperty(record.data).state,
                                  ]
                                    .filter(Boolean)
                                    .join(", ")
                                : undefined) ??
                                record.data.location ??
                                record.data.email ??
                                record.data.userId ??
                                record.data.propertyId ??
                                record.data.amountRupees ??
                                "-",
                            )}
                          </td>
                          {["properties", "ownerApplications"].includes(collectionName) && (
                            <td className="px-4 py-3.5 text-slate-500">
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 border border-slate-200">
                                {String(
                                  approvers[record.id] ??
                                    record.data.approvedByName ??
                                    (record.data.approvedBy ? "Approver unavailable" : "Not recorded"),
                                )}
                              </span>
                            </td>
                          )}
                          <td className="px-4 py-3.5">
                            {renderControls(collectionName, record, busy, requestAction, (p) =>
                              navigate(`/admin/properties/${p.id}/edit`),
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={labels.length} className="px-4 py-12 text-center text-slate-500">
                    <Building2 className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-700">No matching records found</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Try clearing search filters or checking permissions.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      {modalMode &&
        (modalMode === "staff" ? (
          <AdminStaffCreateModal
            onClose={() => setModalMode(null)}
            onCreated={() => window.location.reload()}
          />
        ) : (
          <AdminManualCreateModal
            mode={modalMode}
            onClose={() => setModalMode(null)}
            onCreated={() => window.location.reload()}
          />
        ))}

      {/* Confirmation Modal */}
      {pendingAction && (
        <Modal
          title={
            pendingAction.status === "approved" || pendingAction.status === "published"
              ? "Confirm Approval"
              : "Confirm Action"
          }
          description={
            pendingAction.requireReason
              ? "Provide an internal reason for this action. It will be recorded in the audit trail for the platform team."
              : "You may add an optional internal note for the platform team before continuing."
          }
          onClose={() => !busy && setPendingAction(null)}
        >
          <div className="space-y-4">
            <div>
              <label
                htmlFor="admin-action-note"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                Internal note {pendingAction.requireReason ? "*" : "(optional)"}
              </label>
              <textarea
                id="admin-action-note"
                rows={4}
                autoFocus
                value={actionNote}
                onChange={(event) => setActionNote(event.target.value)}
                placeholder={
                  pendingAction.requireReason
                    ? "Explain the reason for this decision..."
                    : "Add an optional note for your team..."
                }
                className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={Boolean(busy)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmAction()}
                disabled={Boolean(busy)}
                className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                {busy ? "Saving..." : "Confirm action"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function tableLabels(collectionName: string, directory?: UserDirectory) {
  if (collectionName === "properties")
    return ["Property", "Approval status", "Location", "Approved by", "Controls"];
  if (collectionName === "ownerApplications")
    return ["Submitted property", "Review status", "Property location", "Approved by", "Controls"];
  if (collectionName === "users")
    return [
      "Account",
      "Account status",
      directory === "staff" ? "Staff role" : "Account type",
      "Email",
      "Controls",
    ];
  if (collectionName === "bookings") return ["Booking", "Booking status", "Property", "Controls"];
  if (collectionName === "payments")
    return ["Payment", "Payment status", "Amount / booking", "Controls"];
  return ["Record", "Status", "Details", "Controls"];
}

function renderControls(
  collectionName: string,
  record: RecordRow,
  busy: string | null,
  requestAction: (
    id: string,
    action: Parameters<typeof adminOperation>[0]["action"],
    status: string,
    requireReason?: boolean,
  ) => void,
  onEdit: (record: RecordRow) => void,
) {
  const disabled = busy === record.id;
  if (collectionName === "properties") {
    const propertyStatus = String(record.data.status ?? "");
    const reviewTarget =
      propertyStatus === "draft"
        ? "under_review"
        : propertyStatus === "approved"
          ? "rejected"
          : "approved";
    const reviewLabel =
      propertyStatus === "draft"
        ? "Send to review"
        : reviewTarget === "rejected"
          ? "Reject"
          : "Approve";
    const publicationTarget = propertyStatus === "published" ? "suspended" : "published";
    const publicationLabel = publicationTarget === "suspended" ? "Suspend" : "Publish";

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            requestAction(
              record.id,
              "property_verify",
              record.data.verificationStatus === "verified" ? "unverified" : "verified",
            )
          }
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
        >
          <ShieldCheck className="h-3 w-3" />
          <span>{record.data.verificationStatus === "verified" ? "Unverify" : "Mark verified"}</span>
        </button>

        {propertyStatus !== "published" && (
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              requestAction(record.id, "property_status", reviewTarget, reviewTarget === "rejected")
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
              reviewTarget === "rejected"
                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>{reviewLabel}</span>
          </button>
        )}

        {record.data.pendingChangeStatus === "submitted" && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_update", "approve_changes")}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            <span>Approve changes</span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => onEdit(record)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <Edit3 className="h-3 w-3 text-slate-400" />
          <span>Edit</span>
        </button>

        {["approved", "published", "suspended"].includes(propertyStatus) && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_status", publicationTarget)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
              publicationTarget === "suspended"
                ? "border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                : "border-blue-200 bg-white text-blue-700 hover:bg-blue-50"
            }`}
          >
            <span>{publicationLabel}</span>
          </button>
        )}
      </div>
    );
  }

  if (collectionName === "ownerApplications") {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => requestAction(record.id, "owner_application_status", "approved")}
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3 w-3" />
          <span>Approve host</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => requestAction(record.id, "owner_application_status", "rejected", true)}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
        >
          <XCircle className="h-3 w-3" />
          <span>Reject</span>
        </button>
      </div>
    );
  }

  if (collectionName === "users") {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => requestAction(record.id, "account_status", "active")}
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3 w-3" />
          <span>Activate</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => requestAction(record.id, "account_status", "suspended", true)}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
        >
          <ShieldAlert className="h-3 w-3" />
          <span>Suspend</span>
        </button>
      </div>
    );
  }

  return <span className="text-[11px] text-slate-400">Workflow control pending</span>;
}

export default AdminPage;
