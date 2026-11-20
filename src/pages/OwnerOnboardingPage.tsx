import { FormField } from "@/components/FormField";
import HostLocationFields from "@/components/HostLocationFields";
import { useAuth } from "@/features/auth/AuthProvider";
import { uploadOwnerApplicationImage, validatePropertyImage } from "@/services/imageUploadService";
import {
  applyForOwner,
  listOwnerApplications,
  removeOwnerApplication,
  updateOwnerApplication,
  saveOwnerApplicationDraft,
} from "@/services/ownerService";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { OwnerPropertyImage } from "@/types/firestore";
import { SimplifiedHostOnboarding } from "@/components/onboarding/SimplifiedHostOnboarding";

const HostLocationPicker = lazy(() => import("@/components/HostLocationPicker"));

const propertyTypes = [
  ["Farmstay", "Farmstay", "\u{1F33E}"],
  ["Resort", "Resort", "\u{1F3E8}"],
  ["Pool villa", "Pool Villa", "\u{1F3CA}"],
  ["Camping", "Camping", "\u26FA"],
  ["Glamping", "Glamping", "\u2728"],
  ["Heritage stay", "Heritage", "\u{1F3DB}"],
  ["Weekend home", "Weekend Home", "\u{1F3E1}"],
  ["Service apartment", "Service Apt", "\u{1F3E2}"],
] as const;

const amenities = [
  "Pool",
  "WiFi",
  "Parking",
  "Kitchen",
  "AC",
  "Bonfire",
  "Trekking",
  "Cycling",
  "Restaurant",
  "Bar",
  "Spa",
  "Garden",
];

type PropertyApplication = {
  category: string;
  name: string;
  tagline: string;
  city: string;
  state: string;
  address: string;
  postcode: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  bedrooms: number;
  bathrooms: number;
  guests: number;
  amenities: string[];
  houseRules: string[];
  cancellationPolicy: "" | "flexible" | "moderate" | "strict";
  basePrice: string;
  weekendPremium: number;
  minimumStay: number;
  instantBook: boolean;
  freeCancellation: boolean;
  selectedPhotoCount: number;
  images: OwnerPropertyImage[];
  hasMultipleUnits: boolean;
  units: Array<{
    name: string;
    quantity: number | "";
    maxGuests: number | "";
    pricePerNight: string;
    bedrooms?: number | "";
    bathrooms?: number | "";
  }>;
};

const initialProperty: PropertyApplication = {
  category: "Farmstay",
  name: "",
  tagline: "",
  city: "",
  state: "",
  address: "",
  postcode: "",
  landmark: "",
  latitude: null,
  longitude: null,
  description: "",
  bedrooms: 2,
  bathrooms: 1,
  guests: 4,
  amenities: [],
  houseRules: [],
  cancellationPolicy: "",
  basePrice: "",
  weekendPremium: 20,
  minimumStay: 1,
  instantBook: false,
  freeCancellation: false,
  selectedPhotoCount: 0,
  images: [],
  hasMultipleUnits: false,
  units: [],
};

