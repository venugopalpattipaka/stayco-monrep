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
    <div className="rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-3">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-text)]">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium leading-6 text-[var(--color-navy)]">
        {valueOf(value)}
      </dd>
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-4">
      <h2 className="font-display text-2xl text-[var(--color-navy)]">{title}</h2>
      <div className="mt-4">{children}</div>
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
      <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-[var(--color-muted-text)]">
        Loading property details...
      </p>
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
    <section className="mx-auto max-w-6xl px-4 py-6 lg:px-8">
      <Link
        to={backTo}
        className="focus-ring text-sm font-semibold text-[var(--color-navy)] underline-offset-4 hover:underline"
      >
        Back to {source === "property" ? "property review" : "property submissions"}
      </Link>
      <div className="mt-6 rounded-3xl bg-[var(--color-navy)] px-6 py-7 text-white sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
              StayCo control
            </p>
            <h1 className="mt-3 font-display text-4xl text-white">{name}</h1>
            <p className="mt-3 text-sm text-slate-300">
              {source === "property"
                ? "Complete property details and operational settings."
                : "Submitted property and host application details."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold capitalize text-white">
              {status}
            </span>
            {hasPendingChanges ? (
              <span className="rounded-full bg-[var(--color-amber)] px-3 py-1.5 text-xs font-semibold text-white">
                Changes pending review
              </span>
            ) : null}
            {source === "property" && record?.pendingChangeStatus === "submitted" ? (
              <button
                type="button"
                aria-busy={saving}
                disabled={saving}
                onClick={() => void approvePendingChanges()}
                className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-amber)] px-5 py-2.5 text-sm font-semibold !text-white disabled:cursor-wait disabled:opacity-60"
              >
                {saving ? "Approving..." : "Approve changes"}
              </button>
            ) : null}
            {source === "submission" && status === "pending" ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={startEditing}
                  className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-amber)] px-5 py-2.5 text-sm font-semibold !text-white disabled:opacity-60"
                >
                  Edit
                </button>
                <button
                  type="button"
                  aria-busy={saving}
                  disabled={saving}
                  onClick={() => void approveSubmission()}
                  className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-amber)] px-5 py-2.5 text-sm font-semibold !text-white disabled:cursor-wait disabled:opacity-60"
                >
                  {saving ? "Approving..." : "Approve"}
                </button>
              </>
            ) : null}
            {role === "super_admin" && propertyId ? (
              <Link
                to={`/admin/properties/${propertyId}/edit`}
                className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--color-amber)] px-5 py-2.5 text-sm font-semibold !text-white"
              >
                Edit Property
              </Link>
            ) : null}
          </div>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {actionMessage ? (
        <p role="status" className="mt-6 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
          {actionMessage}
        </p>
      ) : null}
      {source === "property" && hasPendingChanges ? (
        <section
          className="mt-6 rounded-2xl border-2 border-[var(--color-amber)] bg-amber-50 p-5"
          aria-labelledby="pending-changes-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-amber)]">
                Admin attention
              </p>
              <h2
                id="pending-changes-heading"
                className="mt-1 text-xl font-semibold text-[var(--color-navy)]"
              >
                Changes requiring review
              </h2>
            </div>
            <span className="rounded-full bg-[var(--color-amber)] px-3 py-1 text-xs font-semibold text-white">
              {changedFields.length} {changedFields.length === 1 ? "change" : "changes"}
            </span>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {changedFields.map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-amber-200 bg-white px-3 py-2">
                <p className="text-xs font-semibold text-[var(--color-muted-text)]">{label}</p>
                <p className="mt-1 line-clamp-2 text-sm font-semibold text-[var(--color-navy)]">
                  {valueOf(value)}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {editing ? (
        <section className="mt-6 rounded-2xl border border-[var(--color-border)] bg-white p-5">
          <h2 className="font-display text-2xl text-[var(--color-navy)]">Edit submission</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Property name
              <input
                value={editDraft.name}
                onChange={(event) =>
                  setEditDraft((current) => ({ ...current, name: event.target.value }))
                }
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>
            <label className="text-sm font-semibold">
              Base price
              <input
                type="number"
                value={editDraft.basePrice}
                onChange={(event) =>
                  setEditDraft((current) => ({ ...current, basePrice: event.target.value }))
                }
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>
            <label className="text-sm font-semibold">
              City
              <input
                value={editDraft.city}
                onChange={(event) =>
                  setEditDraft((current) => ({ ...current, city: event.target.value }))
                }
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>
            <label className="text-sm font-semibold">
              State
              <input
                value={editDraft.state}
                onChange={(event) =>
                  setEditDraft((current) => ({ ...current, state: event.target.value }))
                }
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Description
              <textarea
                rows={4}
                value={editDraft.description}
                onChange={(event) =>
                  setEditDraft((current) => ({ ...current, description: event.target.value }))
                }
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>
          </div>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSubmission()}
              className="rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(false)}
              className="rounded-full border px-5 py-3 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}
      {!error ? (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
            <div className="space-y-6">
              <ReviewSection title="Property overview">
                <p className="whitespace-pre-wrap text-sm leading-7 text-[var(--color-muted-text)]">
                  {valueOf(profile.description)}
                </p>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <DetailItem label="Tagline" value={profile.tagline} />
                  <DetailItem label="Category" value={profile.category} />
                  <DetailItem label="Location" value={location} />
                  <DetailItem label="Address" value={profile.address} />
                  <DetailItem label="Landmark" value={profile.landmark} />
                  <DetailItem
                    label="Coordinates"
                    value={[profile.latitude, profile.longitude]
                      .filter((value) => value !== null && value !== undefined)
                      .join(", ")}
                  />
                </dl>
              </ReviewSection>
              <ReviewSection title="Stay setup">
                {source === "property" && propertyId && (
                  <IndividualUnitControls
                    propertyId={propertyId}
                    admin
                    previews={parsedUnits.success ? parsedUnits.data : []}
                  />
                )}
                {source === "submission" && parsedUnits.success ? (
                  <div className="mb-5 space-y-3">
                    <h3 className="font-semibold">Individual units ({parsedUnits.data.length})</h3>
                    <p className="text-xs text-[var(--color-muted-text)]">
                      Submitted unit details. Booking availability is managed separately.
                    </p>
                    {parsedUnits.data.map((unit, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-[var(--color-border)] p-4"
                      >
                        <h4 className="font-semibold">{unit.name}</h4>
                        <p className="mt-2 text-sm">
                          {unit.maxGuests} guests · {unit.bedrooms} bedrooms · {unit.bathrooms}{" "}
                          bathrooms
                        </p>
                        <p className="mt-2 text-sm font-semibold">
                          INR {unit.pricePerNight.toLocaleString("en-IN")} / night
                        </p>
                      </div>
                    ))}
                  </div>
                ) : !parsedUnits.success && profile.hasMultipleUnits ? (
                  <p role="alert">Unit details need correction in the property editor.</p>
                ) : null}
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <DetailItem label="Guests" value={profile.guests} />
                  <DetailItem label="Bedrooms" value={profile.bedrooms} />
                  <DetailItem label="Beds" value={profile.beds} />
                  <DetailItem label="Bathrooms" value={profile.bathrooms} />
                </dl>
                <h3 className="mt-5 text-sm font-semibold text-[var(--color-navy)]">Amenities</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">
                  {valueOf(profile.amenities)}
                </p>
                <h3 className="mt-5 text-sm font-semibold text-[var(--color-navy)]">House rules</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">
                  {valueOf(profile.houseRules)}
                </p>
              </ReviewSection>
              <ReviewSection title="Property media">
                {imageUrls.length ? (
                  <>
                    <p className="mb-3 text-sm text-[var(--color-muted-text)]">
                      {imageUrls.length} uploaded {imageUrls.length === 1 ? "image" : "images"}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {imageUrls.map((url, index) => (
                        <a
                          key={`${url}-${index}`}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-ring block overflow-hidden rounded-xl"
                        >
                          <img
                            src={url}
                            alt={`${name} ${index + 1}`}
                            className="h-48 w-full object-cover transition duration-200 hover:scale-[1.03]"
                          />
                        </a>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[var(--color-muted-text)]">
                    No property images have been uploaded.
                  </p>
                )}
              </ReviewSection>
            </div>
            <div className="space-y-6">
              <ReviewSection title="Pricing">
                <dl className="grid gap-3">
                  <DetailItem
                    label="Base price"
                    value={profile.basePrice ? `Rs ${profile.basePrice} per night` : "-"}
                  />
                  <DetailItem
                    label="Cleaning fee"
                    value={profile.cleaningFee ? `Rs ${profile.cleaningFee}` : "Rs 0"}
                  />
                  <DetailItem
                    label="Service fee amount"
                    value={profile.serviceFee ? `Rs ${profile.serviceFee}` : "Rs 0"}
                  />
                  <DetailItem
                    label="Service fee (%)"
                    value={`${profile.serviceFeePercent ?? 8}%`}
                  />
                  <DetailItem label="GST (%)" value={`${profile.taxPercent ?? 0}%`} />
                  <DetailItem
                    label="Weekend premium"
                    value={profile.weekendPremium ? `Rs ${profile.weekendPremium}` : "Rs 0"}
                  />
                </dl>
              </ReviewSection>
              <ReviewSection title="Booking and policy">
                <dl className="grid gap-3">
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
                  <DetailItem label="Cancellation terms" value={profile.cancellationPolicy} />
                </dl>
              </ReviewSection>
              <ReviewSection title="Listing controls">
                {source === "property" && propertyId && (
                  <UnitBookingControl
                    key={`${propertyId}:${record?.individualUnitBookingEnabled}`}
                    propertyId={propertyId}
                    enabled={record?.individualUnitBookingEnabled === true}
                    admin
                  />
                )}
                <dl className="grid gap-3">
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
              {source === "submission" ? (
                <ReviewSection title="Host message">
                  <p className="text-sm leading-7 text-[var(--color-muted-text)]">
                    {valueOf(record?.message)}
                  </p>
                </ReviewSection>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
