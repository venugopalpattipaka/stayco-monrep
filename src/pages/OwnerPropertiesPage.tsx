import { hostPropertyStatus } from "@/lib/hostPropertyStatus";
import { SmartImage } from "@/components/SmartImage";
import UnitBookingControl from "@/components/UnitBookingControl";
import IndividualUnitControls from "@/components/IndividualUnitControls";
import { OwnerShell } from "@/layouts/OwnerShell";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { Modal } from "@/components/Modal";
import { ReusableTable, ReusablePagination, type ColumnDef } from "@/components/common/table";
import { useAuth } from "@/features/auth/AuthProvider";
import { subscribeOwnerProperties, removeOwnerDraft } from "@/services/ownerService";
import { formatINR } from "@/utils/format";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { OwnerPropertyDraft } from "@/types/firestore";
import {
  AlertCircle,
  ArrowRight,
  Bath,
  Bed,
  Building2,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  Filter,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { getSupervisorAssignedProperties } from "@/services/propertyStaffService";
import { getConfiguredAppOrigins, isMultiDomainRoutingEnabled } from "@/lib/domainConfig";

let cachedOwnerUid = "";
let cachedOwnerProperties: OwnerPropertyDraft[] = [];

function extractImageUrl(entry: unknown): string | undefined {
  if (typeof entry === "string" && entry.trim()) return entry.trim();
  if (entry && typeof entry === "object" && "url" in entry) {
    const url = (entry as { url?: unknown }).url;
    if (typeof url === "string" && url.trim()) return url.trim();
  }
  return undefined;
}

function resolvePropertyCoverImage(property: OwnerPropertyDraft & Record<string, unknown>): string | undefined {
  if (Array.isArray(property.images) && property.images.length > 0) {
    const coverEntry = property.images.find(
      (img) => img && typeof img === "object" && (img as { isCover?: boolean }).isCover,
    );
    const coverUrl = extractImageUrl(coverEntry);
    if (coverUrl) return coverUrl;
    for (const img of property.images) {
      const url = extractImageUrl(img);
      if (url) return url;
    }
  }
  const directCover =
    extractImageUrl(property.coverImage) ||
    extractImageUrl(property.heroImage) ||
    extractImageUrl(property.thumbnailUrl);
  if (directCover) return directCover;
  if (Array.isArray(property.units)) {
    for (const unit of property.units) {
      if (unit && Array.isArray((unit as { images?: unknown[] }).images)) {
        for (const img of (unit as { images: unknown[] }).images) {
          const url = extractImageUrl(img);
          if (url) return url;
        }
      }
    }
  }
  return undefined;
}

export function OwnerPropertiesPage() {
  const { user, roles } = useAuth();
  const isHost = roles.includes("owner");
  const isSupervisor = roles.includes("supervisor") && !isHost;

  const navigate = useNavigate();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>(() =>
    user?.uid && cachedOwnerUid === user.uid ? cachedOwnerProperties : [],
  );
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(
    () => !(user?.uid && cachedOwnerUid === user.uid && cachedOwnerProperties.length > 0),
  );

  // Filters and views
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "review" | "draft">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "multi_unit" | "single_unit">("all");
  const [sortBy, setSortBy] = useState<"newest" | "name" | "price_high" | "price_low">("newest");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, typeFilter, sortBy]);

  // Expandable unit inventory controls per property
  const [expandedUnits, setExpandedUnits] = useState<Record<string, boolean>>({});
  const toggleExpandUnits = (id: string) => {
    setExpandedUnits((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Dedicated unit management modal state
  const [managingUnitsProperty, setManagingUnitsProperty] = useState<OwnerPropertyDraft | null>(
    null,
  );

  // Draft deletion modal state
  const [deletingProperty, setDeletingProperty] = useState<OwnerPropertyDraft | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!user) {
      cachedOwnerProperties = [];
      setProperties([]);
      setIsLoading(false);
      return;
    }

    if (isSupervisor) {
      setIsLoading(true);
      getSupervisorAssignedProperties()
        .then((res) => {
          const mapped = (res.properties || []).map((p: any) => {
            const propUnits = Array.isArray(p.units) ? p.units : [];
            const derivedGuests = propUnits.reduce(
              (sum: number, u: any) =>
                sum + Number(u?.maxGuests ?? 0) * Math.max(1, Number(u?.quantity ?? 1)),
              0,
            );
            const derivedBedrooms = propUnits.reduce(
              (sum: number, u: any) =>
                sum + Number(u?.bedrooms ?? 0) * Math.max(1, Number(u?.quantity ?? 1)),
              0,
            );
            const derivedBathrooms = propUnits.reduce(
              (sum: number, u: any) =>
                sum + Number(u?.bathrooms ?? 0) * Math.max(1, Number(u?.quantity ?? 1)),
              0,
            );
            return {
              id: p.id,
              name: p.title,
              title: p.title,
              city: p.location,
              state: "",
              status: "published",
              images: p.images || [],
              units: propUnits,
              guests: p.guests || derivedGuests || undefined,
              bedrooms: p.bedrooms || derivedBedrooms || undefined,
              bathrooms: p.bathrooms || derivedBathrooms || undefined,
              pricing: { basePrice: 0 },
              category: "Assigned Property",
              ownerId: "",
              createdAt: "",
              updatedAt: "",
            };
          }) as unknown as OwnerPropertyDraft[];
          setProperties(mapped);
          setError("");
        })
        .catch((err: any) => {
          setError(err?.message || "Failed to load assigned properties.");
        })
        .finally(() => {
          setIsLoading(false);
        });
      return;
    }

    if (cachedOwnerUid !== user.uid || cachedOwnerProperties.length === 0) {
      cachedOwnerUid = user.uid;
      cachedOwnerProperties = [];
      setProperties([]);
      setIsLoading(true);
    }
    try {
      return subscribeOwnerProperties(
        user.uid,
        (items) => {
          cachedOwnerUid = user.uid;
          cachedOwnerProperties = items;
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
  }, [user?.uid, isSupervisor]);

  // Performance / Portfolio Metrics Summary
  const metrics = useMemo(() => {
    let published = 0;
    let review = 0;
    let draft = 0;
    let totalUnits = 0;

    for (const p of properties) {
      if (p.status === "published") {
        published++;
      } else if (
        ["submitted", "under_review", "approved", "changes_requested"].includes(p.status)
      ) {
        review++;
      } else if (p.status === "draft") {
        draft++;
      }

      if (p.units?.length) {
        totalUnits += p.units.length;
      }
    }

    return {
      total: properties.length,
      published,
      review,
      draft,
      totalUnits,
    };
  }, [properties]);

  // Filtered & Sorted Properties List
  const filteredProperties = useMemo(() => {
    const list = properties.filter((property) => {
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        (property.name ?? "").toLowerCase().includes(query) ||
        (property.city ?? "").toLowerCase().includes(query) ||
        (property.state ?? "").toLowerCase().includes(query) ||
        (property.category ?? "").toLowerCase().includes(query);

      if (!matchesSearch) return false;

      if (statusFilter === "published" && property.status !== "published") {
        return false;
      }
      if (
        statusFilter === "review" &&
        !["submitted", "under_review", "approved", "changes_requested"].includes(property.status)
      ) {
        return false;
      }
      if (statusFilter === "draft" && property.status !== "draft") {
        return false;
      }

      const hasUnits =
        property.hasMultipleUnits ||
        property.inventoryVersion === 2 ||
        Boolean(property.units?.length);

      if (typeFilter === "multi_unit" && !hasUnits) return false;
      if (typeFilter === "single_unit" && hasUnits) return false;

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === "name") {
        return (a.name || "").localeCompare(b.name || "");
      }
      if (sortBy === "price_high") {
        return (b.basePrice || 0) - (a.basePrice || 0);
      }
      if (sortBy === "price_low") {
        return (a.basePrice || 0) - (b.basePrice || 0);
      }
      const aTime = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
      const bTime = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      return bTime - aTime;
    });
  }, [properties, search, statusFilter, typeFilter, sortBy]);

  const tableColumns = useMemo<ColumnDef<OwnerPropertyDraft>[]>(
    () => [
      {
        id: "property",
        header: "Property",
        accessorKey: "name",
        sortable: true,
        cell: ({ row }) => {
          const firstImage = resolvePropertyCoverImage(row as OwnerPropertyDraft & Record<string, unknown>);
          return (
            <div className="flex items-center gap-3">
              <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100 border border-slate-200">
                {firstImage ? (
                  <SmartImage
                    src={firstImage}
                    alt={row.name || "Property cover"}
                    widthHint={400}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <ImageIcon className="h-4 w-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                {isSupervisor ? (
                  <Link
                    to={`/host/calendar?propertyId=${row.id}`}
                    className="font-bold text-slate-900 hover:text-[#1b2e4b] truncate block"
                  >
                    {row.name || "Untitled property"}
                  </Link>
                ) : (
                  <Link
                    to={`/host/properties/${row.id}/edit`}
                    className="font-bold text-slate-900 hover:text-[#1b2e4b] truncate block"
                  >
                    {row.name || "Untitled property"}
                  </Link>
                )}
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                  <MapPin className="h-3 w-3 shrink-0 text-amber-600" />
                  <span>
                    {row.city || "Location not set"}
                    {row.state ? `, ${row.state}` : ""}
                  </span>
                  {row.category && <span>· {row.category}</span>}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        accessorKey: "status",
        sortable: true,
        cell: ({ row }) => {
          const statusInfo = hostPropertyStatus(row.status);
          return (
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  statusInfo.active
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : row.status === "draft"
                      ? "bg-slate-100 text-slate-700 border border-slate-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    statusInfo.active
                      ? "bg-emerald-500"
                      : row.status === "draft"
                        ? "bg-slate-500"
                        : "bg-amber-500"
                  }`}
                />
                <span>{statusInfo.label}</span>
              </span>
              {row.pendingChangeStatus === "submitted" && (
                <div className="text-[10px] font-semibold text-amber-700">Changes under review</div>
              )}
            </div>
          );
        },
      },
      {
        id: "inventory",
        header: "Inventory",
        cell: ({ row }) => {
          const hasUnits =
            row.hasMultipleUnits || row.inventoryVersion === 2 || Boolean(row.units?.length);
          return hasUnits ? (
            <div>
              <span className="inline-flex items-center gap-1 font-semibold text-[#1b2e4b]">
                <Building2 className="h-3.5 w-3.5 text-blue-600" />
                <span>{row.units?.length || 0} unit types</span>
              </span>
              {!isSupervisor && (
                <button
                  type="button"
                  onClick={() => setManagingUnitsProperty(row)}
                  className="block text-[11px] font-semibold text-blue-700 hover:text-blue-900 underline mt-0.5 cursor-pointer"
                >
                  Manage units
                </button>
              )}
            </div>
          ) : (
            <div>
              <span className="font-semibold text-slate-800">Entire stay</span>
              <p className="text-[11px] text-slate-400">Up to {row.guests || 2} guests</p>
            </div>
          );
        },
      },
      ...(!isSupervisor
        ? [
            {
              id: "basePrice",
              header: "Base Rate",
              accessorKey: "basePrice" as const,
              sortable: true,
              cell: ({ row }: { row: OwnerPropertyDraft }) => (
                <div>
                  <span className="font-bold text-slate-900">
                    {row.basePrice > 0 ? formatINR(row.basePrice) : "Not set"}
                  </span>
                  <span className="text-slate-400"> / night</span>
                  <div className="text-[10px] text-slate-400 capitalize">
                    {row.bookingMode === "instant" ? "⚡ Instant book" : "Request book"}
                  </div>
                </div>
              ),
            },
          ]
        : []),
      {
        id: "actions",
        header: "Actions",
        align: "right",
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            {!isSupervisor && (
              <Link
                to={`/host/properties/${row.id}/edit`}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              >
                {row.status === "draft" ? "Continue" : "Edit"}
              </Link>
            )}

            <Link
              to={`/host/calendar?propertyId=${row.id}`}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              title="Calendar"
            >
              <Calendar className="h-3 w-3" />
            </Link>

            {row.status === "published" && (
              <Link
                to={`/properties/${row.id}`}
                target="_blank"
                rel="noreferrer"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                title="Storefront"
              >
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}

            {row.status === "draft" && (
              <button
                type="button"
                onClick={() => setDeletingProperty(row)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                title="Delete draft"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  const paginatedGridProperties = useMemo(() => {
    const startIndex = (page - 1) * pageSize;
    return filteredProperties.slice(startIndex, startIndex + pageSize);
  }, [filteredProperties, page, pageSize]);

  const handleDeleteDraft = async () => {
    if (!deletingProperty) return;
    setIsDeleting(true);
    try {
      await removeOwnerDraft(deletingProperty.id);
      setProperties((current) => current.filter((item) => item.id !== deletingProperty.id));
      toast.success(`Draft "${deletingProperty.name || "Untitled"}" deleted successfully`);
      setDeletingProperty(null);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Could not delete draft.");
    } finally {
      setIsDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("all");
    setSortBy("newest");
  };

  return (
    <OwnerShell
      title={isSupervisor ? "Assigned Properties" : "My Properties"}
      subtitle={
        isSupervisor
          ? "View your assigned property listings, room availability, and operational details."
          : "Manage your property listings, room inventory, review status, and direct booking controls."
      }
      action={
        !isSupervisor ? (
          <Link
            to="/host/properties/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#243d64] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <Plus className="h-4 w-4" />
            <span>Add property</span>
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700 shadow-xs"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Portfolio Summary KPI Metrics Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {/* Total Properties */}
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
              statusFilter === "all"
                ? "border-[#1b2e4b] bg-blue-50/40 ring-1 ring-[#1b2e4b]"
                : "border-slate-200/90 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                All Listings
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Building2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{metrics.total}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Total registered properties</p>
            </div>
          </button>

          {/* Published */}
          <button
            type="button"
            onClick={() => setStatusFilter("published")}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              statusFilter === "published"
                ? "border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600"
                : "border-slate-200/90 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Published
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline gap-1.5">
                <p className="text-2xl font-extrabold text-emerald-700 sm:text-3xl">
                  {metrics.published}
                </p>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Live on storefront</p>
            </div>
          </button>

          {/* Under Review */}
          <button
            type="button"
            onClick={() => setStatusFilter("review")}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              statusFilter === "review"
                ? "border-amber-600 bg-amber-50/40 ring-1 ring-amber-600"
                : "border-slate-200/90 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Under Review
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-amber-700 sm:text-3xl">{metrics.review}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Awaiting verification</p>
            </div>
          </button>

          {/* Drafts */}
          <button
            type="button"
            onClick={() => setStatusFilter("draft")}
            className={`flex flex-col justify-between rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md outline-none focus-visible:ring-2 focus-visible:ring-slate-700 ${
              statusFilter === "draft"
                ? "border-slate-700 bg-slate-100 ring-1 ring-slate-700"
                : "border-slate-200/90 bg-white"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Drafts
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Pencil className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-slate-800 sm:text-3xl">{metrics.draft}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Unpublished setups</p>
            </div>
          </button>
        </div>

        {/* Search, Filter & View Controls Toolbar */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, city, state, or type..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Controls Right Section */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Type Filter */}
              <div className="relative">
                <select
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as "all" | "multi_unit" | "single_unit")
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus-visible:ring-2 focus-visible:ring-[#1b2e4b] cursor-pointer"
                >
                  <option value="all">All Inventory Types</option>
                  <option value="multi_unit">Multi-unit Properties</option>
                  <option value="single_unit">Single Stays / Villas</option>
                </select>
              </div>

              {/* Sort By */}
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as "newest" | "name" | "price_high" | "price_low")
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-700 outline-none focus:bg-white focus-visible:ring-2 focus-visible:ring-[#1b2e4b] cursor-pointer"
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="name">Sort: Name (A-Z)</option>
                  <option value="price_high">Price: High to Low</option>
                  <option value="price_low">Price: Low to High</option>
                </select>
              </div>

              {/* View Switcher (Grid vs Table) */}
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setViewMode("grid")}
                  className={`rounded-lg p-1.5 transition outline-none ${
                    viewMode === "grid"
                      ? "bg-white text-[#1b2e4b] shadow-2xs"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Table view"
                  onClick={() => setViewMode("table")}
                  className={`rounded-lg p-1.5 transition outline-none ${
                    viewMode === "table"
                      ? "bg-white text-[#1b2e4b] shadow-2xs"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Status Filter Tabs Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${metrics.total})`],
                  ["published", `Published (${metrics.published})`],
                  ["review", `Under Review (${metrics.review})`],
                  ["draft", `Drafts (${metrics.draft})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition outline-none ${
                    statusFilter === key
                      ? "bg-[#1b2e4b] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(search || statusFilter !== "all" || typeFilter !== "all") && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-slate-500 underline hover:text-[#1b2e4b]"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Properties Container */}
        <div>
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <TableSkeleton rows={4} columns={4} />
            </div>
          ) : filteredProperties.length > 0 ? (
            viewMode === "grid" ? (
              /* Grid / Card View */
              <div className="space-y-4">
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {paginatedGridProperties.map((property) => {
                    const statusInfo = hostPropertyStatus(property.status);
                    const hasUnits =
                      property.hasMultipleUnits ||
                      property.inventoryVersion === 2 ||
                      Boolean(property.units?.length);
                    const firstImage = resolvePropertyCoverImage(property as OwnerPropertyDraft & Record<string, unknown>);
                    const isExpanded = Boolean(expandedUnits[property.id]);

                    return (
                      <div
                        key={property.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:shadow-md hover:border-slate-300"
                      >
                        <div>
                          {/* Property Image Header */}
                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                            {firstImage ? (
                              <SmartImage
                                src={firstImage}
                                alt={property.name || "Property cover"}
                                widthHint={640}
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-slate-400">
                                <ImageIcon className="h-10 w-10 text-slate-300" />
                              </div>
                            )}

                            {/* Status Badge */}
                            <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs ${
                                  statusInfo.active
                                    ? "bg-emerald-600 text-white"
                                    : property.status === "draft"
                                      ? "bg-slate-800 text-white"
                                      : "bg-amber-600 text-white"
                                }`}
                              >
                                {statusInfo.label}
                              </span>
                              {property.pendingChangeStatus === "submitted" && (
                                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                  Updates Pending
                                </span>
                              )}
                            </div>

                            {/* Type & Booking Mode Badges */}
                            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                              {property.bookingMode === "instant" && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-xs">
                                  <Zap className="h-3 w-3 fill-slate-900 text-slate-900" />
                                  <span>Instant</span>
                                </span>
                              )}
                              {property.category && (
                                <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs backdrop-blur-xs">
                                  {property.category}
                                </span>
                              )}
                            </div>

                            {/* Starting Price Pill */}
                            {!isSupervisor && property.basePrice > 0 && (
                              <div className="absolute bottom-2.5 right-2.5 rounded-xl bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-xs shadow-xs">
                                {formatINR(property.basePrice)}
                                <span className="text-[10px] font-normal text-slate-300">
                                  {" "}
                                  / night
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Property Details */}
                          <div className="p-4 space-y-3">
                            <div>
                              <h3 className="text-base font-bold text-slate-900 truncate">
                                {property.name || "Untitled property"}
                              </h3>
                              <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                <span className="truncate">
                                  {property.city || "Location not set"}
                                  {property.state ? `, ${property.state}` : ""}
                                </span>
                              </div>
                            </div>

                            {/* Key Specs Pills */}
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 font-medium border border-slate-200">
                                <Users className="h-3.5 w-3.5 text-slate-400" />
                                <span>{property.guests || 2} guests</span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 font-medium border border-slate-200">
                                <Bed className="h-3.5 w-3.5 text-slate-400" />
                                <span>{property.bedrooms || 1} bed</span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 font-medium border border-slate-200">
                                <Bath className="h-3.5 w-3.5 text-slate-400" />
                                <span>{property.bathrooms || 1} bath</span>
                              </span>
                            </div>

                            {/* Multi-unit Controls Header (Owner-only controls) */}
                            {hasUnits && !isSupervisor && (
                              <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-2.5">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1b2e4b]">
                                    <Building2 className="h-3.5 w-3.5 text-blue-600" />
                                    <span>
                                      {property.units?.length || 0} unit{" "}
                                      {property.units?.length === 1 ? "type" : "types"} configured
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setManagingUnitsProperty(property)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100/60 transition shadow-2xs cursor-pointer"
                                    >
                                      <span>Manage</span>
                                      <ArrowRight className="h-2.5 w-2.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleExpandUnits(property.id)}
                                      className="p-0.5 text-slate-400 hover:text-slate-700 outline-none cursor-pointer"
                                      title={
                                        isExpanded ? "Hide inline details" : "Show inline details"
                                      }
                                    >
                                      {isExpanded ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>

                                {/* Collapsible Unit Inventory Controls */}
                                {isExpanded && (
                                  <div className="mt-3 pt-3 border-t border-blue-200/70 space-y-3">
                                    <div className="flex items-center justify-between rounded-lg bg-white p-2 border border-slate-200 text-xs">
                                      <span className="font-semibold text-slate-700">
                                        Property booking status
                                      </span>
                                      <UnitBookingControl
                                        key={`${property.id}:${property.individualUnitBookingEnabled}`}
                                        propertyId={property.id}
                                        enabled={property.individualUnitBookingEnabled === true}
                                        inventoryReady={property.inventoryVersion === 2}
                                        compact
                                      />
                                    </div>
                                    <IndividualUnitControls
                                      propertyId={property.id}
                                      previews={property.units}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Action Footer */}
                        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 p-3">
                          {isSupervisor ? (
                            <Link
                              to={`/host/bookings?propertyId=${property.id}`}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                            >
                              <CalendarCheck2 className="h-3.5 w-3.5" />
                              <span>View Bookings</span>
                            </Link>
                          ) : (
                            <Link
                              to={`/host/properties/${property.id}/edit`}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>
                                {property.status === "draft"
                                  ? `Continue (Step ${Math.min((property.currentStep || 0) + 1, 7)}/7)`
                                  : "Edit property"}
                              </span>
                            </Link>
                          )}

                          <div className="flex items-center gap-1.5">
                            <Link
                              to={`/host/calendar?propertyId=${property.id}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                              title="View property calendar"
                            >
                              <Calendar className="h-3.5 w-3.5" />
                            </Link>

                            <Link
                              to={`/host/bookings?propertyId=${property.id}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                              title="View bookings for this property"
                            >
                              <CalendarCheck2 className="h-3.5 w-3.5" />
                            </Link>

                            {!isSupervisor && (
                              <Link
                                to={`/host/properties/${property.id}/staff`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                                title="Manage property staff & supervisors"
                              >
                                <Users className="h-3.5 w-3.5" />
                              </Link>
                            )}

                            {property.status === "published" &&
                              (isMultiDomainRoutingEnabled() ? (
                                <a
                                  href={`${getConfiguredAppOrigins().guest}/properties/${property.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                                  title="View on guest storefront"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : (
                                <Link
                                  to={`/properties/${property.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                                  title="View on guest storefront"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                              ))}

                            {property.status === "draft" && (
                              <button
                                type="button"
                                onClick={() => setDeletingProperty(property)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition hover:bg-red-100"
                                title="Delete draft permanently"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredProperties.length > pageSize && (
                  <div className="rounded-2xl border border-slate-200/90 bg-white">
                    <ReusablePagination
                      currentPage={page}
                      pageSize={pageSize}
                      totalRecords={filteredProperties.length}
                      onPageChange={setPage}
                      onPageSizeChange={setPageSize}
                      pageSizeOptions={[6, 12, 24]}
                    />
                  </div>
                )}
              </div>
            ) : (
              /* Table View */
              <ReusableTable<OwnerPropertyDraft>
                data={filteredProperties}
                columns={tableColumns}
                pagination={{
                  currentPage: page,
                  pageSize: pageSize,
                  totalRecords: filteredProperties.length,
                  onPageChange: setPage,
                  onPageSizeChange: setPageSize,
                  pageSizeOptions: [6, 12, 24],
                }}
              />
            )
          ) : (
            /* Empty State */
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50 text-slate-400 border border-slate-200">
                <Building2 className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {search || statusFilter !== "all" || typeFilter !== "all"
                  ? "No matching properties found"
                  : "No properties registered yet"}
              </h3>
              <p className="mt-1.5 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                {search || statusFilter !== "all" || typeFilter !== "all"
                  ? "Try adjusting your search query, status filters, or property types."
                  : "Welcome to StayCo Hosting! Create your first property listing to reach guests looking for great stays."}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                {search || statusFilter !== "all" || typeFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
                  >
                    <span>Clear all filters</span>
                  </button>
                ) : !isSupervisor ? (
                  <Link
                    to="/host/properties/new"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#243d64]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add your first property</span>
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Manage Room Units Modal */}
      {managingUnitsProperty && (
        <Modal
          size="xl"
          title={managingUnitsProperty.name || "Manage Property Units"}
          description="Review room types, update photos and amenities, and toggle booking availability."
          onClose={() => setManagingUnitsProperty(null)}
        >
          <div className="space-y-4 py-1">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-900">
                    Property Booking Master Switch
                  </p>
                  <p className="text-xs text-blue-700 leading-relaxed mt-0.5">
                    Enable or disable bookings across all units in this property simultaneously.
                  </p>
                </div>
                <UnitBookingControl
                  key={`${managingUnitsProperty.id}:${managingUnitsProperty.individualUnitBookingEnabled}`}
                  propertyId={managingUnitsProperty.id}
                  enabled={managingUnitsProperty.individualUnitBookingEnabled === true}
                  inventoryReady={managingUnitsProperty.inventoryVersion === 2}
                  compact
                />
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Configured Room Units ({managingUnitsProperty.units?.length || 0})
              </h4>
              <IndividualUnitControls
                propertyId={managingUnitsProperty.id}
                previews={managingUnitsProperty.units}
              />
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setManagingUnitsProperty(null)}
                className="rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#243d64] transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Draft Confirmation Modal */}
      {deletingProperty && (
        <Modal
          title="Delete draft listing?"
          description="Are you sure you want to delete this property draft permanently?"
          onClose={() => {
            if (!isDeleting) setDeletingProperty(null);
          }}
        >
          <div className="space-y-4 p-1">
            <div className="rounded-xl border border-red-100 bg-red-50/70 p-4">
              <div className="flex items-start gap-3">
                <Trash2 className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <h4 className="text-sm font-bold text-red-900">
                    {deletingProperty.name || "Untitled draft"}
                  </h4>
                  <p className="mt-1 text-xs text-red-700 leading-relaxed">
                    This draft and all associated draft room units will be permanently deleted. This
                    action cannot be undone.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingProperty(null)}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 active:scale-98"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteDraft}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50 active:scale-98"
              >
                {isDeleting && (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                )}
                <span>{isDeleting ? "Deleting..." : "Delete permanently"}</span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </OwnerShell>
  );
}

export default OwnerPropertiesPage;