function CounterRow({
  label,
  value,
  minimum = 0,
  onChange,
}: {
  label: string;
  value: number;
  minimum?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-slate-200 py-4 last:border-0">
      <span className="font-medium text-slate-900">{label}</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={value <= minimum}
          title={value <= minimum ? `Minimum ${minimum} reached` : undefined}
          onClick={() => onChange(value - 1)}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-slate-300 text-lg font-semibold text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 active:scale-95"
        >
          -
        </button>
        <span className="w-4 text-center font-semibold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => onChange(value + 1)}
          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full border border-slate-300 text-lg font-semibold text-slate-900 active:scale-95"
        >
          +
        </button>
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
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 py-4 last:border-0">
      <div>
        <p className="font-medium text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{detail}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] relative h-7 w-12 rounded-full transition ${checked ? "bg-[#1b2e4b]" : "bg-slate-200"}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "left-6" : "left-1"}`}
        />
      </button>
    </div>
  );
}

export function OwnerOnboardingPage() {
  const { user, roles, isConfigured } = useAuth();
  const [property, setProperty] = useState(initialProperty);
  const [status, setStatus] = useState("");
  const [customAmenity, setCustomAmenity] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [applications, setApplications] = useState<
    Array<{ id: string; status: string; propertyProfile?: Record<string, unknown> }>
  >([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const editingId = searchParams.get("application");

  useEffect(() => {
    if (!user) return;
    void listOwnerApplications(user.uid)
      .then((items) => {
        setApplications(items);
        const editingApplication = items.find((item) => item.id === editingId);
        if (editingApplication && ["draft", "pending"].includes(editingApplication.status)) {
          setProperty({
            ...initialProperty,
            ...(editingApplication.propertyProfile as Partial<PropertyApplication>),
          });
        }
      })
      .catch(() => undefined);
  }, [editingId, user]);

  const update = (changes: Partial<PropertyApplication>) =>
    setProperty((current) => ({ ...current, ...changes }));
  const updateUnit = (index: number, changes: Partial<PropertyApplication["units"][number]>) =>
    update({
      units: property.units.map((unit, unitIndex) =>
        unitIndex === index ? { ...unit, ...changes } : unit,
      ),
    });
  const addUnit = () =>
    update({
      units: [
        ...property.units,
        {
          name: "",
          quantity: 1,
          bedrooms: 1,
          bathrooms: 1,
          maxGuests: Math.max(1, property.guests),
          pricePerNight: property.basePrice,
        },
      ],
    });
  const applicationProfile = property.hasMultipleUnits
    ? {
        ...property,
        units: property.units.map((unit) => ({
          ...unit,
          bedrooms: unit.bedrooms ?? 1,
          bathrooms: unit.bathrooms ?? 1,
        })),
        bedrooms: property.units.reduce(
          (total, unit) => total + Number(unit.bedrooms || 0) * Number(unit.quantity || 0),
          0,
        ),
        bathrooms: property.units.reduce(
          (total, unit) => total + Number(unit.bathrooms || 0) * Number(unit.quantity || 0),
          0,
        ),
        guests: property.units.reduce(
          (total, unit) => total + Number(unit.maxGuests || 0) * Number(unit.quantity || 0),
          0,
        ),
        basePrice: property.units.length
          ? String(Math.min(...property.units.map((unit) => Number(unit.pricePerNight) || 0)))
          : "",
      }
    : { ...property, units: [] };
  const toggleAmenity = (amenity: string) => {
    update({
      amenities: property.amenities.includes(amenity)
        ? property.amenities.filter((item) => item !== amenity)
        : [...property.amenities, amenity],
    });
  };
  const addCustomAmenity = () => {
    const value = customAmenity.trim().replace(/\s+/g, " ");
    if (!value || property.amenities.some((item) => item.toLowerCase() === value.toLowerCase()))
      return;
    update({ amenities: [...property.amenities, value] });
    setCustomAmenity("");
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || !user || isUploading) return;
    const selected = Array.from(files).slice(0, Math.max(0, 4 - property.images.length));
    if (!selected.length) {
      setError("You can upload up to four photos.");
      return;
    }
    setIsUploading(true);
    setError("");
    try {
      const applicationId =
        editingId ?? (await saveOwnerApplicationDraft(user.uid, applicationProfile));
      if (!editingId) setSearchParams({ application: applicationId }, { replace: true });
      const uploaded: OwnerPropertyImage[] = [];
      const failed: string[] = [];
      for (const file of selected) {
        const validation = validatePropertyImage(file);
        if (validation) {
          failed.push(`${file.name}: ${validation}`);
          continue;
        }
        try {
          setStatus(`Uploading ${file.name}...`);
          uploaded.push(
            await uploadOwnerApplicationImage(user.uid, applicationId, file, (progress) =>
              setStatus(`Uploading ${file.name}: ${progress}%`),
            ),
          );
        } catch (reason) {
          failed.push(
            `${file.name}: ${reason instanceof Error ? reason.message : "upload failed"}`,
          );
        }
      }
      if (!uploaded.length && failed.length) throw new Error(failed.join(" "));
      const images = [...property.images, ...uploaded].map((image, index) => ({
        ...image,
        isCover: index === 0,
      }));
      update({ images, selectedPhotoCount: images.length });
      await saveOwnerApplicationDraft(
        user.uid,
        { ...applicationProfile, images, selectedPhotoCount: images.length },
        applicationId,
      );
      setApplications(await listOwnerApplications(user.uid));
      setStatus(
        `${images.length} photo${images.length === 1 ? "" : "s"} saved.${failed.length ? ` ${failed.join(" ")}` : ""}`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload photos.");
    } finally {
      setIsUploading(false);
    }
  };

  if (roles.includes("owner") && !searchParams.get("new")) {
    return (
      <section className="px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-[28px] bg-slate-50 p-5">
          <h1 className="font-display text-4xl text-slate-900">Host access is active</h1>
          <p className="mt-3 text-sm text-slate-500">
            Manage your listings, availability, and hosting details from your workspace.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] inline-flex rounded-full bg-[#1b2e4b] px-5 py-3 text-sm font-semibold !text-white"
              href="/host/dashboard"
            >
              Open dashboard
            </a>
            <button
              type="button"
              onClick={() => setSearchParams({ new: "1" })}
              className="inline-flex rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Add another property
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Modern 3-Step Simplified Host Onboarding Experience
  if (!editingId && searchParams.get("mode") !== "legacy") {
    return <SimplifiedHostOnboarding />;
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("");
    if (!user || !isConfigured) {
      setError("Sign in with Firebase configured to submit your property.");
      return;
    }
    if (!property.description.trim()) {
      setError("Add a short description so the review team can understand your property.");
      return;
    }
    if (
      property.hasMultipleUnits &&
      (!property.units.length ||
        property.units.some(
          (unit) =>
            !unit.name.trim() ||
            !Number.isInteger(Number(unit.quantity)) ||
            Number(unit.quantity) < 1 ||
            !Number.isInteger(Number(unit.maxGuests)) ||
            Number(unit.maxGuests) < 1 ||
            !Number.isInteger(Number(unit.bedrooms ?? 1)) ||
            Number(unit.bedrooms ?? 1) < 1 ||
            !Number.isInteger(Number(unit.bathrooms ?? 1)) ||
            Number(unit.bathrooms ?? 1) < 1 ||
            !Number.isFinite(Number(unit.pricePerNight)) ||
            Number(unit.pricePerNight) <= 0,
        ))
    ) {
      setError("Add a name, valid capacity and a nightly price for every unit.");
      return;
    }
    setIsSubmitting(true);
    try {
      const message = `Application for ${property.name}: ${property.description}`;
      if (editingId) {
        await updateOwnerApplication(editingId, message, applicationProfile);
        setStatus(
          "Your property has been updated. It remains private until a platform administrator approves it.",
        );
      } else {
        const id = await applyForOwner(user.uid, message, applicationProfile);
        setSearchParams({ application: id }, { replace: true });
        setStatus(
          "Your property has been submitted for review. It remains private until a platform administrator approves it.",
        );
      }
      setError("");
      const updatedApplications = await listOwnerApplications(user.uid);
      setApplications(updatedApplications);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit your property.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveDraft = async () => {
    if (!user || !isConfigured) {
      setError("Sign in to save your draft to your account.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    setStatus("");
    try {
      const id = await saveOwnerApplicationDraft(
        user.uid,
        applicationProfile,
        editingId ?? undefined,
      );
      setSearchParams({ application: id }, { replace: true });
      setApplications(await listOwnerApplications(user.uid));
      setStatus("Draft saved. You can return later to update it and submit it for review.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your draft.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="bg-[#f4f6ff] px-4 py-6 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#9a5b16]">
            Host with StayCo
          </p>
          <h1 className="mt-3 font-display text-4xl text-slate-900 sm:text-5xl">
            {editingId ? "Edit your property" : "Tell us about your place"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Submit one complete property application. Your listing stays private while our platform
            team verifies and approves it.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-6">
          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">Property type</h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose what best describes your property.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {propertyTypes.map(([value, label, icon]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => update({ category: value })}
                  className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-28 rounded-2xl border p-3 text-center transition ${property.category === value ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white" : "border-slate-200 bg-white text-slate-900 hover:border-[#1b2e4b]"}`}
                >
                  <span className="block text-2xl" aria-hidden="true">
                    {icon}
                  </span>
                  <span className="mt-2 block text-xs font-medium">{label}</span>
                </button>
              ))}
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <FormField id="property-name" label="Property name *">
                <input
                  id="property-name"
                  required
                  value={property.name}
                  placeholder="e.g. Green Valley Farmstay"
                  onChange={(event) => update({ name: event.target.value })}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
              <FormField id="property-tagline" label="Tagline">
                <input
                  id="property-tagline"
                  value={property.tagline}
                  placeholder="e.g. Your escape amidst the hills"
                  onChange={(event) => update({ tagline: event.target.value })}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
            </div>
          </section>

          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">Where is it located?</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <HostLocationFields city={property.city} state={property.state} onChange={update} />
            </div>
            <div className="mt-4">
              <FormField id="property-address" label="Full address *">
                <textarea
                  id="property-address"
                  required
                  rows={3}
                  value={property.address}
                  placeholder="House/Survey No., Village, Taluk..."
                  onChange={(event) => update({ address: event.target.value })}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField id="property-postcode" label="Postcode *">
                <input
                  id="property-postcode"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{4,10}"
                  value={property.postcode}
                  placeholder="e.g. 506134"
                  onChange={(event) =>
                    update({ postcode: event.target.value.replace(/[^0-9]/g, "").slice(0, 10) })
                  }
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
            </div>
            <div className="mt-4">
              <FormField id="property-landmark" label="Nearest landmark">
                <input
                  id="property-landmark"
                  value={property.landmark}
                  placeholder="e.g. 2 km from Madikeri Fort"
                  onChange={(event) => update({ landmark: event.target.value })}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
            </div>
            <Suspense
              fallback={
                <p role="status" className="mt-5">
                  Loading location picker...
                </p>
              }
            >
              <HostLocationPicker
                latitude={property.latitude}
                longitude={property.longitude}
                onChange={update}
              />
            </Suspense>
          </section>

          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">
              House rules and cancellation
            </h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <FormField id="house-rules" label="House rules" hint="One rule per line.">
                <textarea
                  id="house-rules"
                  rows={6}
                  value={property.houseRules.join("\n")}
                  placeholder="No smoking\nNo parties\nQuiet hours after 10 PM"
                  onChange={(event) =>
                    update({
                      houseRules: event.target.value
                        .split("\n")
                        .map((rule) => rule.trim())
                        .filter(Boolean),
                    })
                  }
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                />
              </FormField>
              <FormField id="cancellation-policy" label="Cancellation policy">
                <select
                  id="cancellation-policy"
                  value={property.cancellationPolicy}
                  onChange={(event) =>
                    update({
                      cancellationPolicy: event.target
                        .value as PropertyApplication["cancellationPolicy"],
                    })
                  }
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                >
                  <option value="">Choose a policy</option>
                  <option value="flexible">
                    Flexible - full refund up to 48 hours before check-in
                  </option>
                  <option value="moderate">
                    Moderate - full refund up to 7 days before check-in
                  </option>
                  <option value="strict">Strict - full refund up to 14 days before check-in</option>
                </select>
              </FormField>
            </div>
          </section>

          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">
              Tell guests about your place
            </h2>
            <div className="mt-5">
              <FormField id="property-description" label="Description *">
                <textarea
                  id="property-description"
                  required
                  rows={5}
                  value={property.description}
                  placeholder="Describe the property, surroundings, and unique experiences..."
                  onChange={(event) => update({ description: event.target.value })}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                />
              </FormField>
            </div>

            <div className="mt-6">
              <h3 className="font-semibold text-slate-900">Amenities</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {amenities.map((amenity) => (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border px-4 py-2 text-sm transition ${property.amenities.includes(amenity) ? "border-[#1b2e4b] bg-[#1b2e4b] !text-white" : "border-slate-300 bg-white text-slate-900"}`}
                  >
                    {amenity}
                  </button>
                ))}
                {property.amenities
                  .filter((amenity) => !amenities.includes(amenity))
                  .map((amenity) => (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-[#1b2e4b] bg-[#1b2e4b] px-4 py-2 text-sm !text-white"
                    >
                      {amenity} <span aria-hidden="true">×</span>
                    </button>
                  ))}
              </div>
              <div className="mt-3 flex gap-2">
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
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomAmenity}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-xl border border-[#1b2e4b] px-4 py-2 text-sm font-semibold text-slate-900"
                >
                  Add
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Custom amenities are saved with your listing and become searchable after approval.
              </p>
            </div>
          </section>

          <section
            aria-label="Units, capacity and pricing"
            className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5"
          >
            <h2 className="text-xl font-semibold text-slate-900">
              Units, capacity and pricing
            </h2>
            <h3 className="mt-5 font-semibold text-slate-900">
              Does this property have multiple bookable units?
            </h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              For example, cottages, rooms, villas, or cabins that guests can reserve separately.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={property.hasMultipleUnits === value}
                  onClick={() =>
                    update({
                      hasMultipleUnits: value,
                      units:
                        value && property.units.length === 0
                          ? [
                              {
                                name: "",
                                quantity: 1,
                                bedrooms: 1,
                                bathrooms: 1,
                                maxGuests: Math.max(1, property.guests),
                                pricePerNight: property.basePrice,
                              },
                            ]
                          : property.units,
                    })
                  }
                  className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-2xl border p-4 text-left transition ${property.hasMultipleUnits === value ? "border-[#1b2e4b] bg-[#1b2e4b] text-white" : "border-slate-200 bg-white text-slate-900 hover:border-[#1b2e4b]"}`}
                >
                  <span className="block font-semibold">
                    {value ? "Yes, add separate units" : "No, one property booking"}
                  </span>
                  <span
                    className={`mt-1 block text-sm ${property.hasMultipleUnits === value ? "text-white/75" : "text-slate-500"}`}
                  >
                    {value
                      ? "Set up named individual units for review."
                      : "Continue with the existing property-level onboarding."}
                  </span>
                </button>
              ))}
            </div>
            {property.hasMultipleUnits ? (
              <div className="mt-6 rounded-2xl bg-[#f4f6ff] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">Individual units</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Enter capacity and nightly price for each separately bookable space.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addUnit}
                    className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-[#1b2e4b] px-4 py-2 text-sm font-semibold text-slate-900"
                  >
                    Add unit
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Add one row for each accommodation type. Quantity is the number of identical
                  cottages guests can select.
                </p>
                <div className="mt-4 space-y-3">
                  {property.units.map((unit, index) => (
                    <div
                      key={index}
                      className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 sm:items-end"
                    >
                      <FormField id={`unit-name-${index}`} label={`Unit ${index + 1} name *`}>
                        <input
                          id={`unit-name-${index}`}
                          required
                          value={unit.name}
                          placeholder="e.g. 2 BHK Cottage"
                          onChange={(event) => updateUnit(index, { name: event.target.value })}
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <FormField id={`unit-quantity-${index}`} label="Quantity">
                        <input
                          id={`unit-quantity-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.quantity}
                          onChange={(event) =>
                            updateUnit(index, {
                              quantity: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <FormField id={`unit-bedrooms-${index}`} label="Bedrooms">
                        <input
                          id={`unit-bedrooms-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.bedrooms ?? ""}
                          onChange={(event) =>
                            updateUnit(index, {
                              bedrooms: event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <FormField id={`unit-bathrooms-${index}`} label="Bathrooms">
                        <input
                          id={`unit-bathrooms-${index}`}
                          required
                          min="1"
                          step="1"
                          type="number"
                          value={unit.bathrooms ?? ""}
                          onChange={(event) =>
                            updateUnit(index, {
                              bathrooms:
                                event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <FormField id={`unit-guests-${index}`} label="Max guests">
                        <input
                          id={`unit-guests-${index}`}
                          required
                          min="1"
                          type="number"
                          value={unit.maxGuests}
                          onChange={(event) =>
                            updateUnit(index, {
                              maxGuests:
                                event.target.value === "" ? "" : Number(event.target.value),
                            })
                          }
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <FormField id={`unit-price-${index}`} label="Price per night">
                        <input
                          id={`unit-price-${index}`}
                          required
                          min="1"
                          type="number"
                          value={unit.pricePerNight}
                          placeholder={property.basePrice || "3500"}
                          onChange={(event) =>
                            updateUnit(index, { pricePerNight: event.target.value })
                          }
                          className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none"
                        />
                      </FormField>
                      <button
                        type="button"
                        disabled={property.units.length === 1}
                        title={property.units.length === 1 ? "At least one unit is required" : undefined}
                        onClick={() =>
                          update({
                            units: property.units.filter((_, unitIndex) => unitIndex !== index),
                          })
                        }
                        className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-[40px] rounded-xl sm:rounded-full border border-slate-300 px-3 py-2 text-xs sm:text-sm font-semibold text-rose-700 disabled:cursor-not-allowed disabled:opacity-40 active:scale-95"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {!property.hasMultipleUnits ? (
              <>
                <div className="mt-6 rounded-2xl bg-[#f4f6ff] p-4 sm:p-5">
                  <h3 className="font-semibold text-slate-900">Capacity</h3>
                  <CounterRow
                    label="Bedrooms"
                    value={property.bedrooms}
                    minimum={1}
                    onChange={(bedrooms) => update({ bedrooms })}
                  />
                  <CounterRow
                    label="Bathrooms"
                    value={property.bathrooms}
                    minimum={1}
                    onChange={(bathrooms) => update({ bathrooms })}
                  />
                  <CounterRow
                    label="Max guests"
                    value={property.guests}
                    minimum={1}
                    onChange={(guests) => update({ guests })}
                  />
                </div>
                <div className="mt-5">
                  <FormField id="base-price" label="Base price per night (INR) *">
                    <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <span className="grid w-14 place-items-center border-r border-slate-200 font-semibold text-slate-900">
                        INR
                      </span>
                      <input
                        id="base-price"
                        required
                        min="1"
                        type="number"
                        inputMode="numeric"
                        value={property.basePrice}
                        placeholder="3500"
                        onChange={(event) => update({ basePrice: event.target.value })}
                        className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-slate-700 outline-none placeholder:text-slate-500"
                      />
                      <span className="grid w-16 place-items-center text-xs text-slate-500">
                        /night
                      </span>
                    </div>
                  </FormField>
                </div>
              </>
            ) : null}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <h3 className="font-semibold text-slate-900">
                Booking settings{property.hasMultipleUnits ? " for all units" : ""}
              </h3>
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="weekend-premium"
                    className="text-sm font-medium text-slate-900"
                  >
                    Weekend premium
                  </label>
                  <span className="font-semibold text-slate-900">
                    {property.weekendPremium}%
                  </span>
                </div>
                <input
                  id="weekend-premium"
                  type="range"
                  min="0"
                  max="100"
                  value={property.weekendPremium}
                  onChange={(event) => update({ weekendPremium: Number(event.target.value) })}
                  className="mt-3 w-full accent-[#1b2e4b]"
                />
                <div className="flex justify-between text-xs text-slate-500">
                  <span>0%</span>
                  <span>100%</span>
                </div>
              </div>
              <div className="mt-6 rounded-2xl bg-[#f4f6ff] px-4 sm:px-5">
                <CounterRow
                  label="Minimum nights"
                  value={property.minimumStay}
                  minimum={1}
                  onChange={(minimumStay) => update({ minimumStay })}
                />
                <Toggle
                  label="Instant Book"
                  detail="Guests book without approval"
                  checked={property.instantBook}
                  onChange={(instantBook) => update({ instantBook })}
                />
                <Toggle
                  label="Free cancellation"
                  detail="Up to 48 hours before check-in"
                  checked={property.freeCancellation}
                  onChange={(freeCancellation) => update({ freeCancellation })}
                />
              </div>
            </div>
          </section>

          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Add photos</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Choose up to four photos for the review team. Each photo must be smaller than 5
                  MB.
                </p>
              </div>
              <span className="text-xs text-slate-500">
                {property.selectedPhotoCount}/4 selected
              </span>
            </div>
            <input
              ref={fileInput}
              className="sr-only"
              type="file"
              accept="image/*"
              multiple
              onChange={(event) => {
                void uploadPhotos(event.target.files);
                event.currentTarget.value = "";
              }}
            />
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => {
                const image = property.images[index];
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={isUploading || property.images.length >= 4}
                    title={property.images.length >= 4 ? "Maximum 4 photos reached" : undefined}
                    onClick={() => fileInput.current?.click()}
                    className={`outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] relative grid aspect-square place-items-center overflow-hidden rounded-2xl border-2 border-dashed p-3 text-center ${index === 0 ? "border-[#1b2e4b] bg-[#f4f6ff]" : "border-slate-200 bg-white"}`}
                  >
                    {image ? (
                      <img
                        src={image.url}
                        alt={image.name}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <span>
                        <span
                          className="block text-2xl text-slate-900"
                          aria-hidden="true"
                        >
                          &#128247;
                        </span>
                        <span className="mt-2 block text-xs font-medium text-slate-900">
                          {index === 0 ? "Cover photo" : "Add photo"}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Photos are selected for review; uploads are completed after host approval.
            </p>
          </section>

          <section className="rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(27,46,75,0.07)] sm:p-5">
            <h2 className="text-xl font-semibold text-slate-900">Review summary</h2>
            <dl className="mt-4 divide-y divide-slate-200 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Name</dt>
                <dd className="font-medium text-slate-900">
                  {property.name || "Not added"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Type</dt>
                <dd className="font-medium text-slate-900">{property.category}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Location</dt>
                <dd className="font-medium text-slate-900">
                  {property.city && property.state
                    ? `${property.city}, ${property.state}`
                    : "Not added"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Price</dt>
                <dd className="font-medium text-slate-900">
                  {applicationProfile.basePrice
                    ? `${property.hasMultipleUnits ? "From " : ""}INR ${applicationProfile.basePrice}/night${property.hasMultipleUnits ? " per unit" : ""}`
                    : "Not added"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Amenities</dt>
                <dd className="font-medium text-slate-900">
                  {property.amenities.length} selected
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">Guests</dt>
                <dd className="font-medium text-slate-900">
                  Up to {applicationProfile.guests} guests
                  {property.hasMultipleUnits ? ` across ${property.units.length} units` : ""}
                </dd>
              </div>
            </dl>
            {error ? (
              <p
                role="alert"
                className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
              >
                {error}
              </p>
            ) : null}
            {status ? (
              <p role="status" className="mt-5 rounded-xl bg-[#edf8f1] p-3 text-sm text-[#1e6b45]">
                {status}
              </p>
            ) : null}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {(!editingId ||
                applications.find((item) => item.id === editingId)?.status === "draft") && (
                <button
                  disabled={isSubmitting}
                  type="button"
                  onClick={saveDraft}
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-12 flex-1 rounded-2xl border border-[#1b2e4b] px-5 py-4 font-semibold text-slate-900 disabled:opacity-60"
                >
                  Save Draft
                </button>
              )}
              <button
                disabled={isSubmitting}
                type="submit"
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] min-h-12 flex-1 rounded-2xl bg-[#f58a20] px-5 py-4 text-base font-semibold !text-white transition hover:bg-[#dc7617] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? "Saving property..."
                  : applications.find((item) => item.id === editingId)?.status === "pending"
                    ? "Save property changes"
                    : "Submit for review"}
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">
              Submitting does not publish your listing. A platform administrator must approve it
              first.
            </p>
          </section>
        </form>

        {applications.length ? (
          <section className="mt-8 rounded-[28px] border border-slate-200 bg-white p-5 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a5b16]">
                  Your submissions
                </p>
                <h2 className="mt-1 font-display text-3xl text-slate-900">
                  Properties under review
                </h2>
              </div>
              <a
                href="#top"
                className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900"
              >
                Add another
              </a>
            </div>
            <div className="mt-5 space-y-3">
              {applications.map((application) => {
                const profile = application.propertyProfile ?? {};
                const name =
                  typeof profile.name === "string" ? profile.name : "Property application";
                const city = typeof profile.city === "string" ? profile.city : "Location pending";
                const canManage = ["draft", "pending"].includes(application.status);
                return (
                  <article
                    key={application.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9a5b16]">
                        {application.status.replace(/_/g, " ")}
                      </p>
                      <h3 className="mt-1 font-semibold text-slate-900">{name}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {city}. StayCo will notify you after review.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-900">
                        Private
                      </span>
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setSearchParams({ application: application.id })}
                            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-sm font-semibold text-slate-900 underline underline-offset-4"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm("Delete this property application?")) return;
                              void removeOwnerApplication(application.id)
                                .then(() =>
                                  setApplications((items) =>
                                    items.filter((item) => item.id !== application.id),
                                  ),
                                )
                                .catch((reason) =>
                                  setError(
                                    reason instanceof Error
                                      ? reason.message
                                      : "Could not delete your property.",
                                  ),
                                );
                            }}
                            className="outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] text-sm font-semibold text-rose-700 underline underline-offset-4"
                          >
                            Delete
                          </button>
                        </>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </section>
  );
}
