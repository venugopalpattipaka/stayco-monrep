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
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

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

  useEffect(() => {
    const db = firestore;
    if (!db) return;
    let cancelled = false;
    setError(null);
    setRecords([]);
    const loadRecords = directory
      ? getAdminDirectory(directory).then((records) =>
          records.map((record) => ({ id: record.id, data: record })),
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
      .catch(
        (reason: unknown) =>
          !cancelled &&
          setError(reason instanceof Error ? reason.message : "Records could not be loaded."),
      );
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
        if (reviewQueueOnly && action === "owner_application_status" && status === "approved")
          return current.filter((record) => record.id !== id);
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
  const visible = records.filter((record) => {
    const matchesStatus =
      !statusFilters.length || statusFilters.includes(String(record.data.status ?? ""));
    return (
      matchesStatus &&
      (!reviewQueueOnly || record.data.status !== "approved") &&
      JSON.stringify(record.data).toLowerCase().includes(search.toLowerCase())
    );
  });
  const labels = tableLabels(collectionName, directory);
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-6 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
          StayCo control
        </p>
        <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">{title}</h1>
        {selectedRecordId && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <h2 className="font-semibold">Selected record: {selectedRecordId}</h2>
              <button className="underline" onClick={() => setSearchParams({})}>
                Show all records
              </button>
            </div>
            {records[0] && (
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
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
                    <div key={key} className={key === "message" ? "sm:col-span-2" : ""}>
                      <dt className="text-xs text-slate-500">{key}</dt>
                      <dd className="whitespace-pre-wrap break-words text-sm">
                        {String(records[0].data[key])}
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
          </div>
        )}
        {collectionName === "settings" &&
        (role === "super_admin" || role === "operations_admin") ? (
          <AdminEmailTest />
        ) : null}
        <p className="mt-3 text-sm text-slate-600">
          Live records with only permitted, audited controls. Financial and booking history cannot
          be directly edited or deleted.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <input
            aria-label={`Search ${title}`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter visible records"
            className="focus-ring w-full max-w-sm rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm outline-none"
          />
          <span className="rounded-xl bg-white px-4 py-2 text-sm text-slate-500">
            {visible.length} records
          </span>
          {role === "super_admin" && directory ? (
            <button
              type="button"
              onClick={() => void reconcileDirectory()}
              disabled={busy === "directory-reconciliation"}
              className="focus-ring rounded-xl border border-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] disabled:opacity-60"
            >
              {busy === "directory-reconciliation" ? "Reconciling..." : "Reconcile directory"}
            </button>
          ) : null}
          {role === "super_admin" &&
          ["properties", "ownerApplications"].includes(collectionName) ? (
            <button
              type="button"
              onClick={() => void manualAdd()}
              className="focus-ring rounded-xl bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white"
            >
              Add manually
            </button>
          ) : null}
          {role === "super_admin" && directory === "staff" ? (
            <button
              type="button"
              onClick={() => void manualAdd()}
              className="focus-ring rounded-xl bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white"
            >
              Add staff member
            </button>
          ) : null}
        </div>
        {statusFilters.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span>
              Showing status:{" "}
              <strong className="capitalize text-[var(--color-navy)]">
                {statusFilters.join(", ")}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="focus-ring rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[var(--color-navy)]"
            >
              Clear filter
            </button>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-[var(--color-navy)]">
              <tr>
                {labels.map((label) => (
                  <th key={label} className="p-4">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((record) => (
                <tr
                  key={record.id}
                  className={`border-t border-slate-100 ${collectionName === "properties" && record.data.pendingChangeStatus === "submitted" ? "bg-amber-50/70" : ""}`}
                >
                  {collectionName === "users" ? (
                    <>
                      <td className="p-4 font-medium text-[var(--color-navy)]">
                        {isStaffRole(userRole(record.data) as UserRole) ? (
                          <Link
                            to={`/admin/staff/${record.id}`}
                            className="focus-ring rounded underline-offset-4 hover:underline"
                          >
                            {String(record.data.displayName ?? record.id)}
                          </Link>
                        ) : (
                          String(record.data.displayName ?? record.id)
                        )}
                      </td>
                      <td className="p-4">{String(record.data.status ?? "-")}</td>
                      <td className="p-4 capitalize">
                        {directory === "hosts"
                          ? `Host · ${String(record.data.propertyCount ?? 0)} properties`
                          : directory === "guests"
                            ? "Guest"
                            : roleLabel(userRole(record.data) as UserRole)}
                      </td>
                      <td className="max-w-xs truncate p-4 text-slate-500">
                        {String(record.data.email ?? "-")}
                      </td>
                      <td className="p-4">
                        {controls(collectionName, record, busy, requestAction, (property) =>
                          navigate(`/admin/properties/${property.id}/edit`),
                        )}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="p-4 font-medium text-[var(--color-navy)]">
                        {collectionName === "properties" ||
                        collectionName === "ownerApplications" ? (
                          <Link
                            to={
                              collectionName === "properties"
                                ? `/admin/properties/${record.id}`
                                : `/admin/property-submissions/${record.id}`
                            }
                            className="focus-ring rounded underline-offset-4 hover:underline"
                          >
                            {String(
                              collectionName === "ownerApplications"
                                ? (submittedProperty(record.data).name ?? "Property application")
                                : (record.data.name ?? record.data.title ?? record.id),
                            )}
                          </Link>
                        ) : (
                          String(
                            record.data.name ??
                              record.data.title ??
                              record.data.displayName ??
                              record.id,
                          )
                        )}
                      </td>
                      <td className="p-4">
                        {String(
                          record.data.status ??
                            record.data.paymentStatus ??
                            record.data.role ??
                            "-",
                        )}
                        {collectionName === "properties" &&
                        record.data.pendingChangeStatus === "submitted" ? (
                          <span className="ml-2 text-xs font-semibold text-[var(--color-amber)]">
                            Changes pending
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-xs truncate p-4 text-slate-500">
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
                        <td className="p-4">
                          {String(
                            approvers[record.id] ??
                              record.data.approvedByName ??
                              (record.data.approvedBy ? "Approver unavailable" : "Not recorded"),
                          )}
                        </td>
                      )}
                      <td className="p-4">
                        {controls(collectionName, record, busy, requestAction, (property) =>
                          navigate(`/admin/properties/${property.id}/edit`),
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ))}
              {!visible.length ? (
                <tr>
                  <td colSpan={labels.length} className="p-6 text-center text-slate-500">
                    No matching records yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      {modalMode ? (
        modalMode === "staff" ? (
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
        )
      ) : null}
      {pendingAction ? (
        <Modal
          title={
            pendingAction.status === "approved" || pendingAction.status === "published"
              ? "Confirm approval"
              : "Confirm action"
          }
          description={
            pendingAction.requireReason
              ? "Provide an internal reason for this action. It will be recorded for the platform team."
              : "You may add an internal note for the platform team before continuing."
          }
          onClose={() => !busy && setPendingAction(null)}
        >
          <label
            htmlFor="admin-action-note"
            className="text-sm font-semibold text-[var(--color-navy)]"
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
                ? "Explain the reason for this decision"
                : "Add a note for your team"
            }
            className="focus-ring mt-2 w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm text-[var(--color-charcoal)] outline-none placeholder:text-[var(--color-muted-text)]"
          />
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              disabled={Boolean(busy)}
              className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmAction()}
              disabled={Boolean(busy)}
              className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
            >
              {busy ? "Saving..." : "Confirm action"}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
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

function controls(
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
      <div className="flex flex-wrap gap-2">
        <button
          disabled={disabled}
          onClick={() =>
            requestAction(
              record.id,
              "property_verify",
              record.data.verificationStatus === "verified" ? "unverified" : "verified",
            )
          }
          className="focus-ring rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-emerald-800"
        >
          {record.data.verificationStatus === "verified" ? "Unverify" : "Mark verified"}
        </button>
        {propertyStatus !== "published" ? (
          <button
            disabled={disabled}
            onClick={() =>
              requestAction(record.id, "property_status", reviewTarget, reviewTarget === "rejected")
            }
            className="focus-ring rounded-full border px-3 py-1.5"
          >
            {reviewLabel}
          </button>
        ) : null}
        {record.data.pendingChangeStatus === "submitted" ? (
          <button
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_update", "approve_changes")}
            className="focus-ring rounded-full border border-[var(--color-amber)] bg-[var(--color-amber)] px-3 py-1.5 font-semibold text-white"
          >
            Approve changes
          </button>
        ) : null}
        <button
          disabled={disabled}
          onClick={() => onEdit(record)}
          className="focus-ring rounded-full border px-3 py-1.5"
        >
          Edit
        </button>
        {["approved", "published", "suspended"].includes(propertyStatus) ? (
          <button
            disabled={disabled}
            onClick={() => requestAction(record.id, "property_status", publicationTarget)}
            className="focus-ring rounded-full border px-3 py-1.5"
          >
            {publicationLabel}
          </button>
        ) : null}
      </div>
    );
  }
  if (collectionName === "ownerApplications")
    return (
      <div className="flex gap-2">
        <button
          disabled={disabled}
          onClick={() => requestAction(record.id, "owner_application_status", "approved")}
          className="focus-ring rounded-full border px-3 py-1.5"
        >
          Approve host
        </button>
        <button
          disabled={disabled}
          onClick={() => requestAction(record.id, "owner_application_status", "rejected", true)}
          className="focus-ring rounded-full border px-3 py-1.5"
        >
          Reject
        </button>
      </div>
    );
  if (collectionName === "users")
    return (
      <div className="flex gap-2">
        <button
          disabled={disabled}
          onClick={() => requestAction(record.id, "account_status", "active")}
          className="focus-ring rounded-full border px-3 py-1.5"
        >
          Activate
        </button>
        <button
          disabled={disabled}
          onClick={() => requestAction(record.id, "account_status", "suspended", true)}
          className="focus-ring rounded-full border px-3 py-1.5"
        >
          Suspend
        </button>
      </div>
    );
  return <span className="text-xs text-slate-500">Workflow control pending</span>;
}
