import { useAuth } from "@/features/auth/AuthProvider";
import UnitBookingControl from "@/components/UnitBookingControl";
import IndividualUnitControls from "@/components/IndividualUnitControls";
import { firestore } from "@/lib/firebase";
import { recoverSubmittedUnits } from "@/services/submittedUnits";
import { adminOperation } from "@/services/operationsService";
import { submittedUnitsSchema } from "../../functions/src/domain/submittedUnits";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit,
  ExternalLink,
  Eye,
  FileCheck2,
  Image as ImageIcon,
  MapPin,
  Pencil,
  ShieldCheck,
  Tag,
  Users,
} from "lucide-react";

type Source = "property" | "submission";
type DetailRecord = Record<string, unknown>;

function valueOf(value: unknown) {
  if (Array.isArray(value))
    return (
      value
        .map((item) => String(item))
        .filter(Boolean)
        .join(", ") || "-"
    );
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined || value === "") return "-";
  return String(value);
}

function DetailItem({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-3">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="mt-1 break-words text-xs font-semibold leading-relaxed text-slate-900">
        {valueOf(value)}
      </dd>
    </div>
  );
}

function ReviewSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
        {Icon && <Icon className="h-4 w-4 text-[#1b2e4b]" />}
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
      </div>
      <div>{children}</div>
    </section>
  );
}

function imageUrlOf(image: unknown) {
  if (typeof image === "string") return image;
  if (typeof image === "object" && image && "url" in image) return String(image.url ?? "");
  return "";
}

const pendingFieldLabels: Record<string, string> = {
  category: "Category",
  name: "Property name",
  tagline: "Tagline",
  description: "Description",
  address: "Address",
  city: "City",
  state: "State",
  postcode: "Postcode",
  landmark: "Landmark",
  guests: "Maximum guests",
  bedrooms: "Bedrooms",
  beds: "Beds",
  bathrooms: "Bathrooms",
  amenities: "Amenities",
  houseRules: "House rules",
  checkIn: "Check-in",
  checkOut: "Check-out",
  cancellationPolicy: "Cancellation policy",
  images: "Photos",
  basePrice: "Base price",
  cleaningFee: "Cleaning fee",
  serviceFee: "Service fee",
  serviceFeePercent: "Service fee (%)",
  taxPercent: "GST (%)",
  weekendPremium: "Weekend premium",
  minimumStay: "Minimum stay",
  bookingMode: "Booking mode",
  freeCancellation: "Free cancellation",
  units: "Individual units",
};

