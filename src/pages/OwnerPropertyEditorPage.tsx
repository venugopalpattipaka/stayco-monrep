import { OwnerPropertyForm } from "@/features/owner/OwnerPropertyForm";
import { OwnerShell } from "@/layouts/OwnerShell";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Building2, Sparkles } from "lucide-react";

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
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Link
          to="/admin/properties"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] transition hover:text-[#243d64] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to property management</span>
        </Link>

        <div className="mt-4 flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
            <Sparkles className="h-3 w-3" />
            StayCo Platform Administrator Mode
          </span>
        </div>

        <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
          Edit Listing Specifications
        </h1>
        <p className="mt-1 max-w-3xl text-xs text-slate-500 sm:text-sm">
          Update property configurations, pricing, rules, and inventory units. Saving preserves
          the current listing approval and published status.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <OwnerPropertyForm key={isNew ? "new" : (id ?? "edit")} propertyId={id} adminMode />
        </div>
      </section>
    );
  }

  return (
    <OwnerShell title={isNew ? "Create New Listing" : "Edit Property Details"}>
      <div className="space-y-6">
        <div>
          <p className="text-xs text-slate-500 sm:text-sm">
            Save draft updates anytime. Newly submitted properties are verified by our team before
            becoming available for public guest bookings.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <OwnerPropertyForm
            key={isNew ? "new" : (id ?? "edit")}
            propertyId={isNew ? undefined : id}
          />
        </div>
      </div>
    </OwnerShell>
  );
}

export default OwnerPropertyEditorPage;
