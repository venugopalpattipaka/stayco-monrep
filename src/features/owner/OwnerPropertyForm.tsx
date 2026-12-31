import { FormField } from "@/components/FormField";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  deletePropertyImage,
  uploadPendingPropertyImage,
  validatePropertyImage,
} from "@/services/imageUploadService";
import {
  createOwnerDraft,
  emptyDraft,
  getOwnerProperty,
  saveOwnerDraft,
  saveOwnerPropertyChanges,
  submitOwnerProperty,
} from "@/services/ownerService";
import { adminOperation } from "@/services/operationsService";
import { recoverSubmittedUnits } from "@/services/submittedUnits";
import { submittedUnitsSchema } from "../../../functions/src/domain/submittedUnits";
import {
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  countTrimmedDescriptionChars,
  validatePropertyDescription,
} from "../../../functions/src/domain/propertyValidation";
import { validateIndiaCoordinates } from "../../../functions/src/domain/indiaLocation";
import HostLocationPicker from "@/components/HostLocationPicker";
import { HostAddOnsEditor } from "@/components/HostAddOnsEditor";
import type { OwnerPropertyDraft } from "@/types/firestore";
import { isNativePlatform, pickNativePhotos } from "@/platform";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

function NativePhotoButtons({
  onFiles,
}: {
  onFiles: (files: FileList | File[] | null) => Promise<void>;
}) {
  if (!isNativePlatform()) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() =>
          void pickNativePhotos("camera", 1)
            .then((files) => {
              if (files.length) void onFiles(files);
            })
            .catch((err) => toast.error(err instanceof Error ? err.message : "Camera unavailable."))
        }
        className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800"
      >
        Take Photo
      </button>
      <button
        type="button"
        onClick={() =>
          void pickNativePhotos("gallery", 10)
            .then((files) => {
              if (files.length) void onFiles(files);
            })
            .catch((err) => toast.error(err instanceof Error ? err.message : "Gallery unavailable."))
        }
        className="rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white"
      >
        Choose from Gallery
      </button>
    </div>
  );
}

const steps = [
  "Name and description",
  "Address",
  "Capacity, rooms, minimum nights and pricing",
  "Amenities",
  "Rules and policies",
  "Images",
  "Review",
];

function normalizeEditorStep(step: number) {
  if (step <= 3) return step;
  if (step <= 6) return 4;
  if (step === 7) return 5;
  if (step === 8 || step === 10 || step === 12) return 6;
  return 7;
}

function parseGoogleMapsCoordinates(value: string) {
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (
      Number.isFinite(latitude) &&
      Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) &&
      Math.abs(longitude) <= 180
    )
      return { latitude, longitude };
  }
  return null;
}
const categories = [
  ["🌾", "Farmstay"],
  ["🏨", "Resort"],
  ["🏊", "Pool villa"],
  ["⛺", "Camping"],
  ["✨", "Glamping"],
  ["🏛️", "Heritage stay"],
  ["🏡", "Weekend home"],
  ["🏢", "Service apartment"],
  ["🏠", "Cottage"],
  ["🛶", "Houseboat"],
  ["🏕️", "Cabin"],
  ["✦", "Other"],
] as const;
const amenities = [
  "Wi-Fi",
  "Kitchen",
  "Parking",
  "Air conditioning",
  "Pool",
  "Bonfire",
  "Trekking",
  "Cycling",
  "Restaurant",
  "Bar",
  "Spa",
  "Garden",
  "Pet friendly",
  "Workspace",
  "Caretaker",
];
type EditorUnit = {
  name: string;
  quantity: number | "";
  maxGuests: number | "";
  bedrooms: number | "";
  beds?: number | "";
  bathrooms: number | "";
  pricePerNight: number | string;
};
type DraftFields = Omit<
  OwnerPropertyDraft,
  "id" | "ownerId" | "createdAt" | "updatedAt" | "units"
> & { units?: EditorUnit[] };