export function AdminPropertyDetailPage({ source }: { source: Source }) {
  const { id } = useParams();
  const { role } = useAuth();
  const [record, setRecord] = useState<DetailRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [editDraft, setEditDraft] = useState({
    name: "",
    city: "",
    state: "",
    basePrice: "",
    description: "",
  });
  const collectionName = source === "property" ? "properties" : "ownerApplications";
  const backTo = source === "property" ? "/admin/properties" : "/admin/property-submissions";

  useEffect(() => {
    if (!firestore || !id) return;
    void getDoc(doc(firestore, collectionName, id))
      .then(async (snapshot) => {
        if (!snapshot.exists()) setError("This property record could not be found.");
        else
          setRecord(
            source === "property"
              ? await recoverSubmittedUnits(id, snapshot.data())
              : snapshot.data(),
          );
      })
      .catch(() => setError("Property details could not be loaded."))
      .finally(() => setLoading(false));
  }, [collectionName, id]);

  if (loading)
    return (
      <div className="mx-auto max-w-6xl p-8 text-center text-xs text-slate-500">
        Loading property details...
      </div>
    );

  const pendingChanges =
    source === "property" && record?.pendingChanges && typeof record.pendingChanges === "object"
      ? (record.pendingChanges as DetailRecord)
      : {};
  const hasPendingChanges = Object.keys(pendingChanges).length > 0;
  const changedFields = Object.entries(pendingChanges)
    .filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(record?.[key]))
    .map(([key, value]) => ({ label: pendingFieldLabels[key] ?? key, value }))
    .filter(({ label }) => label !== "currentStep" && label !== "hasMultipleUnits");
  const profile =
    source === "submission" && record?.propertyProfile && typeof record.propertyProfile === "object"
      ? (record.propertyProfile as DetailRecord)
      : { ...(record ?? {}), ...pendingChanges };
  const propertyId =
    source === "property"
      ? id
      : typeof record?.linkedPropertyId === "string"
        ? record.linkedPropertyId
        : "";
  const name = String(profile.name ?? profile.title ?? "Property details");
  const parsedUnits = submittedUnitsSchema.safeParse(profile.units);
  const images = Array.isArray(profile.images) ? profile.images : [];
  const imageUrls = [...images, ...(Array.isArray(profile.imageUrls) ? profile.imageUrls : [])]
    .map(imageUrlOf)
    .filter(Boolean)
    .filter((url, index, values) => values.indexOf(url) === index);
  const status = String(record?.status ?? "pending").replace(/_/g, " ");
  const location = [profile.city, profile.state, profile.postcode].filter(Boolean).join(", ");

  const startEditing = () => {
    setEditDraft({
      name: String(profile.name ?? ""),
      city: String(profile.city ?? ""),
      state: String(profile.state ?? ""),
      basePrice: String(profile.basePrice ?? ""),
      description: String(profile.description ?? ""),
    });
    setEditing(true);
    setActionMessage("");
  };

  const saveSubmission = async () => {
    if (!id) return;
    setSaving(true);
    setError("");
    try {
      await adminOperation({
        action: "owner_application_update",
        targetId: id,
        propertyData: {
          ...editDraft,
          basePrice: editDraft.basePrice ? Number(editDraft.basePrice) : 0,
        },
      });
      setRecord((current) =>
        current
          ? {
              ...current,
              propertyProfile: {
                ...((current.propertyProfile as DetailRecord) ?? {}),
                ...editDraft,
                basePrice: editDraft.basePrice ? Number(editDraft.basePrice) : 0,
              },
            }
          : current,
      );
      setEditing(false);
      setActionMessage("Submission updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update submission.");
    } finally {
      setSaving(false);
    }
  };

  const approveSubmission = async () => {
    if (!id) return;
    setSaving(true);
    setError("");
    try {
      await adminOperation({
        action: "owner_application_status",
        targetId: id,
        status: "approved",
      });
      setRecord((current) => (current ? { ...current, status: "approved" } : current));
      setActionMessage("Host application approved and the property was created for review.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve submission.");
    } finally {
      setSaving(false);
    }
  };

  const approvePendingChanges = async () => {
    if (!id) return;
    setSaving(true);
    setError("");
    try {
      await adminOperation({ action: "property_update", targetId: id, applyPendingChanges: true });
      setRecord((current) => {
        if (!current) return current;
        const next = { ...current, ...pendingChanges };
        delete next.pendingChanges;
        delete next.pendingChangeStatus;
        delete next.pendingChangesUpdatedAt;
        return next;
      });
      setActionMessage("Property changes approved and published to the live listing.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not approve property changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to {source === "property" ? "property review" : "property submissions"}</span>
      </Link>

      {/* Hero Banner */}
      <div className="overflow-hidden rounded-3xl bg-[#1b2e4b] p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-amber-300 border border-white/15">
                StayCo Control
              </span>
              <span className="text-xs text-white/50">·</span>
              <span className="text-xs text-white/70">
                {source === "property" ? "Property File" : "Host Submission"}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {name}
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              {source === "property"
                ? "Complete property details, pricing policies, and inventory controls."
                : "Submitted property listing details and host application."}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold capitalize text-white border border-white/20">
              {status}
            </span>

            {hasPendingChanges && (
              <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white">
                Changes pending review
              </span>
            )}

            {source === "property" && record?.pendingChangeStatus === "submitted" && (
              <button
                type="button"
                aria-busy={saving}
                disabled={saving}
                onClick={() => void approvePendingChanges()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-600 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{saving ? "Approving..." : "Approve changes"}</span>
              </button>
            )}

            {source === "submission" && status === "pending" && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={startEditing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  aria-busy={saving}
                  disabled={saving}
                  onClick={() => void approveSubmission()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{saving ? "Approving..." : "Approve"}</span>
                </button>
              </>
            )}

            {role === "super_admin" && propertyId && (
              <Link
                to={`/admin/properties/${propertyId}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#1b2e4b] shadow-xs hover:bg-slate-100"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Property</span>
              </Link>
            )}
          </div>
        </div>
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

      {actionMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Pending Changes Attention Callout */}
      {source === "property" && hasPendingChanges && (
        <section
          className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-5 shadow-xs"
          aria-labelledby="pending-changes-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/80 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                Staff Attention Required
              </span>
              <h2 id="pending-changes-heading" className="text-sm font-bold text-slate-900">
                Changes requiring review
              </h2>
            </div>
            <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-900">
              {changedFields.length} {changedFields.length === 1 ? "field modified" : "fields modified"}
            </span>
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {changedFields.map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-amber-200 bg-white p-3">
                <p className="text-[11px] font-semibold text-slate-400">{label}</p>
                <p className="mt-0.5 line-clamp-2 text-xs font-bold text-slate-900">
                  {valueOf(value)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Submission Edit Form */}
      {editing && (
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Edit submission</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">
              Property name
              <input
                value={editDraft.name}
                onChange={(e) => setEditDraft((curr) => ({ ...curr, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Base price (INR)
              <input
                type="number"
                value={editDraft.basePrice}
                onChange={(e) => setEditDraft((curr) => ({ ...curr, basePrice: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              City
              <input
                value={editDraft.city}
                onChange={(e) => setEditDraft((curr) => ({ ...curr, city: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              State
              <input
                value={editDraft.state}
                onChange={(e) => setEditDraft((curr) => ({ ...curr, state: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Description
              <textarea
                rows={4}
                value={editDraft.description}
                onChange={(e) =>
                  setEditDraft((curr) => ({ ...curr, description: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSubmission()}
              className="min-h-[38px] rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#243d64] disabled:opacity-50 active:scale-98"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(false)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-98"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* 2-Column Content Layout */}
      {!error && (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
          <div className="space-y-6">
            <ReviewSection title="Property overview" icon={Building2}>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                {valueOf(profile.description)}
              </p>
              <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <DetailItem label="Tagline" value={profile.tagline} />
                <DetailItem label="Category" value={profile.category} />
                <DetailItem label="Location" value={location} />
                <DetailItem label="Address" value={profile.address} />
                <DetailItem label="Landmark" value={profile.landmark} />
                <DetailItem
                  label="Coordinates"
                  value={[profile.latitude, profile.longitude]
                    .filter((v) => v !== null && v !== undefined)
                    .join(", ")}
                />
              </dl>
            </ReviewSection>

            <ReviewSection title="Stay setup & capacity" icon={Users}>
              {source === "property" && propertyId && (
                <IndividualUnitControls
                  propertyId={propertyId}
                  admin
                  previews={parsedUnits.success ? parsedUnits.data : []}
                />
              )}

              {source === "submission" && parsedUnits.success ? (
                <div className="mb-4 space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-900">
                    Individual units ({parsedUnits.data.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Submitted unit details. Booking availability is managed separately.
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {parsedUnits.data.map((unit, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5"
                      >
                        <h4 className="text-xs font-bold text-slate-900">{unit.name}</h4>
                        <p className="mt-1 text-[11px] text-slate-600">
                          {unit.maxGuests} guests · {unit.bedrooms} bedrooms · {unit.bathrooms} bathrooms
                        </p>
                        <p className="mt-1 text-xs font-bold text-emerald-700">
                          INR {unit.pricePerNight.toLocaleString("en-IN")} / night
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : !parsedUnits.success && profile.hasMultipleUnits ? (
                <p role="alert" className="text-xs text-rose-600 mb-3">
                  Unit details need correction in the property editor.
                </p>
              ) : null}

              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <DetailItem label="Guests" value={profile.guests} />
                <DetailItem label="Bedrooms" value={profile.bedrooms} />
                <DetailItem label="Beds" value={profile.beds} />
                <DetailItem label="Bathrooms" value={profile.bathrooms} />
              </dl>

              <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">Amenities</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {valueOf(profile.amenities)}
              </p>

              <h3 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-400">House rules</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {valueOf(profile.houseRules)}
              </p>
            </ReviewSection>

            <ReviewSection title="Property media" icon={ImageIcon}>
              {imageUrls.length ? (
                <>
                  <p className="mb-3 text-xs text-slate-500">
                    {imageUrls.length} uploaded {imageUrls.length === 1 ? "photo" : "photos"}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {imageUrls.map((url, index) => (
                      <a
                        key={`${url}-${index}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative block aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={url}
                          alt={`${name} photo ${index + 1}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Eye className="h-5 w-5 text-white" />
                        </div>
                      </a>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">No property images have been uploaded.</p>
              )}
            </ReviewSection>
          </div>

          {/* Right Column: Policies & Metadata */}
          <div className="space-y-6">
            <ReviewSection title="Pricing details" icon={DollarSign}>
              <dl className="grid gap-2.5">
                <DetailItem
                  label="Base price"
                  value={profile.basePrice ? `Rs ${profile.basePrice} per night` : "-"}
                />
                <DetailItem
                  label="Cleaning fee"
                  value={profile.cleaningFee ? `Rs ${profile.cleaningFee}` : "Rs 0"}
                />
                {Number(profile.serviceFee ?? 0) > 0 && (
                  <DetailItem
                    label="Service fee amount"
                    value={`Rs ${profile.serviceFee}`}
                  />
                )}
                {Number(profile.serviceFeePercent ?? 0) > 0 && (
                  <DetailItem
                    label="Service fee (%)"
                    value={`${profile.serviceFeePercent}%`}
                  />
                )}
                <DetailItem label="GST (%)" value={`${profile.taxPercent ?? 0}%`} />
                <DetailItem
                  label="Weekend premium"
                  value={profile.weekendPremium ? `Rs ${profile.weekendPremium}` : "Rs 0"}
                />
              </dl>
            </ReviewSection>

            <ReviewSection title="Booking terms & policies" icon={Calendar}>
              <dl className="grid gap-2.5">
                <DetailItem
                  label="Booking mode"
                  value={profile.bookingMode ?? (profile.instantBook ? "instant" : "request")}
                />
                <DetailItem
                  label="Minimum stay"
                  value={profile.minimumStay ? `${profile.minimumStay} nights` : "-"}
                />
                <DetailItem
                  label="Check-in / check-out"
                  value={[profile.checkIn, profile.checkOut].filter(Boolean).join(" / ")}
                />
                <DetailItem label="Free cancellation" value={profile.freeCancellation} />
                <DetailItem label="Cancellation policy" value={profile.cancellationPolicy} />
              </dl>
            </ReviewSection>

            <ReviewSection title="Listing controls & audit" icon={ShieldCheck}>
              {source === "property" && propertyId && (
                <div className="mb-4">
                  <UnitBookingControl
                    key={`${propertyId}:${record?.individualUnitBookingEnabled}`}
                    propertyId={propertyId}
                    enabled={record?.individualUnitBookingEnabled === true}
                    admin
                  />
                </div>
              )}
              <dl className="grid gap-2.5">
                <DetailItem label="Approval status" value={record?.approvalStatus} />
                <DetailItem
                  label="Approved by"
                  value={record?.approvedByName ?? record?.approvedBy ?? "Not recorded"}
                />
                <DetailItem label="Verification status" value={record?.verificationStatus} />
                <DetailItem
                  label="Owner ID"
                  value={record?.ownerRecordId ?? "Pending assignment"}
                />
                <DetailItem
                  label="Property record ID"
                  value={record?.propertyRecordId ?? "Pending assignment"}
                />
              </dl>
            </ReviewSection>

            {source === "submission" && Boolean(record?.message) ? (
              <ReviewSection title="Host message">
                <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                  {valueOf(record?.message)}
                </p>
              </ReviewSection>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminPropertyDetailPage;
