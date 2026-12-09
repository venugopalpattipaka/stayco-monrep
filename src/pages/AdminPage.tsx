import { firestore, firebaseFunctions } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";
import {
  adminOperation,
  getAdminDirectory,
  type AdminDirectory,
} from "@/services/operationsService";
import { useAuth } from "@/features/auth/AuthProvider";
import { AdminManualCreateModal } from "@/components/AdminManualCreateModal";
import { AdminPropertyEditModal } from "@/components/AdminPropertyEditModal";
import { AdminStaffCreateModal } from "@/components/AdminStaffCreateModal";
import { toast } from "sonner";
import AdminEmailTest from "@/components/AdminEmailTest";
import { Modal } from "@/components/Modal";
import { isStaffRole, roleLabel } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Filter,
  Globe,
  PauseCircle,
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
  const [editingProperty, setEditingProperty] = useState<RecordRow | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionNote, setActionNote] = useState("");
  const [approvers, setApprovers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, searchParams]);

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

  const columns = useMemo<ColumnDef<RecordRow>[]>(() => {
    if (collectionName === "users") {
      return [
        {
          id: "account",
          header: "Account",
          sortable: true,
          sortKey: "data.displayName",
          cell: ({ row }) =>
            isStaffRole(userRole(row.data) as UserRole) ? (
              <Link
                to={`/admin/staff/${row.id}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1b2e4b] hover:underline"
              >
                <span>{String(row.data.displayName ?? row.id)}</span>
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </Link>
            ) : (
              <span className="font-semibold text-slate-900">
                {String(row.data.displayName ?? row.id)}
              </span>
            ),
        },
        {
          id: "status",
          header: "Account status",
          sortable: true,
          sortKey: "data.status",
          cell: ({ row }) => <StatusBadge status={String(row.data.status ?? "-")} />,
        },
        {
          id: "role",
          header: directory === "staff" ? "Staff role" : "Account type",
          sortable: true,
          sortKey: "data.role",
          cell: ({ row }) => (
            <span className="capitalize font-medium text-slate-700">
              {directory === "hosts"
                ? `Host · ${String(row.data.propertyCount ?? 0)} properties`
                : directory === "guests"
                  ? "Guest"
                  : roleLabel(userRole(row.data) as UserRole)}
            </span>
          ),
        },
        {
          id: "email",
          header: "Email",
          sortable: true,
          sortKey: "data.email",
          cell: ({ row }) => (
            <span className="max-w-xs truncate text-slate-500 font-mono">
              {String(row.data.email ?? "-")}
            </span>
          ),
        },
        {
          id: "controls",
          header: "Controls",
          cell: ({ row }) =>
            renderControls(collectionName, row, busy, requestAction, (p) =>
              navigate(`/admin/properties/${p.id}/edit`),
            ),
        },
      ];
    }

    const firstHeader =
      collectionName === "properties"
        ? "Property"
        : collectionName === "ownerApplications"
          ? "Submitted property"
          : collectionName === "bookings"
            ? "Booking"
            : collectionName === "payments"
              ? "Payment"
              : "Record";

    const secondHeader =
      collectionName === "properties"
        ? "Approval status"
        : collectionName === "ownerApplications"
          ? "Review status"
          : collectionName === "bookings"
            ? "Booking status"
            : collectionName === "payments"
              ? "Payment status"
              : "Status";

    const thirdHeader =
      collectionName === "properties"
        ? "Location"
        : collectionName === "ownerApplications"
          ? "Property location"
          : collectionName === "bookings"
            ? "Property"
            : collectionName === "payments"
              ? "Amount / booking"
              : "Details";

    const cols: ColumnDef<RecordRow>[] = [
      {
        id: "recordName",
        header: firstHeader,
        sortable: true,
        cell: ({ row }) =>
          collectionName === "properties" || collectionName === "ownerApplications" ? (
            <Link
              to={
                collectionName === "properties"
                  ? `/admin/properties/${row.id}`
                  : `/admin/property-submissions/${row.id}`
              }
              className="inline-flex items-center gap-1.5 text-[#1b2e4b] hover:underline"
            >
              <span className="font-semibold line-clamp-1">
                {String(
                  collectionName === "ownerApplications"
                    ? (submittedProperty(row.data).name ?? "Property application")
                    : (row.data.name ?? row.data.title ?? row.id),
                )}
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </Link>
          ) : (
            <span className="font-semibold text-slate-900">
              {String(row.data.name ?? row.data.title ?? row.data.displayName ?? row.id)}
            </span>
          ),
      },
      {
        id: "status",
        header: secondHeader,
        sortable: true,
        sortKey: "data.status",
        cell: ({ row }) => {
          const hasPendingChanges =
            collectionName === "properties" && row.data.pendingChangeStatus === "submitted";
          return (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                status={String(
                  row.data.status ?? row.data.paymentStatus ?? row.data.role ?? "-",
                )}
              />
              {hasPendingChanges && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                  Changes pending
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "details",
        header: thirdHeader,
        cell: ({ row }) => (
          <span className="max-w-xs truncate text-slate-600">
            {String(
              (collectionName === "ownerApplications"
                ? [submittedProperty(row.data).city, submittedProperty(row.data).state]
                    .filter(Boolean)
                    .join(", ")
                : undefined) ??
                row.data.location ??
                row.data.email ??
                row.data.userId ??
                row.data.propertyId ??
                row.data.amountRupees ??
                "-",
            )}
          </span>
        ),
      },
    ];

    if (["properties", "ownerApplications"].includes(collectionName)) {
      cols.push({
        id: "approvedBy",
        header: "Approved by",
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {String(
              approvers[row.id] ??
                row.data.approvedByName ??
                (row.data.approvedBy ? "Approver unavailable" : "Not recorded"),
            )}
          </span>
        ),
      });
    }

    cols.push({
      id: "controls",
      header: "Controls",
      cell: ({ row }) =>
        renderControls(collectionName, row, busy, requestAction, (p) => setEditingProperty(p)),
    });

    return cols;
  }, [approvers, busy, collectionName, directory, navigate, requestAction]);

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
        <ReusableTable
          columns={columns}
          data={visible}
          getRowKey={(record) => record.id}
          isLoading={loading}
          skeletonRows={5}
          rowClassName={(record) =>
            collectionName === "properties" && record.data.pendingChangeStatus === "submitted"
              ? "bg-amber-50/40"
              : ""
          }
          emptyMessage="No matching records found"
          emptyIcon={<Building2 className="h-8 w-8 text-slate-300" />}
          className="border-0 shadow-none rounded-none"
          paginationMode="client"
          pagination={{
            currentPage,
            pageSize,
            totalRecords: visible.length,
            onPageChange: setCurrentPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
            showPageSizeSelector: visible.length > 5,
            pageSizeOptions: [5, 10, 20, 50],
          }}
        />
      </div>

      {/* Modals */}
      {editingProperty && (
        <AdminPropertyEditModal
          property={editingProperty}
          onClose={() => setEditingProperty(null)}
          onSaved={(updatedFields) => {
            if (updatedFields) {
              setRecords((current) =>
                current.map((item) =>
                  item.id === editingProperty.id
                    ? { ...item, data: { ...item.data, ...updatedFields } }
                    : item,
                ),
              );
            }
            toast.success("Property updated!");
          }}
        />
      )}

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
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-98"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmAction()}
                disabled={Boolean(busy)}
                className="min-h-[40px] rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-98"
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

function ActionIconButton({
  tooltip,
  disabled,
  onClick,
  className,
  children,
}: {
  tooltip: string;
  disabled?: boolean;
  onClick: () => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group/tip relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        title={tooltip}
        aria-label={tooltip}
        onClick={onClick}
        className={`grid h-8 w-8 place-items-center rounded-lg border transition outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      >
        {children}
      </button>
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-[calc(100%+6px)] right-0 z-30 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:visible group-hover/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:opacity-100"
      >
        {tooltip}
      </span>
    </div>
  );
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
    const isVerified = record.data.verificationStatus === "verified";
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
          ? "Reject property"
          : "Approve property";
    const publicationTarget = propertyStatus === "published" ? "suspended" : "published";
    const publicationLabel =
      publicationTarget === "suspended" ? "Suspend property" : "Publish property";

    return (
      <div className="flex flex-nowrap items-center gap-1.5">
        <ActionIconButton
          tooltip={isVerified ? "Verified — click to unverify" : "Mark as verified"}
          disabled={disabled}
          onClick={() =>
            requestAction(
              record.id,
              "property_verify",
              isVerified ? "unverified" : "verified",
            )
          }
          className={
            isVerified
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              : "border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
          }
        >
          <ShieldCheck className="h-4 w-4" />
        </ActionIconButton>

        {propertyStatus !== "published" && (
          <ActionIconButton
            tooltip={reviewLabel}
            disabled={disabled}
            onClick={() =>
              requestAction(record.id, "property_status", reviewTarget, reviewTarget === "rejected")
            }
            className={
              reviewTarget === "rejected"
                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
            }
          >
            {reviewTarget === "rejected" ? (
              <XCircle className="h-4 w-4" />
            ) : reviewTarget === "under_review" ? (
              <Clock className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </ActionIconButton>
        )}

        {record.data.pendingChangeStatus === "submitted" && (
          <ActionIconButton
            tooltip="Approve pending host changes"
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_update", "approve_changes")}
            className="border-amber-400 bg-amber-500 text-white hover:bg-amber-600"
          >
            <CheckCircle2 className="h-4 w-4" />
          </ActionIconButton>
        )}

        <ActionIconButton
          tooltip="Edit property"
          disabled={disabled}
          onClick={() => onEdit(record)}
          className="border-slate-200 bg-white text-slate-600 hover:border-[#1b2e4b] hover:bg-slate-50 hover:text-[#1b2e4b]"
        >
          <Edit3 className="h-4 w-4" />
        </ActionIconButton>

        {["approved", "published", "suspended"].includes(propertyStatus) && (
          <ActionIconButton
            tooltip={publicationLabel}
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_status", publicationTarget)}
            className={
              publicationTarget === "suspended"
                ? "border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                : "border-blue-200 bg-white text-blue-600 hover:bg-blue-50"
            }
          >
            {publicationTarget === "suspended" ? (
              <PauseCircle className="h-4 w-4" />
            ) : (
              <Globe className="h-4 w-4" />
            )}
          </ActionIconButton>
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
