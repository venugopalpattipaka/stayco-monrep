import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseAuth, firebaseFunctions } from "@/lib/firebase";
import { uploadPublicPropertyImage } from "@/services/imageUploadService";
import { unitDetailsSchema, type UnitDetails } from "../../functions/src/domain/unitDetails";
import { Modal } from "./Modal";

const amenityOptions = {
  amenities: [
    "Air conditioning",
    "Private bathroom",
    "Flat-screen TV",
    "Terrace",
    "Free WiFi",
    "Fan",
    "Tea/Coffee maker",
    "Electric kettle",
    "Dining area",
    "Clothes rack",
    "Refrigerator",
    "Sofa",
    "Chairs",
  ],
  bathroomAmenities: [
    "Free toiletries",
    "Shower",
    "Toilet",
    "Towels",
    "Slippers",
    "Towels/sheets (extra fee)",
    "Toilet paper",
    "Hot Water",
  ],
};

export default function UnitDetailsEditor({
  propertyId,
  unitId,
  initial,
  version,
  onClose,
}: {
  propertyId: string;
  unitId: string;
  initial: UnitDetails;
  version: number;
  onClose: () => void;
}) {
  const [details, setDetails] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = <K extends keyof UnitDetails>(key: K, value: UnitDetails[K]) =>
    setDetails((old) => ({ ...old, [key]: value }));
  async function upload(files: FileList | null) {
    if (!files?.length || !firebaseAuth?.currentUser) return;
    if (
      files.length + details.images.length > 20 ||
      Array.from(files).some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size >= 10 * 1024 * 1024,
      )
    ) {
      setError("Choose up to 20 JPG, PNG or WebP images, each smaller than 10 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      for (const file of Array.from(files)) {
        const path = `property-images/${firebaseAuth.currentUser.uid}/${propertyId}/unit-${unitId}-${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        const image = await uploadPublicPropertyImage(path, file, () => undefined);
        const url = image.url;
        setDetails((old) => ({ ...old, images: [...old.images, url] }));
      }
    } catch (reason) {
      const detail = reason instanceof Error && reason.message ? ` (${reason.message})` : "";
      setError(`Some images could not be uploaded. Review the gallery before retrying.${detail}`);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const parsed = unitDetailsSchema.safeParse({
      ...details,
      amenities: [...new Set(details.amenities.map((value) => value.trim()).filter(Boolean))],
      bathroomAmenities: [
        ...new Set(details.bathroomAmenities.map((value) => value.trim()).filter(Boolean)),
      ],
    });
    if (!parsed.success) {
      setError("Check the name, room details and image limits.");
      return;
    }
    if (!firebaseFunctions) {
      setError("Firebase is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await httpsCallable(
        firebaseFunctions,
        "unitDetails",
      )({ action: "update", propertyId, unitId, version, details: parsed.data });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save unit details.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Edit unit details"
      wide
      compact
      closeOnBackdrop={false}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="space-y-3"
      >
        <fieldset disabled={busy} className="space-y-3 disabled:opacity-60">
          <p className="text-sm">
            Update guest-facing details and quantity. Pricing and booking status are managed
            separately to protect existing reservations.
          </p>
          <label className="block">
            Unit name
            <input
              required
              maxLength={120}
              value={details.name}
              onChange={(event) => change("name", event.target.value)}
              className="mt-1 w-full rounded-lg border p-2"
            />
          </label>
          <label className="block">
            Description
            <textarea
              maxLength={5000}
              rows={3}
              value={details.description}
              onChange={(event) => change("description", event.target.value)}
              className="mt-1 w-full rounded-lg border px-2 py-1.5"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-4">
            {(["quantity", "bedrooms", "bathrooms"] as const).map((key) => (
              <label key={key} className="capitalize">
                {key}
                <input
                  type="number"
                  min={key === "quantity" ? 1 : 0}
                  max={key === "quantity" ? 1000 : 100}
                  required
                  value={details[key]}
                  onChange={(event) => change(key, Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border p-2"
                />
              </label>
            ))}
            <label>
              Room size (m²)
              <input
                type="number"
                min={0.1}
                max={100000}
                step="any"
                value={details.roomSize ?? ""}
                onChange={(event) =>
                  change("roomSize", event.target.value ? Number(event.target.value) : null)
                }
                className="mt-1 w-full rounded-lg border p-2"
              />
            </label>
          </div>
          <label className="block">
            Beds
            <input
              maxLength={500}
              placeholder="For example: 1 king bed and 1 sofa bed"
              value={details.bedDescription}
              onChange={(event) => change("bedDescription", event.target.value)}
              className="mt-1 w-full rounded-lg border px-2 py-1.5"
            />
          </label>
          {(["bathroomAmenities", "amenities"] as const).map((key) => (
            <fieldset
              key={key}
              className="rounded-xl border border-[var(--color-border)] px-3 py-2"
            >
              <legend className="px-2 font-semibold">
                {key === "amenities" ? "Facilities" : "In your bathroom"}
              </legend>
              <div className="grid gap-x-3 gap-y-1.5 sm:grid-cols-2">
                {amenityOptions[key].map((item) => (
                  <label key={item} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={details[key].includes(item)}
                      onChange={(event) =>
                        change(
                          key,
                          event.target.checked
                            ? [...details[key], item]
                            : details[key].filter((value) => value !== item),
                        )
                      }
                      className="h-4 w-4 accent-[var(--color-navy)]"
                    />
                    {item}
                  </label>
                ))}
              </div>
              <label className="mt-2 block text-sm">
                Additional {key === "amenities" ? "facilities" : "bathroom amenities"} (one per
                line)
                <textarea
                  rows={2}
                  value={details[key]
                    .filter((item) => !amenityOptions[key].includes(item))
                    .join("\n")}
                  onChange={(event) =>
                    change(key, [
                      ...details[key].filter((item) => amenityOptions[key].includes(item)),
                      ...event.target.value.split("\n"),
                    ])
                  }
                  className="mt-1 w-full rounded-lg border px-2 py-1.5"
                />
              </label>
            </fieldset>
          ))}
          <label className="block">
            Smoking
            <select
              value={details.smoking}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "allowed" || value === "not_allowed" || value === "not_specified")
                  change("smoking", value);
              }}
              className="ml-3 rounded-lg border p-2"
            >
              <option value="not_specified">Not specified</option>
              <option value="allowed">Allowed</option>
              <option value="not_allowed">Not allowed</option>
            </select>
          </label>
          <div>
            <span className="mb-1 block">Unit photos</span>
            <label className="inline-flex cursor-pointer items-center rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-within:ring-2 focus-within:ring-[var(--color-navy)] focus-within:ring-offset-2">
              Upload unit photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => {
                  void upload(event.target.files);
                  event.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          </div>
          <p className="text-xs">
            First image is the cover. Removing an image removes it from this gallery, not from
            Storage.
          </p>
          <div className="flex flex-wrap gap-2">
            {details.images.map((url, index) => (
              <div key={`${url}:${index}`}>
                <img
                  src={url}
                  alt={`Unit photo ${index + 1}`}
                  className="h-20 w-24 rounded object-cover"
                />
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() =>
                    change("images", [url, ...details.images.filter((_, i) => i !== index)])
                  }
                  className="mr-2 text-xs underline disabled:cursor-default disabled:no-underline disabled:opacity-70"
                >
                  {index === 0 ? "Cover photo" : "Set cover"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    change(
                      "images",
                      details.images.filter((_, i) => i !== index),
                    )
                  }
                  className="text-xs underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <button
            className="rounded-full bg-[var(--color-navy)] px-4 py-1.5 text-sm text-white"
            type="submit"
          >
            {busy ? "Saving..." : "Save unit details"}
          </button>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