export function OwnerPropertyForm({
  propertyId,
  adminMode = false,
}: {
  propertyId?: string;
  adminMode?: boolean;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [id, setId] = useState(propertyId ?? "");
  const [draft, setDraft] = useState<DraftFields>(emptyDraft());
  const [loading, setLoading] = useState(Boolean(propertyId));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [activeProperty, setActiveProperty] = useState(false);
  const [customAmenity, setCustomAmenity] = useState("");
  const [editingSection, setEditingSection] = useState<number | null>(propertyId ? null : 0);
  const update = <Key extends keyof DraftFields>(key: Key, value: DraftFields[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
  };
  useEffect(() => {
    if (!propertyId) {
      setId("");
      setDraft(emptyDraft());
      setActiveProperty(false);
      setLoading(false);
      setDirty(false);
      setError("");
      setMessage("");
      setEditingSection(0);
      return;
    }
    setLoading(true);
    setError("");
    void getOwnerProperty(propertyId)
      .then(async (item) => {
        if (item) {
          const {
            id: _,
            ownerId: __,
            createdAt: ___,
            updatedAt: ____,
            pendingChanges,
            pendingChangeStatus: _____,
            pendingChangesUpdatedAt: ______,
            ...rest
          } = item as OwnerPropertyDraft & {
            pendingChanges?: Record<string, unknown>;
            pendingChangeStatus?: string;
            pendingChangesUpdatedAt?: unknown;
          };
          // Older drafts may predate required fields, so preserve safe form defaults.
          const recovered = adminMode ? await recoverSubmittedUnits(item.id, { ...item }) : rest;
          const isLive = ["approved", "published"].includes(String(item.status));
          const isActive = !adminMode && isLive;
          setActiveProperty(isActive);
          const visibleDraft =
            isLive && pendingChanges && typeof pendingChanges === "object"
              ? { ...rest, ...pendingChanges }
              : rest;
          const units = submittedUnitsSchema.safeParse(visibleDraft.units ?? recovered.units);
          setDraft({
            ...emptyDraft(),
            ...visibleDraft,
            currentStep: normalizeEditorStep(Number(visibleDraft.currentStep ?? 0)),
            ...(units.success ? { hasMultipleUnits: true, units: units.data } : {}),
          });
          setId(item.id);
        } else setError("This property draft could not be found.");
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load draft."),
      )
      .finally(() => setLoading(false));
  }, [propertyId, adminMode]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const persist = async (submit = false): Promise<boolean> => {
    if (!user) return false;
    if (submit || adminMode) {
      const descErr = validatePropertyDescription(draft.description);
      if (descErr) {
        setError(descErr);
        toast.error(descErr);
        return false;
      }
      if (draft.latitude != null || draft.longitude != null) {
        const coordCheck = validateIndiaCoordinates(draft.latitude, draft.longitude);
        if (!coordCheck.valid) {
          setError(coordCheck.message);
          toast.error(coordCheck.message);
          return false;
        }
      }
    }
    setSaving(true);
    setError("");
    try {
      if (adminMode) {
        if (!id) throw new Error("A property is required before editing.");
        const { units, hasMultipleUnits, ...fields } = draft;
        const locked = draft.inventoryVersion === 2 || draft.migrationLock;
        await adminOperation({
          action: "property_update",
          targetId: id,
          propertyData: {
            ...fields,
            ...(!locked && hasMultipleUnits
              ? { hasMultipleUnits, units: submittedUnitsSchema.parse(units) }
              : {}),
          },
        });
        setDirty(false);
        setMessage("Complete property form saved. The listing status is unchanged.");
        return true;
      }
      const draftId = id || (await createOwnerDraft(user.uid));
      if (!id) setId(draftId);
      const next = {
        ...draft,
        currentStep: draft.currentStep,
        status: activeProperty
          ? draft.status
          : submit
            ? ("submitted" as const)
            : ("draft" as const),
        units: draft.units?.map((unit) => ({
          ...unit,
          quantity: Number(unit.quantity || 0),
          maxGuests: Number(unit.maxGuests || 0),
          bedrooms: Number(unit.bedrooms || 0),
          beds: Number(unit.beds || 0),
          bathrooms: Number(unit.bathrooms || 0),
          pricePerNight: Number(unit.pricePerNight || 0),
        })),
      };
      if (!next.units) {
        delete next.units;
      }
      if (activeProperty) {
        const { status: _, ...changes } = next;
        await saveOwnerPropertyChanges(draftId, user.uid, changes, submit);
      } else if (submit) await submitOwnerProperty(draftId, user.uid, next);
      else await saveOwnerDraft(draftId, user.uid, next);
      setDraft(next);
      setDirty(false);
      setMessage(
        activeProperty
          ? submit
            ? "Changes submitted for administrator review. Your live listing remains unchanged until approval."
            : "Changes saved as a private draft. Your live listing remains unchanged."
          : submit
            ? "Property submitted for administrator review."
            : "Draft saved. You can return and continue anytime.",
      );
      return true;
    } catch (reason) {
      setError(
        reason instanceof Error && /permission|insufficient/i.test(reason.message)
          ? "StayCo could not verify host access for this account. Sign out and sign in again, then retry."
          : reason instanceof Error
            ? reason.message
            : "Could not save property.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };
  const uploadFiles = async (
    files: FileList | File[] | null,
    mode: "cover" | "gallery" = "gallery",
  ) => {
    if (!files || !user) return;
    const rawList = Array.from(files);
    if (!rawList.length) return;
    const filesToUpload = mode === "cover" ? rawList.slice(0, 1) : rawList;
    const preservedScrollY = typeof window !== "undefined" ? window.scrollY : null;
    const draftId = id || (await createOwnerDraft(user.uid));
    if (!id) setId(draftId);
    for (const file of filesToUpload) {
      const validation = validatePropertyImage(file);
      if (validation) {
        setError(validation);
        continue;
      }
      try {
        setMessage(`Uploading ${file.name}...`);
        // Owner-submitted media stays private until an approved publication flow promotes it.
        const image = await uploadPendingPropertyImage(
          user.uid,
          draftId,
          file,
          (progress) => setMessage(`Uploading ${file.name}: ${progress}%`),
        );
        setDraft((current) => {
          if (mode === "cover") {
            const existingCoverIndex = current.images.findIndex((item) => item.isCover);
            const coverImage = { ...image, isCover: true };
            if (existingCoverIndex >= 0) {
              // Replace only the designated cover slot; keep all gallery items in exact positions
              const nextImages = current.images.map((item, idx) =>
                idx === existingCoverIndex ? coverImage : { ...item, isCover: false },
              );
              return { ...current, images: nextImages };
            }
            return {
              ...current,
              images: [
                coverImage,
                ...current.images.map((item) => ({ ...item, isCover: false })),
              ],
            };
          }
          const hasCover = current.images.some((item) => item.isCover);
          return {
            ...current,
            images: [...current.images, { ...image, isCover: !hasCover && current.images.length === 0 }],
          };
        });
        setDirty(true);
      } catch (reason) {
        setError(
          reason instanceof Error && /permission|insufficient/i.test(reason.message)
            ? "StayCo could not verify host access for this account. Sign out and sign in again, then retry the upload."
            : reason instanceof Error
              ? reason.message
              : "Image upload failed.",
        );
      }
    }
    if (preservedScrollY !== null && typeof window !== "undefined") {
      requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - preservedScrollY) > 40) {
          window.scrollTo({ top: preservedScrollY, behavior: "instant" as ScrollBehavior });
        }
      });
    }
  };
  const removeImage = async (imageId: string) => {
    const image = draft.images.find((item) => item.id === imageId);
    if (!image) return;
    try {
      await deletePropertyImage(image.path);
      const remaining = draft.images.filter((item) => item.id !== imageId);
      const hasCover = remaining.some((item) => item.isCover);
      update(
        "images",
        hasCover
          ? remaining
          : remaining.map((item, idx) => ({ ...item, isCover: idx === 0 })),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete image.");
    }
  };
  if (loading)
    return <p className="p-8 text-sm text-slate-500">Loading draft...</p>;
  const current = draft.currentStep;
  return (
    <div>
      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-600">
              All property details
            </p>
            {adminMode && (
              <p className="mt-1 text-xs text-slate-500">
                Edit any section below and click Update property once finished.
              </p>
            )}
          </div>
          {!adminMode && (
            <button
              type="button"
              onClick={() => void persist()}
              disabled={saving}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-sm font-semibold text-slate-900 underline underline-offset-4"
            >
              {saving ? "Saving..." : "Save draft"}
            </button>
          )}
        </div>
        <div className="space-y-4">
          {steps.map((label, index) => (
            <section
              key={label}
              className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(27,46,75,0.04)] sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-600">
                    Section {index + 1} of {steps.length}
                  </p>
                  <h2 className="mt-1 text-base font-semibold text-slate-900">{label}</h2>
                </div>
                {!adminMode &&
                  (index === 6 ? (
                    <button
                      type="button"
                      onClick={() => void persist()}
                      disabled={saving}
                      className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white"
                    >
                      {saving ? "Updating..." : "Update"}
                    </button>
                  ) : editingSection === index ? (
                    <button
                      type="button"
                      onClick={() => {
                        void persist();
                        setEditingSection(null);
                      }}
                      disabled={saving}
                      className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white"
                    >
                      {saving ? "Updating..." : "Update"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingSection(index)}
                      className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-[#1b2e4b] px-4 py-2 text-xs font-semibold text-slate-900"
                    >
                      Edit
                    </button>
                  ))}
              </div>
              <fieldset
                disabled={!adminMode && editingSection !== index && index !== 7}
                className="disabled:opacity-70"
              >
                {index === 2 ? (
                  <>
                    <div>
                      {renderCompactStep(
                        2,
                        draft,
                        update,
                        uploadFiles,
                        removeImage,
                        customAmenity,
                        setCustomAmenity,
                        adminMode,
                      )}
                    </div>
                    <div className="mt-5 border-t border-slate-200 pt-5">
                      {renderCompactStep(
                        6,
                        draft,
                        update,
                        uploadFiles,
                        removeImage,
                        customAmenity,
                        setCustomAmenity,
                        adminMode,
                      )}
                    </div>
                  </>
                  ) : (
                    renderCompactStep(
                      index === 6 ? 7 : index,
                      draft,
                      update,
                      uploadFiles,
                      removeImage,
                      customAmenity,
                      setCustomAmenity,
                      adminMode,
                    )
                  )}
              </fieldset>
            </section>
          ))}
        </div>
        {false && adminMode && current === 4 && draft.hasMultipleUnits ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-display text-2xl">Individual units</h2>
            <p className="my-3 text-sm">
              Submitted unit details. This does not enable or change booking inventory.
            </p>
            <fieldset
              disabled={draft.inventoryVersion === 2 || draft.migrationLock}
              className="space-y-4 disabled:opacity-60"
            >
              {(draft.units ?? []).map((unit, index) => (
                <div key={index} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
                  {(["name", "maxGuests", "bedrooms", "bathrooms", "pricePerNight"] as const).map(
                    (field) => (
                      <label key={field} className="text-sm">
                        {
                          {
                            name: "Unit name",
                            maxGuests: "Max guests",
                            bedrooms: "Bedrooms",
                            bathrooms: "Bathrooms",
                            pricePerNight: "Nightly price (INR)",
                          }[field]
                        }
                        <input
                          className="mt-1 w-full rounded-lg border p-2"
                          aria-label={`Unit ${index + 1} ${field}`}
                          type={field === "name" ? "text" : "number"}
                          value={unit[field]}
                          onChange={(event) =>
                            update(
                              "units",
                              (draft.units ?? []).map((item, position) =>
                                position === index
                                  ? {
                                      ...item,
                                      [field]:
                                        field === "name"
                                          ? event.target.value
                                          : Number(event.target.value),
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      </label>
                    ),
                  )}
                  <button
                    type="button"
                    disabled={(draft.units?.length ?? 0) <= 1}
                    onClick={() =>
                      update(
                        "units",
                        draft.units?.filter((_, position) => position !== index),
                      )
                    }
                  >
                    Remove unit
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  update("units", [
                    ...(draft.units ?? []),
                    {
                      name: "",
                      quantity: 1,
                      maxGuests: 2,
                      bedrooms: 1,
                      beds: 1,
                      bathrooms: 1,
                      pricePerNight: draft.basePrice || 1,
                    },
                  ])
                }
              >
                Add unit
              </button>
            </fieldset>
            {draft.inventoryVersion === 2 || draft.migrationLock ? (
              <p>Active inventory is read-only here. Use the unit catalogue to change it.</p>
            ) : null}
          </section>
        ) : null}
        {error ? (
          <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm">
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="mt-5 rounded-xl bg-slate-50 p-3 text-sm">
            {message}
          </p>
        ) : null}
        {false && (
          <div className="mt-7 flex flex-wrap justify-between gap-3">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => update("currentStep", current - 1)}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-900 disabled:opacity-40"
            >
              Back
            </button>
            {current < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => update("currentStep", current + 1)}
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-[#1b2e4b] px-5 py-3 text-sm font-semibold text-white"
              >
                Continue
              </button>
            ) : adminMode ? (
              <button
                type="button"
                onClick={() => void persist().then(() => navigate("/admin/properties"))}
                disabled={saving}
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-[#1b2e4b] px-5 py-3 text-sm font-semibold text-white"
              >
                Save property
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void persist(true).then((submitted) => {
                    if (!submitted) return;
                    // Reset the completed form before returning to the submissions table.
                    setDraft(emptyDraft());
                    setId("");
                    setDirty(false);
                    navigate("/host/properties");
                  })
                }
                disabled={saving || Boolean(validatePropertyDescription(draft.description))}
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-amber-500 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Submit for review
              </button>
            )}
          </div>
        )}
        {adminMode ? (
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/90 px-5 py-4">
            <span className="text-xs font-medium text-slate-600">
              {dirty ? "Unsaved edits ready to update" : "Ready to update property details"}
            </span>
            <button
              type="button"
              onClick={() => void persist()}
              disabled={saving || Boolean(validatePropertyDescription(draft.description))}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#1b2e4b] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-60 active:scale-98"
            >
              {saving ? "Updating..." : "Update property"}
            </button>
          </div>
        ) : (
          <div className="mt-7 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => void persist()}
              disabled={saving}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-[#1b2e4b] px-5 py-3 text-sm font-semibold text-slate-900"
            >
              {saving ? "Saving..." : "Save draft"}
            </button>
            <button
              type="button"
              onClick={() =>
                void persist(true).then((submitted) => {
                  if (!submitted) return;
                  setDraft(emptyDraft());
                  setId("");
                  setDirty(false);
                  navigate("/host/properties");
                })
              }
              disabled={saving || Boolean(validatePropertyDescription(draft.description))}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full bg-amber-500 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Submitting..." : "Submit for review"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({
  checked,
  label,
  detail,
  onChange,
}: {
  checked: boolean;
  label: string;
  detail: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
      <span>
        <span className="block font-semibold text-slate-900">{label}</span>
        <span className="text-xs text-slate-500">{detail}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-[#1b2e4b]"
      />
    </label>
  );
}

function renderCompactAmenities(
  draft: DraftFields,
  update: <Key extends keyof DraftFields>(key: Key, value: DraftFields[Key]) => void,
  customAmenity: string,
  setCustomAmenity: (value: string) => void,
) {
  const customAmenities = draft.amenities.filter(
    (amenity) => !amenities.includes(amenity as (typeof amenities)[number]),
  );
  const addCustomAmenity = () => {
    const value = customAmenity.trim().replace(/\s+/g, " ");
    if (!value || draft.amenities.some((amenity) => amenity.toLowerCase() === value.toLowerCase()))
      return;
    update("amenities", [...draft.amenities, value]);
    setCustomAmenity("");
  };

  return (
    <section>
      <h2 className="font-display text-2xl text-slate-900">Amenities</h2>
      <p className="mt-1 text-sm text-slate-500">
        Select built-in amenities or add your own. Existing custom amenities stay attached to this
        listing.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {amenities.map((amenity) => (
          <label
            key={amenity}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs ${draft.amenities.includes(amenity) ? "bg-[#1b2e4b] text-white" : "border-slate-300 text-slate-900"}`}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={draft.amenities.includes(amenity)}
              onChange={() =>
                update(
                  "amenities",
                  draft.amenities.includes(amenity)
                    ? draft.amenities.filter((item) => item !== amenity)
                    : [...draft.amenities, amenity],
                )
              }
            />
            {amenity}
          </label>
        ))}
        {customAmenities.map((amenity) => (
          <label
            key={amenity}
            className="cursor-pointer rounded-full border border-[#1b2e4b] bg-[#1b2e4b] px-3 py-1.5 text-xs text-white"
          >
            <input
              type="checkbox"
              className="sr-only"
              checked
              onChange={() =>
                update(
                  "amenities",
                  draft.amenities.filter((item) => item !== amenity),
                )
              }
            />
            {amenity} <span aria-hidden="true">x</span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <input
          aria-label="Custom amenity"
          value={customAmenity}
          onChange={(event) => setCustomAmenity(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addCustomAmenity();
            }
          }}
          placeholder="Add another amenity"
          maxLength={60}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
        />
        <button
          type="button"
          onClick={addCustomAmenity}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-lg border border-[#1b2e4b] px-4 py-2 text-sm font-semibold text-slate-900"
        >
          Add
        </button>
      </div>
      <div className="mt-6 border-t border-slate-200 pt-5">
        <HostAddOnsEditor
          addOns={draft.addOns ?? []}
          onChange={(next) => update("addOns", next)}
        />
      </div>
    </section>
  );
}

function toTwelveHour(value: string): [string, string, "AM" | "PM"] {
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  const hours24 = match ? Number(match[1]) : 12;
  const minutes = match && ["00", "15", "30", "45"].includes(match[2]) ? match[2] : "00";
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  return [String(hours12), minutes, period];
}

function renderCompactImages(
  draft: DraftFields,
  update: <Key extends keyof DraftFields>(key: Key, value: DraftFields[Key]) => void,
  uploadFiles: (
    files: FileList | File[] | null,
    mode?: "cover" | "gallery",
  ) => Promise<void>,
  removeImage: (imageId: string) => Promise<void>,
) {
  const coverImage = draft.images.find((item) => item.isCover) ?? draft.images[0] ?? null;
  const galleryImages = coverImage
    ? draft.images.filter((item) => item.id !== coverImage.id)
    : [];

  const moveGalleryImage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= galleryImages.length) return;
    const nextGallery = [...galleryImages];
    [nextGallery[fromIdx], nextGallery[toIdx]] = [nextGallery[toIdx], nextGallery[fromIdx]];
    update("images", coverImage ? [coverImage, ...nextGallery] : nextGallery);
  };

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl text-slate-900">Photos</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="relative block cursor-pointer rounded-xl border-2 border-dashed border-[#1b2e4b]/40 bg-slate-50/70 p-4 text-center text-sm font-semibold text-[#1b2e4b] transition hover:bg-slate-100/70">
          <input
            type="file"
            accept="image/*"
            tabIndex={-1}
            className="hidden"
            onChange={(event) => {
              void uploadFiles(event.target.files, "cover");
              event.currentTarget.value = "";
            }}
          />
          {coverImage
            ? "Replace cover photo (1600×900px, max 10 MB)"
            : "Upload cover photo (1600×900px, max 10 MB)"}
        </label>
        <label className="relative block cursor-pointer rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm font-semibold text-slate-900 transition hover:bg-slate-50">
          <input
            type="file"
            accept="image/*"
            multiple
            tabIndex={-1}
            className="hidden"
            onChange={(event) => {
              void uploadFiles(event.target.files, "gallery");
              event.currentTarget.value = "";
            }}
          />
          Add gallery photos (max 10 MB each)
        </label>
      </div>
      <NativePhotoButtons onFiles={(files) => uploadFiles(files, "gallery")} />
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {draft.images.map((image, index) => {
          const galleryIndex = galleryImages.findIndex((g) => g.id === image.id);
          return (
            <article
              key={image.id}
              className={`overflow-hidden rounded-xl border ${image.isCover ? "border-[#1b2e4b] ring-2 ring-[#1b2e4b]/15" : "border-slate-200"}`}
            >
              <div className="relative">
                <img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" />
                {image.isCover ? (
                  <span className="absolute left-2 top-2 rounded-full bg-[#1b2e4b] px-2 py-1 text-[10px] font-semibold text-white">
                    Cover photo
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      update(
                        "images",
                        draft.images.map((item, position) => ({
                          ...item,
                          isCover: position === index,
                        })),
                      )
                    }
                    className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-xs font-semibold text-slate-900"
                  >
                    {image.isCover ? "Cover photo" : "Set as cover"}
                  </button>
                  {!image.isCover && galleryIndex >= 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${image.name} left`}
                        disabled={galleryIndex === 0}
                        onClick={() => moveGalleryImage(galleryIndex, galleryIndex - 1)}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 disabled:opacity-35"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${image.name} right`}
                        disabled={galleryIndex === galleryImages.length - 1}
                        onClick={() => moveGalleryImage(galleryIndex, galleryIndex + 1)}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 disabled:opacity-35"
                      >
                        →
                      </button>
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void removeImage(image.id)}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-xs font-semibold text-red-700"
                >
                  Remove
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function renderCompactStep(
  step: number,
  draft: DraftFields,
  update: <Key extends keyof DraftFields>(key: Key, value: DraftFields[Key]) => void,
  uploadFiles: (
    files: FileList | File[] | null,
    mode?: "cover" | "gallery",
  ) => Promise<void>,
  removeImage: (imageId: string) => Promise<void>,
  customAmenity: string,
  setCustomAmenity: (value: string) => void,
  adminMode: boolean,
) {
  const input = (key: keyof DraftFields, label: string, type = "text", readOnly = false) => {
    if (type === "time") {
      const [hour, minute, period] = toTwelveHour(String(draft[key] ?? ""));
      const setTime = (nextHour: string, nextMinute: string, nextPeriod: string) => {
        let hours = Number(nextHour) % 12;
        if (nextPeriod === "PM") hours += 12;
        update(key as never, `${String(hours).padStart(2, "0")}:${nextMinute}` as never);
      };
      return (
        <FormField id={`compact-${String(key)}`} label={label}>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
            <select
              aria-label={`${label} hour`}
              value={hour}
              onChange={(event) => setTime(event.target.value, minute, period)}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={String(index + 1)}>
                  {index + 1}
                </option>
              ))}
            </select>
            <select
              aria-label={`${label} minute`}
              value={minute}
              onChange={(event) => setTime(hour, event.target.value, period)}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              {["00", "15", "30", "45"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <select
              aria-label={`${label} AM or PM`}
              value={period}
              onChange={(event) => setTime(hour, minute, event.target.value)}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none"
            >
              <option>AM</option>
              <option>PM</option>
            </select>
          </div>
        </FormField>
      );
    }
    return (
      <FormField id={`compact-${String(key)}`} label={label}>
        <input
          id={`compact-${String(key)}`}
          type={type}
          readOnly={readOnly}
          value={String(draft[key] ?? "")}
          onChange={(event) =>
            update(
              key as never,
              (type === "number" ? Number(event.target.value) : event.target.value) as never,
            )
          }
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none read-only:cursor-not-allowed read-only:opacity-70"
        />
      </FormField>
    );
  };
  if (step === 5) return renderCompactImages(draft, update, uploadFiles, removeImage);
  if (step === 0)
    return (
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-slate-900">Name and description</h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose a category and describe the stay clearly for review.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {categories.map(([icon, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => update("category", label)}
              className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${draft.category === label ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white" : "border-slate-300 bg-white text-slate-900"}`}
            >
              <span className="shrink-0 text-base" aria-hidden="true">
                {icon}
              </span>
              <span className="min-w-0 break-words leading-tight">{label}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("name", "Property name *")}
          {input("tagline", "Tagline")}
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="compact-description" className="text-xs font-semibold text-slate-700">
              Description *
            </label>
            <span
              className={`text-[11px] font-medium ${
                countTrimmedDescriptionChars(draft.description) >= MIN_PROPERTY_DESCRIPTION_LENGTH
                  ? "text-emerald-700"
                  : "text-amber-700"
              }`}
            >
              {countTrimmedDescriptionChars(draft.description)} / {MIN_PROPERTY_DESCRIPTION_LENGTH}{" "}
              min characters
            </span>
          </div>
          <textarea
            id="compact-description"
            rows={4}
            value={draft.description}
            onChange={(event) => update("description", event.target.value)}
            placeholder="Describe your property in at least 50 characters..."
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
          {draft.description.length > 0 && validatePropertyDescription(draft.description) ? (
            <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
              {validatePropertyDescription(draft.description)}
            </p>
          ) : null}
        </div>
      </section>
    );
  if (step === 1)
    return (
      <section className="space-y-3">
        <h2 className="font-display text-2xl text-slate-900">Address</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("city", "City *")}
          {input("state", "State *")}
        </div>
        {input("address", "Full address *")}
        <div className="grid gap-3 sm:grid-cols-2">
          {input("postcode", "Postcode *")}
          {input("landmark", "Nearest landmark")}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("latitude", "Latitude", "number")}
          {input("longitude", "Longitude", "number")}
        </div>
        <FormField id="compact-google-maps-link" label="Google Maps link">
          <input
            id="compact-google-maps-link"
            type="url"
            value={draft.googleMapsLink ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              update("googleMapsLink", value);
              const coordinates = parseGoogleMapsCoordinates(value);
              if (coordinates) {
                update("latitude", coordinates.latitude);
                update("longitude", coordinates.longitude);
              }
            }}
            placeholder="Paste the Google Maps share link"
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
          <p className="mt-1 text-xs text-slate-500">
            Coordinates are filled automatically when the link contains a map pin.
          </p>
        </FormField>
        <HostLocationPicker
          latitude={draft.latitude}
          longitude={draft.longitude}
          onChange={({ latitude, longitude }) => {
            update("latitude", latitude);
            update("longitude", longitude);
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="compact-public-location" label="Public location / landmark">
            <textarea
              id="compact-public-location"
              rows={2}
              maxLength={500}
              value={draft.publicLocation ?? ""}
              onChange={(event) => update("publicLocation", event.target.value)}
              placeholder="Area or nearby landmark"
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            />
          </FormField>
          <FormField id="compact-transport-details" label="Transport details">
            <textarea
              id="compact-transport-details"
              rows={2}
              maxLength={1000}
              value={draft.transportDetails ?? ""}
              onChange={(event) => update("transportDetails", event.target.value)}
              placeholder="For example: 10 km from the central bus station"
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            />
          </FormField>
        </div>
      </section>
    );
  if (step === 1)
    return (
      <section className="space-y-3">
        <h2 className="font-display text-2xl text-slate-900">Address</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("city", "City *")}
          {input("state", "State *")}
        </div>
        {input("address", "Full address *")}
        <div className="grid gap-3 sm:grid-cols-2">
          {input("postcode", "Postcode *")}
          {input("landmark", "Nearest landmark")}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("latitude", "Latitude", "number")}
          {input("longitude", "Longitude", "number")}
        </div>
      </section>
    );
  if (step === 2)
    return (
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl text-slate-900">
            Capacity, rooms and minimum nights
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            For properties with separate cottages or rooms, add each accommodation type below.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {input("guests", "Maximum guests", "number")}
          {input("bedrooms", "Bedrooms", "number")}
          {input("beds", "Beds", "number")}
          {input("bathrooms", "Bathrooms", "number")}
          {input("minimumStay", "Minimum nights", "number")}
        </div>
        {draft.hasMultipleUnits ? (
          <div className="rounded-2xl bg-[#f4f6ff] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">Individual units</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Quantity is the number of identical cottages guests can select.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  update("units", [
                    ...(draft.units ?? []),
                    {
                      name: "",
                      quantity: 1,
                      maxGuests: 1,
                      bedrooms: 1,
                      bathrooms: 1,
                      pricePerNight: String(draft.basePrice || ""),
                    },
                  ])
                }
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-[#1b2e4b] px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                Add unit
              </button>
            </div>
            <div className="mt-3 space-y-3">
              {(draft.units ?? []).map((unit, index) => (
                <div
                  key={index}
                  className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {(
                    [
                      ["name", "Unit name"],
                      ["quantity", "Quantity"],
                      ["bedrooms", "Bedrooms"],
                      ["bathrooms", "Bathrooms"],
                      ["maxGuests", "Max guests"],
                      ["pricePerNight", "Price per night"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="text-xs font-semibold text-slate-900">
                      {label}
                      <input
                        type={field === "name" || field === "pricePerNight" ? "text" : "number"}
                        min={field === "name" ? undefined : 1}
                        value={String(unit[field] ?? "")}
                        onChange={(event) =>
                          update(
                            "units",
                            (draft.units ?? []).map((item, position) =>
                              position === index
                                ? {
                                    ...item,
                                    [field]:
                                      event.target.value === ""
                                        ? field === "name" || field === "pricePerNight"
                                          ? ""
                                          : ""
                                        : field === "name" || field === "pricePerNight"
                                          ? event.target.value
                                          : Number(event.target.value),
                                  }
                                : item,
                            ),
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal outline-none"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    disabled={(draft.units?.length ?? 0) <= 1}
                    onClick={() =>
                      update(
                        "units",
                        (draft.units ?? []).filter((_, position) => position !== index),
                      )
                    }
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    );
  if (step === 3) return renderCompactAmenities(draft, update, customAmenity, setCustomAmenity);
  if (step === 3)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">Amenities</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {amenities.map((amenity) => (
            <label
              key={amenity}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs ${draft.amenities.includes(amenity) ? "bg-[#1b2e4b] text-white" : "border-slate-300 text-slate-900"}`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={draft.amenities.includes(amenity)}
                onChange={() =>
                  update(
                    "amenities",
                    draft.amenities.includes(amenity)
                      ? draft.amenities.filter((item) => item !== amenity)
                      : [...draft.amenities, amenity],
                  )
                }
              />
              {amenity}
            </label>
          ))}
        </div>
      </section>
    );
  if (step === 4)
    return (
      <section className="space-y-5">
        <div>
          <h2 className="font-display text-2xl text-slate-900">Rules and policies</h2>
          <p className="mt-1 text-sm text-slate-500">
            Set the guest rules, arrival times, and cancellation policy together.
          </p>
        </div>
        <FormField id="compact-rules" label="House rules" hint="One rule per line.">
          <textarea
            id="compact-rules"
            rows={5}
            value={draft.houseRules.join("\n")}
            onChange={(event) =>
              update("houseRules", event.target.value.split("\n").filter(Boolean))
            }
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("checkIn", "Check-in time", "time")}
          {input("checkOut", "Check-out time", "time")}
        </div>
        <FormField id="compact-cancellation" label="Cancellation policy">
          <textarea
            id="compact-cancellation"
            rows={4}
            value={draft.cancellationPolicy}
            onChange={(event) => update("cancellationPolicy", event.target.value)}
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
        </FormField>
      </section>
    );
  if (step === 5)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">Photos</h2>
        <label className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] mt-4 block cursor-pointer rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm font-semibold text-slate-900">
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(event) => void uploadFiles(event.target.files)}
          />
          Choose images (max 10 MB each)
        </label>
        <NativePhotoButtons onFiles={uploadFiles} />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {draft.images.map((image) => (
            <article
              key={image.id}
              className="overflow-hidden rounded-xl border border-slate-200"
            >
              <img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" />
              <button
                type="button"
                onClick={() => void removeImage(image.id)}
                className="p-2 text-xs font-semibold text-red-700"
              >
                Remove
              </button>
            </article>
          ))}
        </div>
      </section>
    );
  if (step === 6)
    return (
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Pricing and booking</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {input("basePrice", "Base price/night", "number")}
          {input("cleaningFee", "Cleaning fee", "number")}
          {input("taxPercent", "GST (%)", "number", !adminMode)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="compact-booking-mode" label="Booking mode">
            <select
              id="compact-booking-mode"
              value={draft.bookingMode}
              onChange={(event) =>
                update("bookingMode", event.target.value as "request" | "instant")
              }
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              <option value="request">Request to book</option>
              <option value="instant">Instant booking</option>
            </select>
          </FormField>
          {input("weekendPremium", "Weekend premium (%)", "number")}
        </div>
        <Toggle
          checked={draft.freeCancellation}
          label="Free cancellation"
          detail="Offer flexible cancellation"
          onChange={(freeCancellation) => update("freeCancellation", freeCancellation)}
        />
      </section>
    );
  if (step === 7)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">Review</h2>
        <div className="mt-4 grid gap-2 text-sm text-slate-500">
          <p>
            <strong className="text-slate-900">
              {draft.name || "Untitled property"}
            </strong>{" "}
            · {draft.category || "No category"}
          </p>
          <p>
            {draft.city || "City"}, {draft.state || "State"} · {draft.guests} guests ·{" "}
            {draft.bedrooms} bedrooms
          </p>
          <p>
            {draft.images.length} images · {draft.houseRules.length} house rules ·{" "}
            {draft.cancellationPolicy || "Cancellation policy pending"}
          </p>
        </div>
      </section>
    );
  if (step === 4)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">House rules</h2>
        <FormField id="compact-rules" label="Rules" hint="One rule per line.">
          <textarea
            id="compact-rules"
            rows={7}
            value={draft.houseRules.join("\n")}
            onChange={(event) =>
              update("houseRules", event.target.value.split("\n").filter(Boolean))
            }
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
        </FormField>
      </section>
    );
  if (step === 5)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">Stay times</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {input("checkIn", "Check-in time", "time")}
          {input("checkOut", "Check-out time", "time")}
        </div>
      </section>
    );
  if (step === 6)
    return (
      <section>
        <h2 className="font-display text-2xl text-slate-900">Cancellation</h2>
        <FormField id="compact-cancellation" label="Cancellation policy">
          <textarea
            id="compact-cancellation"
            rows={5}
            value={draft.cancellationPolicy}
            onChange={(event) => update("cancellationPolicy", event.target.value)}
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
          />
        </FormField>
      </section>
    );
  if (step === 7)
    return (
      <section className="space-y-4">
        <h2 className="font-display text-2xl text-slate-900">Photos</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="relative block cursor-pointer rounded-xl border-2 border-dashed border-[#1b2e4b]/40 bg-slate-50/70 p-4 text-center text-sm font-semibold text-[#1b2e4b]">
            <input
              type="file"
              accept="image/*"
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                void uploadFiles(event.target.files, "cover");
                event.currentTarget.value = "";
              }}
            />
            Upload cover photo (max 10 MB)
          </label>
          <label className="relative block cursor-pointer rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm font-semibold text-slate-900">
            <input
              type="file"
              accept="image/*"
              multiple
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                void uploadFiles(event.target.files, "gallery");
                event.currentTarget.value = "";
              }}
            />
            Add gallery photos (max 10 MB each)
          </label>
        </div>
        <NativePhotoButtons onFiles={(files) => uploadFiles(files, "gallery")} />
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {draft.images.map((image, index) => (
            <article
              key={image.id}
              className={`overflow-hidden rounded-xl border ${image.isCover ? "border-[#1b2e4b] ring-2 ring-[#1b2e4b]/15" : "border-slate-200"}`}
            >
              <div className="relative">
                <img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" />
                {image.isCover ? (
                  <span className="absolute left-2 top-2 rounded-full bg-[#1b2e4b] px-2 py-0.5 text-[10px] font-semibold text-white">
                    Cover photo
                  </span>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-2 p-2">
                <button
                  type="button"
                  onClick={() =>
                    update(
                      "images",
                      draft.images.map((item, position) => ({
                        ...item,
                        isCover: position === index,
                      })),
                    )
                  }
                  className="text-xs font-semibold text-slate-900"
                >
                  {image.isCover ? "Cover photo" : "Set as cover"}
                </button>
                <button
                  type="button"
                  onClick={() => void removeImage(image.id)}
                  className="text-xs font-semibold text-red-700"
                >
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  if (step === 8)
    return (
      <section className="space-y-4">
        <h2 className="font-display text-2xl text-slate-900">Pricing and booking</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("basePrice", "Base price/night", "number")}
          {input("cleaningFee", "Cleaning fee", "number")}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="compact-booking-mode" label="Booking mode">
            <select
              id="compact-booking-mode"
              value={draft.bookingMode}
              onChange={(event) =>
                update("bookingMode", event.target.value as "request" | "instant")
              }
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              <option value="request">Request to book</option>
              <option value="instant">Instant booking</option>
            </select>
          </FormField>
          {input("weekendPremium", "Weekend premium (%)", "number")}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle
            checked={draft.freeCancellation}
            label="Free cancellation"
            detail="Offer flexible cancellation"
            onChange={(freeCancellation) => update("freeCancellation", freeCancellation)}
          />
        </div>
      </section>
    );
  return (
    <section>
      <h2 className="font-display text-2xl text-slate-900">Review</h2>
      <div className="mt-4 grid gap-2 text-sm text-slate-500">
        <p>
          <strong className="text-slate-900">{draft.name || "Untitled property"}</strong>{" "}
          · {draft.category || "No category"}
        </p>
        <p>
          {draft.city || "City"}, {draft.state || "State"} · {draft.guests} guests ·{" "}
          {draft.bedrooms} bedrooms
        </p>
        <p>
          {draft.images.length} images · {draft.houseRules.length} house rules ·{" "}
          {draft.cancellationPolicy || "Cancellation policy pending"}
        </p>
      </div>
    </section>
  );
}

function renderStep(
  step: number,
  draft: DraftFields,
  update: <Key extends keyof DraftFields>(key: Key, value: DraftFields[Key]) => void,
  uploadFiles: (
    files: FileList | File[] | null,
    mode?: "cover" | "gallery",
  ) => Promise<void>,
  removeImage: (imageId: string) => Promise<void>,
) {
  const updateField = (key: keyof DraftFields, value: unknown) => {
    update(key as never, value as never);
  };
  const input = (key: keyof DraftFields, label: string, type = "text", readOnly = false) => (
    <FormField id={`owner-${String(key)}`} label={label}>
      <input
        id={`owner-${String(key)}`}
        type={type}
        readOnly={readOnly}
        value={String(draft[key] ?? "")}
        onChange={(event) => {
          const value = type === "number" ? Number(event.target.value) : event.target.value;
          updateField(key, value);
        }}
        className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
      />
    </FormField>
  );
  if (step === 0)
    return (
      <section className="space-y-6">
        <div>
          <h2 className="font-display text-3xl text-slate-900">Property type</h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose what best describes your property.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map(([icon, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => update("category", label)}
              className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-28 rounded-2xl border p-3 text-center text-sm font-semibold transition ${
                draft.category === label
                  ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white"
                  : "border-slate-300 bg-white text-slate-900 hover:border-[#1b2e4b]"
              }`}
            >
              <span className="block text-2xl" aria-hidden="true">
                {icon}
              </span>
              <span className="mt-2 block">{label}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("name", "Property name *")}
          {input("tagline", "Tagline")}
        </div>
      </section>
    );
  if (step === 1)
    return (
      <div className="space-y-4">
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="description" className="text-xs font-semibold text-slate-700">
              Description *
            </label>
            <span
              className={`text-[11px] font-medium ${
                countTrimmedDescriptionChars(draft.description) >= MIN_PROPERTY_DESCRIPTION_LENGTH
                  ? "text-emerald-700"
                  : "text-amber-700"
              }`}
            >
              {countTrimmedDescriptionChars(draft.description)} / {MIN_PROPERTY_DESCRIPTION_LENGTH}{" "}
              min characters
            </span>
          </div>
          <textarea
            id="description"
            rows={7}
            value={draft.description}
            onChange={(event) => update("description", event.target.value)}
            placeholder="Describe your property in at least 50 characters..."
            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
          />
          {draft.description.length > 0 && validatePropertyDescription(draft.description) ? (
            <p role="alert" className="mt-1 text-xs font-medium text-rose-700">
              {validatePropertyDescription(draft.description)}
            </p>
          ) : null}
        </div>
      </div>
    );
  if (step === 2)
    return (
      <section className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {input("city", "City *")} {input("state", "State *")}
        </div>
        {input("address", "Full address *")}
        <div className="grid gap-4 sm:grid-cols-2">
          {input("postcode", "Postcode *")} {input("landmark", "Nearest landmark")}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {input("latitude", "Latitude", "number")} {input("longitude", "Longitude", "number")}
        </div>
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center text-sm text-slate-500">
          <span className="mb-2 block text-3xl" aria-hidden="true">
            ⌖
          </span>
          Map pin will appear here after you save the address.
        </div>
      </section>
    );
  if (step === 3) return input("guests", "Maximum guests", "number");
  if (step === 4)
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        {input("bedrooms", "Bedrooms", "number")} {input("beds", "Beds", "number")}{" "}
        {input("bathrooms", "Bathrooms", "number")}
      </div>
    );
  if (step === 5)
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {amenities.map((amenity) => (
            <label
              key={amenity}
              className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${
                draft.amenities.includes(amenity)
                  ? "bg-[#1b2e4b] text-white"
                  : "border-slate-300 text-slate-900"
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={draft.amenities.includes(amenity)}
                onChange={() =>
                  update(
                    "amenities",
                    draft.amenities.includes(amenity)
                      ? draft.amenities.filter((item) => item !== amenity)
                      : [...draft.amenities, amenity],
                  )
                }
              />
              {amenity}
            </label>
          ))}
        </div>
        <div className="border-t border-slate-200 pt-5">
          <HostAddOnsEditor
            addOns={draft.addOns ?? []}
            onChange={(next) => update("addOns", next)}
          />
        </div>
      </div>
    );
  if (step === 6)
    return (
      <FormField id="rules" label="House rules" hint="One rule per line.">
        <textarea
          id="rules"
          rows={7}
          value={draft.houseRules.join("\n")}
          onChange={(event) => update("houseRules", event.target.value.split("\n").filter(Boolean))}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
        />
      </FormField>
    );
  if (step === 7)
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {input("checkIn", "Check-in time", "time")} {input("checkOut", "Check-out time", "time")}
      </div>
    );
  if (step === 8)
    return (
      <FormField id="cancellation" label="Cancellation policy">
        <textarea
          id="cancellation"
          rows={7}
          value={draft.cancellationPolicy}
          onChange={(event) => update("cancellationPolicy", event.target.value)}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
        />
      </FormField>
    );
  if (step === 9)
    return (
      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="relative block cursor-pointer rounded-2xl border-2 border-dashed border-[#1b2e4b]/40 bg-slate-50/70 p-5 text-center text-sm font-semibold text-[#1b2e4b]">
            <input
              type="file"
              accept="image/*"
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                void uploadFiles(event.target.files, "cover");
                event.currentTarget.value = "";
              }}
            />
            Upload cover photo (max 10 MB)
          </label>
          <label className="relative block cursor-pointer rounded-2xl border border-dashed border-slate-300 p-5 text-center text-sm font-semibold text-slate-900">
            <input
              type="file"
              accept="image/*"
              multiple
              tabIndex={-1}
              className="hidden"
              onChange={(event) => {
                void uploadFiles(event.target.files, "gallery");
                event.currentTarget.value = "";
              }}
            />
            Add gallery photos (max 10 MB each)
          </label>
        </div>
        <NativePhotoButtons onFiles={(files) => uploadFiles(files, "gallery")} />
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {draft.images.map((image, index) => (
            <article
              key={image.id}
              className="overflow-hidden rounded-2xl border border-slate-200"
            >
              <img src={image.url} alt={image.name} className="aspect-[4/3] w-full object-cover" />
              <div className="flex flex-wrap gap-2 p-3">
                <button
                  type="button"
                  onClick={() =>
                    update(
                      "images",
                      draft.images.map((item, position) => ({
                        ...item,
                        isCover: position === index,
                      })),
                    )
                  }
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-xs font-semibold text-slate-900"
                >
                  {image.isCover ? "Cover image" : "Set cover"}
                </button>
                <button
                  type="button"
                  onClick={() => void removeImage(image.id)}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-xs font-semibold text-slate-900"
                >
                  Remove
                </button>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => {
                    const next = [...draft.images];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    update("images", next);
                  }}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-xs font-semibold text-slate-900 disabled:opacity-40"
                >
                  Move up
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  if (step === 10)
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {input("basePrice", "Base price/night", "number")}
        {input("cleaningFee", "Cleaning fee", "number")}
      </div>
    );
  if (step === 11) return input("minimumStay", "Minimum nights", "number");
  if (step === 12)
    return (
      <FormField id="mode" label="Booking mode">
        <select
          id="mode"
          value={draft.bookingMode}
          onChange={(event) => update("bookingMode", event.target.value as "request" | "instant")}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
        >
          <option value="request">Request to book</option>
          <option value="instant">Instant booking (subject to approval)</option>
        </select>
      </FormField>
    );
  return (
    <div className="space-y-3 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">
      <p>
        <strong className="text-slate-900">{draft.name || "Untitled property"}</strong> ·{" "}
        {draft.category || "No category"}
      </p>
      <p>
        {draft.city || "City"}, {draft.state || "State"} · {draft.guests} guests · {draft.bedrooms}{" "}
        bedrooms
      </p>
      <p>
        {draft.images.length} images · {draft.minimumStay}-night minimum · {draft.bookingMode}{" "}
        booking
      </p>
      <p>
        Submission sends this property to review. Only an administrator can approve and publish it.
      </p>
    </div>
  );
}
