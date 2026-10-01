import { OwnerPropertyForm } from "@/features/owner/OwnerPropertyForm";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { Link, useParams } from "react-router-dom";

export function OwnerPropertyEditorPage({
  isNew = false,
  adminMode = false,
}: {
  isNew?: boolean;
  adminMode?: boolean;
}) {
  const { id } = useParams();
  if (adminMode) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-6 lg:px-8">
        <Link
          to="/admin/properties"
          className="focus-ring text-sm font-semibold text-[var(--color-navy)] underline-offset-4 hover:underline"
        >
          Back to property review
        </Link>
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
          StayCo control
        </p>
        <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
          Edit complete property form
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--color-muted-text)]">
          Update every property detail. Saving preserves the current approval and publishing status.
        </p>
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 sm:p-5">
          <OwnerPropertyForm propertyId={id} adminMode />
        </div>
      </section>
    );
  }
  return (
    <OwnerShell title={isNew ? "Add a property" : "Edit property"}>
      <p className="mb-6 text-sm leading-7 text-[var(--color-muted-text)]">
        Save a draft anytime. Submitted properties move to administrator review and cannot be
        published directly by owners.
      </p>
      <OwnerPropertyForm propertyId={isNew ? undefined : id} />
    </OwnerShell>
  );
}
