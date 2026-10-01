import { Modal } from "@/components/Modal";
import { useAuth } from "@/features/auth/AuthProvider";
import { AccountShell } from "@/pages/AccountProfilePage";
import { listOwnerApplications, removeOwnerApplication } from "@/services/ownerService";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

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
      {isLoading ? (
        <p className="mt-6 text-sm text-[var(--color-muted-text)]">Loading your properties...</p>
      ) : null}
      {!isLoading && !error && !applications.length ? (
        <section className="mt-6 rounded-2xl border border-dashed border-[var(--color-border-strong)] p-5 text-center">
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
      ) : null}

      {!isLoading && applications.length ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--color-border)]">
          <table className="min-w-[880px] w-full border-collapse text-left text-sm">
            <thead className="bg-[var(--color-surface)] text-xs uppercase tracking-[0.1em] text-[var(--color-muted-text)]">
              <tr>
                <th className="px-5 py-4 font-semibold">Property</th>
                <th className="px-5 py-4 font-semibold">Type</th>
                <th className="px-5 py-4 font-semibold">Location</th>
                <th className="px-5 py-4 font-semibold">Details</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] bg-white">
              {applications.map((application) => {
                const profile = application.propertyProfile ?? {};
                const location = [profile.city, profile.state].filter(Boolean).join(", ");
                const details = [
                  profile.basePrice ? `INR ${profile.basePrice}/night` : "Price pending",
                  Array.isArray(profile.amenities)
                    ? `${profile.amenities.length} amenities`
                    : "0 amenities",
                ].join(" · ");
                const canManage =
                  application.status === "pending" || application.status === "draft";
                const editPath = application.linkedPropertyId
                  ? `/host/properties/${application.linkedPropertyId}/edit`
                  : `/host/onboarding?application=${encodeURIComponent(application.id)}`;
                return (
                  <tr key={application.id} className="align-top">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[var(--color-navy)]">
                        {profile.name || "Property application"}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                        Private until approved
                      </p>
                    </td>
                    <td className="px-5 py-4 text-[var(--color-navy)]">
                      {profile.category || "Not selected"}
                    </td>
                    <td className="px-5 py-4 text-[var(--color-muted-text)]">
                      {location || "Not added"}
                    </td>
                    <td className="px-5 py-4 text-[var(--color-muted-text)]">{details}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClass(application.status)}`}
                      >
                        {statusLabels[application.status] ?? application.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {canManage || application.linkedPropertyId ? (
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
                              onClick={() => setDeleteCandidate(application)}
                              className="focus-ring text-sm font-semibold text-[var(--color-error)] underline underline-offset-4"
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-muted-text)]">
                          Locked for review
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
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
              className="focus-ring rounded-full border border-[var(--color-navy)] px-5 py-3 text-center text-sm font-semibold text-[var(--color-navy)]"
            >
              Edit property
            </Link>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteCandidate(null)}
              className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
            >
              Keep property
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => void deleteApplication()}
              className="focus-ring rounded-full bg-[#ba2c23] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
            >
              {isDeleting ? "Deleting..." : "Delete permanently"}
            </button>
          </div>
        </Modal>
      ) : null}
    </AccountShell>
  );
}
