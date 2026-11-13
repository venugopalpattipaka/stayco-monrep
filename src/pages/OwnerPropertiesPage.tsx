import { hostPropertyStatus } from "@/lib/hostPropertyStatus";
import UnitBookingControl from "@/components/UnitBookingControl";
import IndividualUnitControls from "@/components/IndividualUnitControls";
import { OwnerShell } from "@/layouts/OwnerShell";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { subscribeOwnerProperties, removeOwnerDraft } from "@/services/ownerService";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { OwnerPropertyDraft } from "@/types/firestore";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  Image as ImageIcon,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

export function OwnerPropertiesPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "review" | "draft">("all");

  useEffect(() => {
    setProperties([]);
    setError("");
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      return subscribeOwnerProperties(
        user.uid,
        (items) => {
          setProperties(items);
          setError("");
          setIsLoading(false);
        },
        (reason) => {
          setError(reason.message || "Could not load properties.");
          setIsLoading(false);
        },
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load properties.");
      setIsLoading(false);
    }
  }, [user?.uid]);

  const filteredProperties = useMemo(() => {
    return properties.filter((property) => {
      const matchesSearch =
        !search.trim() ||
        (property.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (property.city ?? "").toLowerCase().includes(search.toLowerCase());

      if (!matchesSearch) return false;

      if (statusFilter === "published") {
        return property.status === "published";
      }
      if (statusFilter === "review") {
        return ["submitted", "under_review", "approved"].includes(property.status);
      }
      if (statusFilter === "draft") {
        return property.status === "draft";
      }
      return true;
    });
  }, [properties, search, statusFilter]);

  return (
    <OwnerShell
      title="My Properties"
      action={
        <Link
          to="/host/properties/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add property</span>
        </Link>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-xs text-slate-500">
            Manage your properties, unit inventory, and review states. Approved properties are
            active; published properties are visible to guests on the storefront.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by property name or city..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", "All listings"],
                ["published", "Published"],
                ["review", "Under review"],
                ["draft", "Drafts"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === key
                    ? "bg-[#1b2e4b] text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Properties List */}
        <div className="space-y-4">
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <TableSkeleton rows={3} columns={3} />
            </div>
          ) : filteredProperties.length > 0 ? (
            filteredProperties.map((property) => {
              const statusInfo = hostPropertyStatus(property.status);
              const hasUnits = property.hasMultipleUnits || property.inventoryVersion === 2;
              const firstImage = property.images?.[0]?.url;

              return (
                <div
                  key={property.id}
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:shadow-md"
                >
                  <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start">
                    {/* Property Thumbnail */}
                    <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-100 sm:w-44">
                      {firstImage ? (
                        <img
                          src={firstImage}
                          alt={property.name || "Property cover"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-400">
                          <ImageIcon className="h-8 w-8 text-slate-300" />
                        </div>
                      )}
                      <span
                        className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          statusInfo.active
                            ? "bg-emerald-600 text-white"
                            : property.status === "draft"
                              ? "bg-slate-700 text-white"
                              : "bg-amber-600 text-white"
                        }`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>

                    {/* Property Info */}
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                          {property.name || "Untitled property"}
                        </h2>
                        {property.pendingChangeStatus === "submitted" && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                            Changes under review
                          </span>
                        )}
                        {property.pendingChangeStatus === "draft" && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Private changes saved
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {property.city || "Location not set"}
                          {property.state ? `, ${property.state}` : ""}
                        </span>
                        <span>·</span>
                        <span>
                          {property.status === "draft"
                            ? `Draft · Step ${Math.min(property.currentStep + 1, 8)} of 8`
                            : statusInfo.description}
                        </span>
                      </div>

                      {/* Unit Controls if Multi-unit */}
                      {hasUnits && (
                        <div className="pt-2 space-y-2 border-t border-slate-100">
                          <UnitBookingControl
                            key={`${property.id}:${property.individualUnitBookingEnabled}`}
                            propertyId={property.id}
                            enabled={property.individualUnitBookingEnabled === true}
                            inventoryReady={property.inventoryVersion === 2}
                          />
                          <IndividualUnitControls propertyId={property.id} previews={property.units} />
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                      <Link
                        to={`/host/properties/${property.id}/edit`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-slate-400" />
                        <span>{property.status === "draft" ? "Continue draft" : "Edit property"}</span>
                      </Link>

                      {property.status === "published" && (
                        <Link
                          to={`/properties/${property.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#1b2e4b] hover:bg-slate-100"
                        >
                          <span>Storefront</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}

                      {property.status === "draft" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!window.confirm("Delete this draft permanently?")) return;
                            void removeOwnerDraft(property.id)
                              .then(() =>
                                setProperties((current) =>
                                  current.filter((item) => item.id !== property.id),
                                ),
                              )
                              .catch((reason: unknown) =>
                                setError(
                                  reason instanceof Error ? reason.message : "Could not delete draft.",
                                ),
                              );
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
              <Building2 className="mx-auto h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-sm font-bold text-slate-900">No properties found</h3>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                {search || statusFilter !== "all"
                  ? "Try clearing your search query or status filter to see all properties."
                  : "You haven't added any properties yet. Start your first listing to reach guests looking for great stays."}
              </p>
              <div className="mt-5">
                <Link
                  to="/host/properties/new"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add your first property</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </OwnerShell>
  );
}

export default OwnerPropertiesPage;
