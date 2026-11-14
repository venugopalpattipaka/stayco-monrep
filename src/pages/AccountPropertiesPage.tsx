import { Modal } from "@/components/Modal";
import { useAuth } from "@/features/auth/AuthProvider";
import { AccountShell } from "@/pages/AccountProfilePage";
import { listOwnerApplications, removeOwnerApplication } from "@/services/ownerService";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ColumnDef, ReusableTable } from "@/components/common/table";

type PropertyProfile = {
  category?: string;
  name?: string;
  city?: string;
  state?: string;
  basePrice?: string;
  amenities?: string[];
};

type PropertyApplication = {
  id: string;
  status: string;
  linkedPropertyId?: string;
  propertyProfile?: PropertyProfile;
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  pending: "Submitted",
  submitted: "Submitted",
  under_review: "Under review",
  changes_requested: "Changes requested",
  approved: "Approved",
  published: "Published",
};

function statusClass(status: string) {
  if (status === "published" || status === "approved") return "bg-[#e9f8ef] text-[#176b42]";
  if (status === "changes_requested") return "bg-[#fff4df] text-[#955d00]";
  if (status === "draft") return "bg-slate-100 text-slate-700";
  return "bg-[#eef1ff] text-[var(--color-navy)]";
}

export function AccountPropertiesPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<PropertyApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteCandidate, setDeleteCandidate] = useState<PropertyApplication | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const columns = useMemo<ColumnDef<PropertyApplication>[]>(
    () => [
      {
        id: "property",
        header: "Property",
        sortable: true,
        sortKey: "propertyProfile.name",
        cell: ({ row }) => {
          const profile = row.propertyProfile ?? {};
          return (
            <div>
              <p className="font-semibold text-[var(--color-navy)]">
                {profile.name || "Property application"}
              </p>
              <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                Private until approved
              </p>
            </div>
          );
        },
      },
      {
        id: "type",
        header: "Type",
        sortable: true,
        cell: ({ row }) => (
          <span className="text-[var(--color-navy)]">
            {row.propertyProfile?.category || "Not selected"}
          </span>
        ),
      },
      {
        id: "location",
        header: "Location",
        sortable: true,
        cell: ({ row }) => {
          const profile = row.propertyProfile ?? {};
          const loc = [profile.city, profile.state].filter(Boolean).join(", ");
          return <span className="text-[var(--color-muted-text)]">{loc || "Not added"}</span>;
        },
      },
      {
        id: "details",
        header: "Details",
        cell: ({ row }) => {
          const profile = row.propertyProfile ?? {};
          const details = [
            profile.basePrice ? `INR ${profile.basePrice}/night` : "Price pending",
            Array.isArray(profile.amenities)
              ? `${profile.amenities.length} amenities`
              : "0 amenities",
          ].join(" · ");
          return <span className="text-[var(--color-muted-text)]">{details}</span>;
        },
      },
      {
        id: "status",
        header: "Status",
        sortable: true,
        cell: ({ row }) => (
          <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClass(row.status)}`}
          >
            {statusLabels[row.status] ?? row.status.replace(/_/g, " ")}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const canManage = row.status === "pending" || row.status === "draft";
          const editPath = row.linkedPropertyId
            ? `/host/properties/${row.linkedPropertyId}/edit`
            : `/host/onboarding?application=${encodeURIComponent(row.id)}`;
          return canManage || row.linkedPropertyId ? (
            <div className="flex gap-3">
              <Link
                to={editPath}
                className="focus-ring text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4"
              >
                Edit
              </Link>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => setDeleteCandidate(row)}
                  className="focus-ring text-sm font-semibold text-[var(--color-error)] underline underline-offset-4"
                >
                  Delete
                </button>
              ) : null}
            </div>
          ) : (
            <span className="text-xs text-[var(--color-muted-text)]">Locked for review</span>
          );
        },
      },
    ],
    [],
  );

  useEffect(() => {
    if (!user) return;
    void listOwnerApplications(user.uid)
      .then((items) => setApplications(items as PropertyApplication[]))
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load your properties."),
      )
      .finally(() => setIsLoading(false));
  }, [user]);

  const deleteApplication = async () => {
    if (!deleteCandidate) return;
    setIsDeleting(true);
    try {
      await removeOwnerApplication(deleteCandidate.id);
      setApplications((items) => items.filter((item) => item.id !== deleteCandidate.id));
      setError("");
      setDeleteCandidate(null);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not delete your property.";
      setError(
        /permission|insufficient/i.test(message)
          ? "Deletion is not enabled in Firebase yet. A platform administrator must deploy the latest Firestore rules before pending properties can be deleted."
          : message,
      );
      setDeleteCandidate(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AccountShell title="My Properties">
      <section className="rounded-2xl bg-[var(--color-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a5b16]">
              Property portfolio
            </p>
            <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">
              Track every property you have submitted. Listings remain private until a platform
              administrator approves and publishes them.
            </p>
          </div>
          <Link
            to="/host/properties/new"
            className="focus-ring shrink-0 rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
          >
            Add property
          </Link>
        </div>
      </section>

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-xl bg-[var(--color-error-bg)] p-3 text-sm text-[var(--color-error)]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6">
        <ReusableTable
          columns={columns}
          data={applications}
          getRowKey={(row) => row.id}
          isLoading={isLoading}
          emptyState={
            !error && !isLoading && applications.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-[var(--color-border-strong)] p-8 text-center">
                <h2 className="font-display text-2xl text-[var(--color-navy)]">No properties yet</h2>
                <p className="mt-2 text-sm text-[var(--color-muted-text)]">
                  Create your first property application and we will keep it private while it is reviewed.
                </p>
                <Link
                  to="/host/properties/new"
                  className="focus-ring mt-5 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
                >
                  Add your first property
                </Link>
              </section>
            ) : undefined
          }
          className="rounded-2xl border border-[var(--color-border)] bg-white shadow-xs"
          paginationMode="client"
          pagination={{
            currentPage,
            pageSize,
            totalRecords: applications.length,
            onPageChange: setCurrentPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
            showPageSizeSelector: applications.length > 5,
            pageSizeOptions: [5, 10, 20, 50],
          }}
        />
      </div>
      {deleteCandidate ? (
        <Modal
          title="Delete this property?"
          description="This will permanently remove the pending property application. It cannot be restored."
          onClose={() => !isDeleting && setDeleteCandidate(null)}
        >
          <div className="rounded-2xl bg-[#fff2f0] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#ba2c23]">
              Pending deletion
            </p>
            <p className="mt-1 font-semibold text-[var(--color-navy)]">
              {deleteCandidate.propertyProfile?.name || "Property application"}
            </p>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              to={
                deleteCandidate.linkedPropertyId
                  ? `/host/properties/${deleteCandidate.linkedPropertyId}/edit`
                  : `/host/onboarding?application=${encodeURIComponent(deleteCandidate.id)}`
              }
              className="focus-ring min-h-[44px] flex items-center justify-center rounded-xl sm:rounded-full border border-[var(--color-navy)] px-4 py-2.5 sm:px-5 sm:py-3 text-center text-xs sm:text-sm font-semibold text-[var(--color-navy)] active:scale-98 transition"
            >
              Edit property
            </Link>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteCandidate(null)}
              className="focus-ring min-h-[44px] flex items-center justify-center rounded-xl sm:rounded-full border border-[var(--color-border-strong)] px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-semibold text-[var(--color-navy)] active:scale-98 transition"
            >
              Keep property
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void deleteApplication()}
              className="focus-ring min-h-[44px] flex items-center justify-center rounded-xl sm:rounded-full bg-[#ba2c23] px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-semibold !text-white disabled:opacity-60 active:scale-98 transition"
            >
              {isDeleting ? "Deleting..." : "Delete permanently"}
            </button>
          </div>
        </Modal>
      ) : null}
    </AccountShell>
  );
}
